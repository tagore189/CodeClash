import { normalizeEmail, requireOnlyFields } from "./requestSecurity.js";

const LEGACY_DIFFICULTIES = new Set([
  "Beginner",
  "Intermediate",
  "Advanced",
  "Easy",
  "Medium",
  "Hard",
]);
const CHALLENGE_FIELDS = new Set(["title", "description", "difficulty", "end", "files"]);
const SUBMISSION_FIELDS = new Set([
  "contestId",
  "userId",
  "username",
  "email",
  "sourceFiles",
  "htmlCode",
  "cssCode",
  "jsCode",
  "level",
  "startedAt",
  "hiddenCount",
]);
const PROFILE_FIELDS = new Set([
  "username",
  "bio",
  "privateAccount",
  "avatar",
  "socialLinks",
  "skills",
  "location",
  "website",
]);
const CONTACT_FIELDS = new Set(["name", "email", "message", "subject", "phone"]);
const MAX_CHALLENGE_FILES_JSON_BYTES = 1_500_000;

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isSafeHttpUrl(value, { allowPath = false } = {}) {
  if (typeof value !== "string" || value.length === 0 || value.length > 2048) return false;
  if (allowPath && /^\/uploads\/[A-Za-z0-9._-]+$/.test(value)) return true;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password;
  } catch {
    return false;
  }
}

function parseChallengeFiles(value) {
  let files = value;
  if (typeof files === "string") {
    try {
      files = JSON.parse(files);
    } catch {
      return { error: "files must be a JSON array" };
    }
  }
  if (!Array.isArray(files) || files.length > 20) {
    return { error: "files must be an array of at most 20 files" };
  }
  for (const file of files) {
    if (
      !isRecord(file) ||
      !requireOnlyFields(file, new Set(["filename", "content"])) ||
      typeof file.filename !== "string" ||
      file.filename.length === 0 ||
      file.filename.length > 128 ||
      /[\\/]/.test(file.filename) ||
      typeof file.content !== "string" ||
      file.content.length > 100000
    ) {
      return { error: "Each file requires a safe filename and content of at most 100000 characters" };
    }
  }
  if (Buffer.byteLength(JSON.stringify(files), "utf8") > MAX_CHALLENGE_FILES_JSON_BYTES) {
    return { error: "Combined challenge files exceed the allowed size" };
  }
  return { files };
}

export function validateLegacyChallengeBody(body, { partial = false } = {}) {
  if (!isRecord(body) || !requireOnlyFields(body, CHALLENGE_FIELDS)) {
    return "Request body contains unsupported challenge fields";
  }
  if (Object.keys(body).length === 0) return "At least one challenge field is required";
  if (!partial && (typeof body.title !== "string" || !body.title.trim())) {
    return "title is required";
  }
  if (body.title !== undefined && (typeof body.title !== "string" || body.title.trim().length > 120)) {
    return "title must be a string of at most 120 characters";
  }
  if (body.description !== undefined && (typeof body.description !== "string" || body.description.length > 20000)) {
    return "description must be a string of at most 20000 characters";
  }
  if (body.difficulty !== undefined && !LEGACY_DIFFICULTIES.has(body.difficulty)) {
    return "difficulty is not supported";
  }
  if (body.end !== undefined) {
    const timestamp = typeof body.end === "string" && /^\d{10,16}$/.test(body.end)
      ? Number(body.end)
      : body.end;
    const parsed = new Date(timestamp);
    if (
      !(typeof timestamp === "string" || typeof timestamp === "number" || timestamp instanceof Date) ||
      Number.isNaN(parsed.getTime())
    ) {
      return "end must be a valid date or timestamp";
    }
    body.end = parsed;
  }
  if (body.files !== undefined) {
    const result = parseChallengeFiles(body.files);
    if (result.error) return result.error;
    body.files = result.files;
  }
  return null;
}

export function validateLegacySubmissionBody(body) {
  if (!isRecord(body) || !requireOnlyFields(body, SUBMISSION_FIELDS)) {
    return "Request body contains unsupported submission fields";
  }
  if (
    typeof body.contestId !== "string" ||
    !/^[a-f\d]{24}$/i.test(body.contestId)
  ) {
    return "contestId must be a valid identifier";
  }
  if (body.hiddenCount !== undefined && (!Number.isInteger(body.hiddenCount) || body.hiddenCount < 0 || body.hiddenCount > 10000)) return "Invalid visibility count";
  if (body.sourceFiles !== undefined) {
    if (["htmlCode", "cssCode", "jsCode"].some(key => Object.hasOwn(body, key))) {
      return "Send sourceFiles or individual code fields, not both";
    }
    if (!Array.isArray(body.sourceFiles) || !body.sourceFiles.length) {
      return "sourceFiles must contain at least one file";
    }
    const { error } = parseChallengeFiles(body.sourceFiles);
    if (error) return error;
    const names = new Set();
    for (const { filename } of body.sourceFiles) {
      if (!filename.trim() || filename === "." || filename === ".." ||
          /[\x00-\x1f\x7f]/.test(filename) || names.has(filename)) {
        return "Use unique, non-empty filenames without control characters";
      }
      names.add(filename);
    }
  }
  for (const field of ["htmlCode", "cssCode", "jsCode"]) {
    if (body[field] !== undefined && (typeof body[field] !== "string" || body[field].length > 100000)) {
      return `${field} must be a string of at most 100000 characters`;
    }
  }
  if (body.level !== undefined && !LEGACY_DIFFICULTIES.has(body.level)) {
    return "level is not supported";
  }
  if (body.startedAt !== undefined && (typeof body.startedAt !== "string" || Number.isNaN(Date.parse(body.startedAt)))) {
    return "startedAt must be a valid date";
  }
  if (body.username !== undefined && (typeof body.username !== "string" || body.username.length > 64)) {
    return "username must be a string of at most 64 characters";
  }
  if (body.email !== undefined && body.email !== null && !normalizeEmail(body.email)) {
    return "email must be valid";
  }
  if (body.userId !== undefined && body.userId !== null && (
    typeof body.userId !== "string" ||
    !/^[a-f\d]{24}$/i.test(body.userId)
  )) {
    return "userId must be a valid identifier";
  }
  return null;
}

export function validateGradeBody(body) {
  if (
    !isRecord(body) ||
    !requireOnlyFields(body, new Set(["score"])) ||
    typeof body.score !== "number" ||
    !Number.isFinite(body.score) ||
    body.score < 0 ||
    body.score > 100
  ) {
    return "score must be a number from 0 to 100";
  }
  return null;
}

export function validateProfileBody(body) {
  if (!isRecord(body) || !requireOnlyFields(body, PROFILE_FIELDS)) {
    return "Request body contains unsupported profile fields";
  }
  if (typeof body.username !== "string" || !body.username.trim() || body.username.trim().length > 64) {
    return "username is required and must be at most 64 characters";
  }
  if (body.bio !== undefined && (typeof body.bio !== "string" || body.bio.length > 2000)) {
    return "bio must be a string of at most 2000 characters";
  }
  if (body.privateAccount !== undefined && typeof body.privateAccount !== "boolean") {
    return "privateAccount must be a boolean";
  }
  if (body.avatar !== undefined && !isSafeHttpUrl(body.avatar, { allowPath: true })) {
    return "avatar must be an HTTP(S) URL or a local uploaded-image path";
  }
  if (body.socialLinks !== undefined) {
    if (
      !isRecord(body.socialLinks) ||
      !requireOnlyFields(body.socialLinks, new Set(["github", "linkedin", "twitter"])) ||
      Object.values(body.socialLinks).some((value) => value !== undefined && !isSafeHttpUrl(value))
    ) {
      return "socialLinks must contain only valid HTTP(S) profile URLs";
    }
  }
  if (body.skills !== undefined && (
    !Array.isArray(body.skills) ||
    body.skills.length > 50 ||
    body.skills.some((skill) => typeof skill !== "string" || skill.length > 64)
  )) {
    return "skills must be an array of at most 50 strings, each at most 64 characters";
  }
  if (body.location !== undefined && (typeof body.location !== "string" || body.location.length > 120)) {
    return "location must be a string of at most 120 characters";
  }
  if (body.website !== undefined && !isSafeHttpUrl(body.website)) {
    return "website must be a valid HTTP(S) URL";
  }
  return null;
}

export function validateContactBody(body) {
  if (!isRecord(body) || !requireOnlyFields(body, CONTACT_FIELDS)) {
    return "Request body contains unsupported contact fields";
  }
  if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 120) {
    return "name is required and must be at most 120 characters";
  }
  if (!normalizeEmail(body.email)) return "email must be valid";
  if (typeof body.message !== "string" || !body.message.trim() || body.message.length > 5000) {
    return "message is required and must be at most 5000 characters";
  }
  if (body.subject !== undefined && (typeof body.subject !== "string" || body.subject.length > 200)) {
    return "subject must be a string of at most 200 characters";
  }
  if (body.phone !== undefined && (
    typeof body.phone !== "string" ||
    body.phone.length > 32 ||
    !/^\+?[0-9() .-]*$/.test(body.phone)
  )) {
    return "phone must contain only phone-number characters";
  }
  return null;
}

export function isValidObjectId(value) {
  return typeof value === "string" && /^[a-f\d]{24}$/i.test(value);
}
