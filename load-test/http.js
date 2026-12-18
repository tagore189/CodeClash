import http from "k6/http";
import { check, sleep } from "k6";
import { Counter, Rate, Trend } from "k6/metrics";
import ws from "k6/ws";

const target = __ENV.TARGET_URL || "";
const targetMatch = /^(https?):\/\/(localhost|127\.0\.0\.1|\[[0-9a-fA-F:]+\]|[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?)(?::([0-9]{1,5}))?$/.exec(target);
const portValid = !targetMatch?.[3] || (Number(targetMatch[3]) >= 1 && Number(targetMatch[3]) <= 65535);
const loopback = targetMatch?.[1] === "http" && ["localhost", "127.0.0.1"].includes(targetMatch?.[2]);
if (!targetMatch || !portValid || (!loopback && __ENV.LOAD_TEST_APPROVED !== "true")) {
  throw new Error("Set TARGET_URL to an exact loopback origin or LOAD_TEST_APPROVED=true for an approved synthetic staging target");
}
const hostPrefix = __ENV.SYNTHETIC_HOST_EMAIL_PREFIX || "";
const participantPrefix = __ENV.SYNTHETIC_PARTICIPANT_EMAIL_PREFIX || "";
const password = __ENV.SYNTHETIC_PASSWORD || "";
if (!hostPrefix || !participantPrefix || !password) throw new Error("Seed synthetic host and participant pools first; provide both email prefixes and SYNTHETIC_PASSWORD");
const seconds = Number(__ENV.DURATION_SECONDS || 30);
const vus = Number(__ENV.VUS || 1);
if (!Number.isInteger(seconds) || seconds < 1 || seconds > 300 || !Number.isInteger(vus) || vus < 1 || vus > 200) {
  throw new Error("DURATION_SECONDS must be 1–300 and VUS must be 1–200");
}

const appErrors = new Rate("codeclash_application_errors");
const requestLatency = new Trend("codeclash_request_latency", true);
const requestCount = new Counter("codeclash_requests");
const socketReconnects = new Counter("codeclash_socket_reconnects");
const expectedAuthRejections = new Counter("codeclash_expected_auth_rejections");
http.setResponseCallback(http.expectedStatuses(200, 201, 401, 403));
export const options = {
  vus,
  duration: `${seconds}s`,
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<2000"],
    codeclash_application_errors: ["rate<0.01"],
  },
};

let hostToken;
let participantToken;
let challengeId;
let completed = false;
let workflowFailed = false;

function record(response, route, accepted = (item) => item.status >= 200 && item.status < 300) {
  requestCount.add(1);
  requestLatency.add(response.timings.duration, { route });
  const ok = accepted(response);
  appErrors.add(!ok, { route });
  check(response, { [`${route} accepted`]: () => ok });
  if (!ok) workflowFailed = true;
  return ok;
}

function login(email, route) {
  const csrf = http.get(`${target}/api/auth/csrf`, { tags: { route: `${route}-csrf` }, timeout: "5s" });
  if (!record(csrf, `${route}-csrf`)) return null;
  const response = http.post(`${target}/api/auth/login`, JSON.stringify({ email, password }), {
    headers: { "Content-Type": "application/json" }, tags: { route: `${route}-login` }, timeout: "5s",
  });
  if (!record(response, `${route}-login`)) return null;
  const token = response.json("token");
  if (typeof token !== "string" || token.length < 32) { appErrors.add(true, { route: `${route}-login-token` }); return null; }
  return token;
}

function realtimeDraft(token, html, sendDraft = true) {
  const wsUrl = `${target.replace(/^http/, "ws")}/socket.io/?EIO=4&transport=websocket`;
  let connected = false;
  const response = ws.connect(wsUrl, { headers: { Origin: target } }, (socket) => {
    socket.on("message", (message) => {
      if (message.startsWith("0")) socket.send(`40${JSON.stringify({ token })}`);
      else if (message.startsWith("40")) {
        connected = true;
        socket.send(`42${JSON.stringify(["join-challenge", challengeId])}`);
        if (sendDraft) socket.setTimeout(() => socket.send(`42${JSON.stringify(["code-update", { challengeId, htmlCode: html, cssCode: "", jsCode: "", level: "Beginner" }])}`), 150);
        socket.setTimeout(() => socket.close(), 400);
      } else if (message === "2") socket.send("3");
    });
    socket.on("error", () => { appErrors.add(true, { route: "socket" }); });
    socket.on("close", () => { if (!connected) appErrors.add(true, { route: "socket-connect" }); });
    socket.setTimeout(() => socket.close(), 3000);
  });
  if (__ITER > 0) socketReconnects.add(1);
  const ok = response && response.status === 101 && connected;
  appErrors.add(!ok, { route: "socket" });
  if (!ok) workflowFailed = true;
  check(response, { "Socket.IO joined and closed cleanly": () => ok });
  return ok;
}

export default function () {
  const vu = __VU;
  if (!hostToken) hostToken = login(`${hostPrefix}-${vu}@example.test`, "host");
  if (!participantToken) participantToken = login(`${participantPrefix}-${vu}@example.test`, "participant");
  if (!hostToken || !participantToken) { sleep(1); return; }

  if (!challengeId) {
    const forbiddenChallenge = http.post(`${target}/api/challenges`, JSON.stringify({
      title: `Unauthorized synthetic challenge ${vu}`,
      description: "This mutation must be rejected",
      difficulty: "Beginner",
      end: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      files: [],
    }), { headers: { Authorization: `Bearer ${participantToken}`, "Content-Type": "application/json" }, tags: { route: "authorization-participant-challenge-create" }, timeout: "5s" });
    const challengeRejected = forbiddenChallenge.status === 403;
    expectedAuthRejections.add(challengeRejected ? 1 : 0, { boundary: "participant-challenge-create" });
    check(forbiddenChallenge, { "participant cannot create a challenge": () => challengeRejected });
    if (!challengeRejected) { appErrors.add(true, { route: "authorization-participant-challenge-create" }); workflowFailed = true; }
    const challengeResponse = http.post(`${target}/api/challenges`, JSON.stringify({
      title: `Synthetic load ${__ENV.RUN_ID || Date.now()} VU ${vu}`,
      description: "Synthetic load verification challenge",
      difficulty: "Beginner",
      end: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      files: [],
    }), { headers: { Authorization: `Bearer ${hostToken}`, "Content-Type": "application/json" }, tags: { route: "challenge-create" }, timeout: "5s" });
    if (!record(challengeResponse, "challenge-create")) { sleep(1); return; }
    challengeId = challengeResponse.json("data._id");
    if (!/^[a-f\d]{24}$/i.test(challengeId || "")) { appErrors.add(true, { route: "challenge-create-id" }); sleep(1); return; }
  }

  const challenges = http.get(`${target}/api/challenges`, { tags: { route: "challenge-list" }, timeout: "5s" });
  record(challenges, "challenge-list", (item) => item.status === 200 && item.json("data").some((challenge) => challenge._id === challengeId));
  const submissionCheck = http.get(`${target}/api/submissions/check?contestId=${challengeId}`, { headers: { Authorization: `Bearer ${participantToken}` }, tags: { route: "submission-check" }, timeout: "5s" });
  record(submissionCheck, "submission-check");

  if (!completed && !workflowFailed) {
    realtimeDraft(participantToken, `<h1>Synthetic participant ${vu}</h1>`);
    const noAuth = http.get(`${target}/api/submissions`, { tags: { route: "authorization-no-token" }, timeout: "5s" });
    const noAuthRejected = noAuth.status === 401;
    expectedAuthRejections.add(noAuthRejected ? 1 : 0, { boundary: "missing-token" });
    check(noAuth, { "submission listing rejects missing authentication": () => noAuthRejected });
    if (!noAuthRejected) { appErrors.add(true, { route: "authorization-no-token" }); workflowFailed = true; }
    const submissionResponse = http.post(`${target}/api/submissions`, JSON.stringify({ contestId: challengeId, htmlCode: `<h1>Synthetic participant ${vu}</h1>`, cssCode: "", jsCode: "", level: "Beginner" }), {
      headers: { Authorization: `Bearer ${participantToken}`, "Content-Type": "application/json" }, tags: { route: "submission-create" }, timeout: "5s",
    });
    if (record(submissionResponse, "submission-create")) {
      const submissionId = submissionResponse.json("data._id");
      const gradeResponse = http.post(`${target}/api/submissions/${submissionId}/grade`, JSON.stringify({ score: 90 }), {
        headers: { Authorization: `Bearer ${hostToken}`, "Content-Type": "application/json" }, tags: { route: "submission-grade" }, timeout: "5s",
      });
      completed = record(gradeResponse, "submission-grade");
      if (completed) {
        const forbiddenGrade = http.post(`${target}/api/submissions/${submissionId}/grade`, JSON.stringify({ score: 1 }), {
          headers: { Authorization: `Bearer ${participantToken}`, "Content-Type": "application/json" }, tags: { route: "authorization-participant-grade" }, timeout: "5s",
        });
        const rejected = forbiddenGrade.status === 403;
        expectedAuthRejections.add(rejected ? 1 : 0, { boundary: "participant-grade" });
        check(forbiddenGrade, { "participant cannot grade a submission": () => rejected });
        if (!rejected) { appErrors.add(true, { route: "authorization-participant-grade" }); workflowFailed = true; }
      }
    }
  } else {
    realtimeDraft(participantToken, `<h1>Reconnect ${vu} ${Date.now()}</h1>`, false);
  }
  const leaderboard = http.get(`${target}/api/leaderboard`, { tags: { route: "leaderboard" }, timeout: "5s" });
  record(leaderboard, "leaderboard");
  workflowFailed = false;
  sleep(1);
}
