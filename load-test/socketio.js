import { check, sleep } from "k6";
import { Counter, Rate } from "k6/metrics";
import ws from "k6/ws";

const target = __ENV.TARGET_URL || "";
const tokens = (() => {
  const csv = __ENV.SYNTHETIC_PARTICIPANT_TOKENS || "";
  if (csv) return csv.split(",").filter(Boolean);
  try { return JSON.parse(__ENV.SYNTHETIC_PARTICIPANT_TOKENS_JSON || "[]"); } catch { return []; }
})();
const challengeId = __ENV.SYNTHETIC_CHALLENGE_ID || "";
const unauthorizedHostToken = __ENV.SYNTHETIC_UNAUTHORIZED_HOST_TOKEN || "";
const targetMatch = /^(https?):\/\/(localhost|127\.0\.0\.1|\[[0-9a-fA-F:]+\]|[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?)(?::([0-9]{1,5}))?$/.exec(target);
const portValid = !targetMatch?.[3] || (Number(targetMatch[3]) >= 1 && Number(targetMatch[3]) <= 65535);
const localTarget = targetMatch?.[1] === "http" && ["localhost", "127.0.0.1"].includes(targetMatch?.[2]);
if (!targetMatch || !portValid || (!localTarget && __ENV.LOAD_TEST_APPROVED !== "true")) throw new Error("Set an exact TARGET_URL origin; non-loopback Socket.IO load requires LOAD_TEST_APPROVED=true");
if (!Array.isArray(tokens) || tokens.some((token) => typeof token !== "string" || token.length < 32) || !/^[a-f\d]{24}$/i.test(challengeId)) throw new Error("Provide one synthetic bearer token per VU in SYNTHETIC_PARTICIPANT_TOKENS_JSON and a synthetic challenge id");
if (typeof unauthorizedHostToken !== "string" || unauthorizedHostToken.length < 32) throw new Error("Provide a synthetic non-owner host bearer token");
const vus = Number(__ENV.VUS || 1);
const seconds = Number(__ENV.DURATION_SECONDS || 30);
if (!Number.isInteger(vus) || vus < 1 || vus > 200 || tokens.length < vus || !Number.isInteger(seconds) || seconds < 1 || seconds > 300) throw new Error("VUS must be 1–200, token count must cover all VUs, and DURATION_SECONDS must be 1–300");

const connectionSuccess = new Rate("codeclash_socket_connection_success");
const reconnectSuccess = new Rate("codeclash_socket_reconnect_success");
const connectionAttempts = new Counter("codeclash_socket_connection_attempts");
const successfulConnections = new Counter("codeclash_socket_connections");
const updateSends = new Counter("codeclash_socket_update_sends");
const unauthorizedRoomRejections = new Counter("codeclash_socket_unauthorized_room_rejections");
const unauthorizedRoomErrors = new Rate("codeclash_socket_unauthorized_room_errors");
const disconnectSuccess = new Rate("codeclash_socket_disconnect_success");
export const options = {
  vus,
  duration: `${seconds}s`,
  thresholds: {
    codeclash_socket_connection_success: ["rate>0.99"],
    codeclash_socket_reconnect_success: ["rate>0.99"],
    codeclash_socket_unauthorized_room_errors: ["rate<0.01"],
  },
};

const socketUrl = `${target.replace(/^http/, "ws")}/socket.io/?EIO=4&transport=websocket`;

function readEvent(message) {
  if (!message.startsWith("42")) return null;
  try { return JSON.parse(message.slice(2)); } catch { return null; }
}

function rejectUnauthorizedRoom() {
  let namespaceConnected = false;
  let rejected = false;
  connectionAttempts.add(1, { kind: "unauthorized-room-probe" });
  const response = ws.connect(socketUrl, { headers: { Origin: target } }, (socket) => {
    socket.on("message", (message) => {
      if (message.startsWith("0")) socket.send(`40${JSON.stringify({ token: unauthorizedHostToken })}`);
      else if (message.startsWith("40")) {
        namespaceConnected = true;
        socket.send(`42${JSON.stringify(["join-challenge", challengeId])}`);
      } else if (message === "2") socket.send("3");
      else {
        const event = readEvent(message);
        if (event?.[0] === "error-message" && /not authorized/i.test(event?.[1]?.message || "")) {
          rejected = true;
          unauthorizedRoomRejections.add(1);
        }
      }
    });
    socket.setTimeout(() => socket.close(), 700);
  });
  const ok = Boolean(response && response.status === 101 && namespaceConnected && rejected);
  unauthorizedRoomErrors.add(!ok);
  check(response, { "non-owner host is rejected from challenge room": () => ok });
}

export default function () {
  const token = tokens[__VU - 1];
  const firstIteration = __ITER === 0;
  if (firstIteration) rejectUnauthorizedRoom();

  let connected = false;
  let closed = false;
  let updateSent = false;
  connectionAttempts.add(1, { kind: "participant" });
  const response = ws.connect(socketUrl, { headers: { Origin: target } }, (socket) => {
    socket.on("message", (message) => {
      if (message.startsWith("0")) socket.send(`40${JSON.stringify({ token })}`);
      else if (message.startsWith("40")) {
        connected = true;
        successfulConnections.add(1);
        socket.send(`42${JSON.stringify(["join-challenge", challengeId])}`);
        socket.setTimeout(() => {
          const htmlCode = `<h1>Synthetic socket ${__VU} iteration ${__ITER}</h1>`;
          socket.send(`42${JSON.stringify(["code-update", { challengeId, htmlCode, cssCode: "", jsCode: "", level: "Beginner" }])}`);
          updateSent = true;
          updateSends.add(1);
        }, 200);
        socket.setTimeout(() => socket.close(), 650);
      } else if (message === "2") socket.send("3");
      else if (message.startsWith("44")) socket.close();
    });
    socket.on("close", () => { closed = true; });
    socket.on("error", () => {});
    socket.setTimeout(() => socket.close(), 2500);
  });
  const ok = Boolean(response && response.status === 101 && connected && updateSent);
  connectionSuccess.add(ok);
  if (!firstIteration) reconnectSuccess.add(ok);
  disconnectSuccess.add(Boolean(ok && closed));
  check(response, { "Socket.IO authenticated, joined, sent update, and disconnected": () => ok && closed });
  sleep(1);
}
