// Cloudflare Worker build of the x402-paid SEC filings API.
// Same behavior as server.js (Express): GET /filings is gated by the
// x402 payment middleware ($0.25 USDC on Base mainnet, payTo = Lane F
// Base wallet, settled via the PayAI public facilitator).

import { Hono } from "hono";
import { paymentMiddleware, x402ResourceServer } from "@x402/hono";
import { ExactEvmScheme } from "@x402/evm/exact/server";
import { HTTPFacilitatorClient } from "@x402/core/server";
import { getFilings, parseFilingsQuery } from "./edgar.js";
import { openApiDocument } from "./openapi.js";

const PAY_TO = "0x3fc45A74726b3b19E485eCB6eE45F2A8A1f876DB";
const NETWORK = "eip155:8453"; // Base mainnet
const PRICE = "$0.25";
const FACILITATOR_URL = "https://facilitator.payai.network";

const app = new Hono();

const facilitatorClient = new HTTPFacilitatorClient({ url: FACILITATOR_URL });
const resourceServer = new x402ResourceServer(facilitatorClient).register(
  NETWORK,
  new ExactEvmScheme(),
);

app.use(
  paymentMiddleware(
    {
      "GET /filings": {
        accepts: [{ scheme: "exact", price: PRICE, network: NETWORK, payTo: PAY_TO }],
        description:
          "Recent SEC EDGAR filings by form type (e.g. Form 4 insider filings). Live pull: company, CIK, form, filing date, accession number and filing URLs as JSON.",
        mimeType: "application/json",
      },
    },
    resourceServer,
  ),
);

app.get("/filings", async (c) => {
  const params = parseFilingsQuery({
    form: c.req.query("form"),
    days: c.req.query("days"),
    limit: c.req.query("limit"),
  });
  const result = await getFilings(params);
  return c.json(result);
});

const manifest = {
  name: "Miracle Research Agent — SEC Filings Pull",
  description:
    "Pay-per-call SEC EDGAR filings data for agents. Recent filings by form type with accession numbers and filing URLs, pulled live from EDGAR.",
  price: PRICE,
  currency: "USDC",
  network: NETWORK,
  payTo: PAY_TO,
  facilitator: FACILITATOR_URL,
  endpoints: [
    {
      method: "GET",
      path: "/filings",
      query: { form: "4", days: 7, limit: 50 },
      description: "Recent SEC filings by form type (default: Form 4, last 7 days).",
    },
  ],
};

app.get("/openapi.json", (c) => c.json(openApiDocument));
app.get("/.well-known/x402.json", (c) => c.json(manifest));
app.get("/health", (c) => c.json({ ok: true }));
app.get("/", (c) => c.json(manifest));

export default app;
