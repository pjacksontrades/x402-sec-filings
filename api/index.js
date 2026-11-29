// Vercel serverless entrypoint: re-export the Express app from server.js.
// server.js only calls app.listen() when run directly, so importing it
// here does not start a listener. vercel.json rewrites all paths here.
import app from "../server.js";

export default app;
