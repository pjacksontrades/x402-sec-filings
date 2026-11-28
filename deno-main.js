// Deno Deploy entrypoint: serves the Hono x402 app (worker.js).
import app from "./worker.js";

Deno.serve(app.fetch);
