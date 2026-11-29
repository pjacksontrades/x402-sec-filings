// Miracle Research Agent — x402-paid SEC filings pull API
//
// One paid endpoint: GET /filings?form=4&days=7&limit=50
//   - Unpaid  -> HTTP 402 with x402 v2 payment requirements
//                (scheme "exact", network Base mainnet eip155:8453,
//                 asset USDC, payTo = Lane F Base wallet, $0.05/call)
//   - Paid    -> payment verified + settled via the PayAI public
//                facilitator (https://facilitator.payai.network —
//                Base mainnet, no API key / no signup for the exact
//                scheme), then live SEC EDGAR data is returned.
//
// The server never holds a private key: it only advertises the PUBLIC
// receiving address. Settlement is peer-to-peer to that wallet.

import express from "express";
import { fileURLToPath } from "url";
import { paymentMiddleware, x402ResourceServer } from "@x402/express";
import { ExactEvmScheme } from "@x402/evm/exact/server";
import { HTTPFacilitatorClient } from "@x402/core/server";
import { getFilings, parseFilingsQuery } from "./edgar.js";
import { openApiDocument } from "./openapi.js";

const PAY_TO = process.env.PAY_TO_ADDRESS || "0x3fc45A74726b3b19E485eCB6eE45F2A8A1f876DB";
const NETWORK = "eip155:8453"; // Base mainnet
const PRICE = "$0.05";
const FACILITATOR_URL = process.env.FACILITATOR_URL || "https://facilitator.payai.network";
const PORT = process.env.PORT || 4021;
const EDGAR_UA = "Miracle Research Agent pjacksontrades@gmail.com";

const app = express();

// ---- x402 wiring -----------------------------------------------------------
const facilitatorClient = new HTTPFacilitatorClient({ url: FACILITATOR_URL });
const resourceServer = new x402ResourceServer(facilitatorClient).register(
  NETWORK,
  new ExactEvmScheme(),
);
const PAYMENT_DISABLED = process.env.PAYMENT_DISABLED === "1";

// Optional Bazaar discovery extension: when a payment settles through the
// facilitator, the facilitator catalogs this resource in its discovery
// index (there is no submit/listing API — listing follows settlement).
let routeExtensions = {};
try {
  const { declareDiscoveryExtension, bazaarResourceServerExtension } = await import(
    "@x402/extensions/bazaar"
  );
  routeExtensions = declareDiscoveryExtension({
    method: "GET",
    input: { form: "4", days: 7, limit: 50 },
    inputSchema: {
      properties: {
        form: {
          type: "string",
          description: "SEC form type, e.g. 4, 8-K, 10-K, 13F-HR (comma list allowed)",
        },
        days: { type: "number", description: "Look-back window in days (1-30, default 7)" },
        limit: { type: "number", description: "Max filings to return (default 50, max 200)" },
      },
    },
    output: {
      example: {
        service: "SEC filings pull",
        form: "4",
        days: 7,
        count: 1,
        filings: [
          {
            company: "EXAMPLE INC",
            cik: "0001234567",
            form: "4",
            filing_date: "2026-11-27",
            accession_number: "0001234567-26-000001",
            filing_index_url:
              "https://www.sec.gov/Archives/edgar/data/1234567/000123456726000001/0001234567-26-000001-index.htm",
            filing_txt_url:
              "https://www.sec.gov/Archives/edgar/data/1234567/0001234567-26-000001.txt",
          },
        ],
      },
    },
  });
  if (typeof resourceServer.registerExtension === "function") {
    resourceServer.registerExtension(bazaarResourceServerExtension);
  }
} catch {
  // Discovery extension is optional; the paid route works without it.
}

if (!PAYMENT_DISABLED) {
  app.use(
    paymentMiddleware(
      {
        "GET /filings": {
          accepts: [{ scheme: "exact", price: PRICE, network: NETWORK, payTo: PAY_TO }],
          description:
            "Recent SEC EDGAR filings by form type (e.g. Form 4 insider filings). Live pull: company, CIK, form, filing date, accession number and filing URLs as JSON.",
          mimeType: "application/json",
          extensions: routeExtensions,
        },
      },
      resourceServer,
    ),
  );
}

// ---- Routes ----------------------------------------------------------------
app.get("/filings", async (req, res) => {
  const params = parseFilingsQuery(req.query);
  const result = await getFilings(params);
  res.json(result);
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

app.get("/openapi.json", (_req, res) => res.json(openApiDocument));
app.get("/.well-known/x402.json", (_req, res) => res.json(manifest));
app.get("/health", (_req, res) => res.json({ ok: true }));
app.get("/", (_req, res) => res.json(manifest));

// Exported for serverless hosts (Vercel api/index.js). When run directly
// (`node server.js`, Docker, Render) the listener below still starts.
export default app;

const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
  app.listen(PORT, () => {
    console.log(`x402 SEC filings API listening on :${PORT}`);
    console.log(`  GET /filings  -> ${PRICE} USDC on Base, payTo ${PAY_TO}`);
    console.log(`  facilitator: ${FACILITATOR_URL}`);
  });
}
