const parentOrigin = new URL(window.location.href).searchParams.get("parent") || document.referrer && new URL(document.referrer).origin;
const MAX_BYTES = 500000;
let channelId = null;
let preview = null;

function validChannel(value) { return typeof value === "string" && /^[a-f\d]{32}$/i.test(value); }
function hasExactKeys(value, keys) {
  const actual = Object.keys(value);
  return actual.length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}
function send(type) {
  parent.postMessage({ type: `codeclash:${type}`, channelId }, "*");
}
function resetPreview() {
  preview?.remove();
  preview = document.createElement("iframe");
  preview.setAttribute("title", "Participant code preview");
  preview.setAttribute("sandbox", "allow-scripts");
  preview.referrerPolicy = "no-referrer";
  preview.style.cssText = "position:fixed;inset:0;width:100%;height:100%;border:0";
  document.body.replaceChildren(preview);
}

window.addEventListener("message", (event) => {
  if (!event.isTrusted || event.source !== parent || event.origin !== parentOrigin || !event.data || Object.getPrototypeOf(event.data) !== Object.prototype) return;
  const data = event.data;
  if (data.type === "codeclash:initialize" && hasExactKeys(data, ["type", "channelId"]) && validChannel(data.channelId)) {
    channelId = data.channelId;
    resetPreview();
    send("ready");
    return;
  }
  if (!channelId || data.channelId !== channelId || data.type !== "codeclash:render" || !hasExactKeys(data, ["type", "channelId", "document"]) || typeof data.document !== "string") return;
  if (new TextEncoder().encode(data.document).byteLength > MAX_BYTES) { send("error"); return; }
  resetPreview();
  preview.addEventListener("load", () => send("rendered"), { once: true });
  preview.srcdoc = data.document;
  document.getElementById("status")?.remove();
});
