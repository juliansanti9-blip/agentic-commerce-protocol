// Server-side client for aimlapi/qwen4-35b-a3b-uncensored on AI/ML API.
// Node 18+ (native fetch). The API key is read from the server environment
// (AIMLAPI_KEY) and must never be shipped to client-side code.

export const MODEL = "aimlapi/qwen4-35b-a3b-uncensored";
export const ENDPOINT = "https://api.aimlapi.com/v1/chat/completions";
export const MAX_OUTPUT_TOKENS = 32768; // model limit; context window is 262,144

export class AimlApiError extends Error {
  constructor(message, { status, body } = {}) {
    super(message);
    this.name = "AimlApiError";
    this.status = status;
    this.body = body;
  }
}

/**
 * Create a chat client.
 * @param {object} [opts]
 * @param {string} [opts.apiKey]   defaults to process.env.AIMLAPI_KEY
 * @param {string} [opts.endpoint]
 * @param {number} [opts.timeoutMs] per-attempt timeout (default 60s)
 * @param {number} [opts.maxRetries] retries on 429/5xx/network errors (default 2)
 * @param {typeof fetch} [opts.fetch] injectable for tests
 */
export function createClient(opts = {}) {
  const apiKey = opts.apiKey ?? process.env.AIMLAPI_KEY;
  if (!apiKey) throw new Error("AIMLAPI_KEY is not set");
  const endpoint = opts.endpoint ?? ENDPOINT;
  const timeoutMs = opts.timeoutMs ?? 60_000;
  const maxRetries = opts.maxRetries ?? 2;
  const doFetch = opts.fetch ?? fetch;

  async function request(body) {
    let lastErr;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      if (attempt > 0) await new Promise((r) => setTimeout(r, 500 * 2 ** (attempt - 1)));
      try {
        const res = await doFetch(endpoint, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (res.ok) return res;
        const text = await res.text().catch(() => "");
        const err = new AimlApiError(`AI/ML API error ${res.status}`, { status: res.status, body: text });
        if (res.status !== 429 && res.status < 500) throw err; // not retryable
        lastErr = err;
      } catch (e) {
        if (e instanceof AimlApiError && e.status && e.status !== 429 && e.status < 500) throw e;
        lastErr = e;
      }
    }
    throw lastErr;
  }

  /** Non-streaming chat completion. Returns the parsed response JSON. */
  async function chat({ messages, ...params }) {
    if (!Array.isArray(messages) || messages.length === 0) throw new Error("messages is required");
    const res = await request({ model: MODEL, messages, ...params, stream: false });
    return res.json();
  }

  /** Convenience: returns just the assistant text. */
  async function complete(prompt, params = {}) {
    const messages = typeof prompt === "string" ? [{ role: "user", content: prompt }] : prompt;
    const data = await chat({ messages, ...params });
    return data.choices?.[0]?.message?.content ?? "";
  }

  /** Streaming chat completion (SSE). Async-iterates text deltas. */
  async function* stream({ messages, ...params }) {
    if (!Array.isArray(messages) || messages.length === 0) throw new Error("messages is required");
    const res = await request({ model: MODEL, messages, ...params, stream: true });
    const decoder = new TextDecoder();
    let buf = "";
    for await (const chunk of res.body) {
      buf += decoder.decode(chunk, { stream: true });
      let nl;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (payload === "[DONE]") return;
        const delta = JSON.parse(payload).choices?.[0]?.delta?.content;
        if (delta) yield delta;
      }
    }
  }

  return { chat, complete, stream };
}
