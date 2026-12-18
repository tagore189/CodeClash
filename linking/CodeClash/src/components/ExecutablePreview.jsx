import { useEffect, useRef, useState } from "react";
import { useFeatureConfig } from "../featureConfig.js";
import "../styles/ExecutablePreview.css";

const MAX_PREVIEW_BYTES = 500000;
const CHANNEL_PATTERN = /^[a-f\d]{32}$/i;

function createChannelId() {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function isPlainMessage(value) {
  return value !== null && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype;
}

function hasExactKeys(value, keys) {
  const actual = Object.keys(value);
  return actual.length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function validateRunnerOrigin(value) {
  try {
    const parsed = new URL(value);
    if (
      parsed.origin !== value ||
      !["https:", "http:"].includes(parsed.protocol) ||
      (parsed.protocol === "http:" && !["localhost", "127.0.0.1"].includes(parsed.hostname))
    ) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export default function ExecutablePreview({ document, title, className = "", style }) {
  const { resolved, executablePreviewOrigin } = useFeatureConfig();
  const [generation, setGeneration] = useState(0);
  const [channelId, setChannelId] = useState(createChannelId);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const frameRef = useRef(null);
  const previewOrigin = resolved ? validateRunnerOrigin(executablePreviewOrigin) : null;

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || !previewOrigin) return undefined;

    const onLoad = () => {
      setReady(false);
      setError("");
      frame.contentWindow?.postMessage({ type: "codeclash:initialize", channelId }, "*");
    };
    const onMessage = (event) => {
      if (
        !event.isTrusted ||
        event.source !== frame.contentWindow ||
        event.origin !== "null" ||
        !isPlainMessage(event.data) ||
        !hasExactKeys(event.data, ["type", "channelId"]) ||
        event.data.channelId !== channelId ||
        !CHANNEL_PATTERN.test(event.data.channelId)
      ) return;

      if (event.data.type === "codeclash:ready") {
        setReady(true);
        setError("");
      } else if (event.data.type === "codeclash:rendered") {
        setError("");
      } else if (event.data.type === "codeclash:error") {
        setError("Preview could not be rendered. Reset the preview to continue.");
      }
    };

    frame.addEventListener("load", onLoad);
    window.addEventListener("message", onMessage);
    return () => {
      frame.removeEventListener("load", onLoad);
      window.removeEventListener("message", onMessage);
    };
  }, [channelId, generation, previewOrigin]);

  useEffect(() => {
    const frame = frameRef.current;
    if (!ready || !frame?.contentWindow) return;
    if (typeof document !== "string" || new TextEncoder().encode(document).byteLength > MAX_PREVIEW_BYTES) {
      setError("Preview document exceeds the allowed size.");
      return;
    }
    setError("");
    frame.contentWindow.postMessage({
      type: "codeclash:render",
      channelId,
      document,
    }, "*");
  }, [channelId, document, ready]);

  if (!previewOrigin) {
    return <div className={className} style={style} role="status">Preview is unavailable until its isolated origin is configured.</div>;
  }

  return (
    <div className={`codeclash-executable-preview ${className}`.trim()} style={style}>
      <iframe
        key={generation}
        ref={frameRef}
        src={`${previewOrigin}/?parent=${encodeURIComponent(window.location.origin)}`}
        title={title}
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        allow=""
        style={{ width: "100%", height: "100%", minHeight: 280, border: 0 }}
      />
      {error && <p role="status">{error}</p>}
      <button type="button" onClick={() => { setReady(false); setError(""); setChannelId(createChannelId()); setGeneration((value) => value + 1); }}>
        Reset preview
      </button>
    </div>
  );
}
