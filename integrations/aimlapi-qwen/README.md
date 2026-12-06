# AI/ML API: Qwen4 35B A3B Uncensored (server-side)

Node 18+ client (native `fetch`, no dependencies) for `aimlapi/qwen4-35b-a3b-uncensored`
(262,144-token context, 32,768 max output).

```js
import { createClient } from "./client.mjs";

const qwen = createClient(); // reads AIMLAPI_KEY from the server environment
console.log(await qwen.complete("Write a haiku about the ocean."));

for await (const text of qwen.stream({ messages: [{ role: "user", content: "Hi" }], max_tokens: 200 })) {
  process.stdout.write(text);
}
```

Set `AIMLAPI_KEY` in the server environment only; never expose it to client-side code.
Requests retry on 429/5xx/network errors (default 2 retries) with a 60s per-attempt timeout.

Test: `node --test integrations/aimlapi-qwen/`
