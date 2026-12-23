// Stream to an encrypted archive or restore to a fresh isolated loopback database.
import { spawn } from "node:child_process";
import { pipeline } from "node:stream/promises";
import { once } from "node:events";
import { createWriteStream, createReadStream } from "node:fs";
import { realpath, readFile, stat, link, unlink } from "node:fs/promises";
import { resolve, dirname, basename, sep } from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";

const repo = await realpath(fileURLToPath(new URL("../../../", import.meta.url)));
async function outside(path) {
  if (!path) throw Error("Supply an external path.");
  const full = resolve(await realpath(dirname(path)), basename(path));
  if (full.startsWith(repo + sep)) throw Error("Use a private location outside the repository.");
  return full;
}
const [mode, path] = process.argv.slice(2);
const archive = await outside(path);
function tool(name, args, stdio) {
  const child = spawn(name, args, { stdio: [...stdio, "ignore"] });
  const done = once(child, "close").then(([code]) => {
    if (code !== 0) throw Error(name + " failed. No restore success is assumed.");
  });
  return { child, done };
}
if (mode === "backup") {
  const config = await outside(await realpath(process.env.DUMP_CONFIG));
  const recipient = process.env.AGE_RECIPIENT;
  if (!/^age1[a-z0-9]{58}$/.test(recipient)) throw Error("Set an age public recipient.");
  if (process.platform !== "win32" && ((await stat(config)).mode & 0o077)) throw Error("Restrict config permissions to the owner.");
  const uri = new URL(JSON.parse(await readFile(config, "utf8")).uri);
  if (uri.protocol !== "mongodb+srv:" || !uri.hostname.endsWith(".mongodb.net") || uri.pathname !== "/codeclash_staging") throw Error("Expected staging Atlas database.");
  const partial = archive + "." + randomUUID() + ".partial";
  const dump = tool("mongodump", ["--config=" + config, "--archive", "--gzip", "--excludeCollection=sessions", "--excludeCollection=oauthtransactions", "--excludeCollection=rate_limit_entries"], ["ignore", "pipe"]);
  const age = tool("age", ["-r", recipient], ["pipe", "pipe"]);
  try {
    await Promise.all([dump.done, age.done, pipeline(dump.child.stdout, age.child.stdin),
      pipeline(age.child.stdout, createWriteStream(partial, { flags: "wx", mode: 0o600 }))]);
    await link(partial, archive);
    console.log("Encrypted backup created. Rehearse recovery separately.");
  } finally {
    dump.child.kill(); age.child.kill();
    await unlink(partial).catch(() => {});
  }
} else if (mode === "restore-local") {
  const identity = await outside(await realpath(process.env.AGE_IDENTITY));
  const target = "codeclash_restore_" + randomUUID().replaceAll("-", "");
  const uri = "mongodb://127.0.0.1:27018/?directConnection=true";
  const age = tool("age", ["-d", "-i", identity], ["pipe", "pipe"]);
  const restore = tool("mongorestore", ["--uri=" + uri, "--archive", "--gzip", "--stopOnError",
    "--nsInclude=codeclash_staging.*", "--nsFrom=codeclash_staging.*", "--nsTo=" + target + ".*"], ["pipe", "ignore"]);
  try {
    await Promise.all([age.done, restore.done, pipeline(createReadStream(archive), age.child.stdin), pipeline(age.child.stdout, restore.child.stdin)]);
    await mongoose.connect(uri, { dbName: target, serverSelectionTimeoutMS: 5000 });
    const counts = {};
    for (const name of ["users", "challenges", "submissions"]) counts[name] = await mongoose.connection.db.collection(name).countDocuments();
    if (!counts.users) throw Error("No users restored");
    console.log({ target, counts });
  } finally {
    age.child.kill(); restore.child.kill();
    await mongoose.disconnect();
  }
} else throw Error("Use backup or restore-local with an external archive path.");
