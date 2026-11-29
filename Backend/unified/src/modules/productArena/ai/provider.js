export class AiServiceUnavailableError extends Error {
  constructor(message = "AI challenge generation is not configured") {
    super(message);
    this.name = "AiServiceUnavailableError";
  }
}

export class AiProviderError extends Error {
  constructor(message = "AI provider request failed") {
    super(message);
    this.name = "AiProviderError";
  }
}

export class AiProviderTimeoutError extends AiProviderError {
  constructor() { super("AI provider request timed out"); this.name = "AiProviderTimeoutError"; }
}

export class UnconfiguredAiProvider {
  async generate() { throw new AiServiceUnavailableError(); }
}

function parseContentLength(headers) {
  const raw = headers?.get?.("content-length");
  if (raw === null || raw === undefined || raw === "") return null;
  const trimmed = String(raw).trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

async function cancelResponseBody(response, reason) {
  const body = response?.body;
  if (!body) return;
  try {
    if (typeof body.cancel === "function") {
      await body.cancel(reason);
      return;
    }
    const reader = body.getReader?.();
    if (reader) {
      try { await reader.cancel(reason); } finally { reader.releaseLock?.(); }
    }
  } catch {
    // Cleanup failures must not hide the intended provider error.
  }
}

async function readBoundedResponseBody(response, maxBytes) {
  const contentLength = parseContentLength(response?.headers);
  if (contentLength !== null && contentLength > maxBytes) {
    await cancelResponseBody(response, "Provider response exceeded size limit");
    throw new AiProviderError("AI provider response exceeded the size limit");
  }
  const reader = response?.body?.getReader?.();
  if (!reader) throw new AiProviderError("AI provider returned a non-streaming response");
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel("Provider response exceeded size limit").catch(() => {});
          throw new AiProviderError("AI provider response exceeded the size limit");
        }
        chunks.push(Buffer.from(value));
      }
    }
  } finally {
    if (typeof reader.releaseLock === "function") reader.releaseLock();
  }
  if (total > maxBytes) throw new AiProviderError("AI provider response exceeded the size limit");
  return Buffer.concat(chunks, total).toString("utf8");
}

// This adapter deliberately uses fetch instead of a provider SDK, keeping the integration optional.
export class OpenAiCompatibleProvider {
  constructor({ endpoint, apiKey, timeoutMs, fetchImpl = globalThis.fetch }) {
    this.endpoint = endpoint;
    this.apiKey = apiKey;
    this.timeoutMs = timeoutMs;
    this.fetchImpl = fetchImpl;
  }

  async generate({ prompt, maxResponseBytes = 250000 }) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchImpl(this.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.apiKey}` },
        body: JSON.stringify({ messages: [{ role: "user", content: prompt }], response_format: { type: "json_object" } }),
        signal: controller.signal,
        redirect: "manual",
      });
      if (response.status >= 300 && response.status < 400) {
        await cancelResponseBody(response, "Provider redirects are not allowed");
        throw new AiProviderError("AI provider redirects are not allowed");
      }
      if (!response.ok) {
        await cancelResponseBody(response, "Unsuccessful provider response");
        throw new AiProviderError("AI provider returned an unsuccessful response");
      }
      const text = await readBoundedResponseBody(response, maxResponseBytes);
      if (Buffer.byteLength(text, "utf8") > maxResponseBytes) throw new AiProviderError("AI provider response exceeded the size limit");
      let data;
      try { data = JSON.parse(text); } catch { throw new AiProviderError("AI provider returned malformed JSON"); }
      const content = data?.choices?.[0]?.message?.content;
      if (typeof content !== "string") throw new AiProviderError("AI provider returned an invalid response");
      if (Buffer.byteLength(content, "utf8") > maxResponseBytes) throw new AiProviderError("AI provider response exceeded the size limit");
      return content;
    } catch (error) {
      if (error?.name === "AbortError") throw new AiProviderTimeoutError();
      if (error instanceof AiProviderError) throw error;
      throw new AiProviderError();
    } finally { clearTimeout(timer); }
  }
}

export class MockAiProvider {
  constructor(responder) { this.responder = responder; }
  async generate(request) { return typeof this.responder === "function" ? this.responder(request) : this.responder; }
}

export function createAiProvider(config, dependencies = {}) {
  if (config.provider === "openai-compatible") return new OpenAiCompatibleProvider({ ...config, ...dependencies });
  if (config.provider === "mock") return new MockAiProvider(dependencies.mockResponder);
  return new UnconfiguredAiProvider();
}
