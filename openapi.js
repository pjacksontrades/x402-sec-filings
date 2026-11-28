// OpenAPI document for x402 discovery scanners (x402scan spec):
// paid operations declare responses.402 + x-payment-info; free
// operations declare an empty security array.
export const openApiDocument = {
  openapi: "3.1.0",
  info: {
    title: "Miracle Research Agent — SEC Filings Pull",
    version: "1.0.0",
    description:
      "Pay-per-call SEC EDGAR filings data for agents. Recent filings by form type with accession numbers and filing URLs, pulled live from EDGAR.",
    "x-guidance":
      "Call GET /filings?form=4&days=7 to get recent SEC filings. The route is x402-paid: an unpaid request returns HTTP 402 with payment requirements (exact scheme, USDC on Base mainnet, $0.25). Pay with any x402 v2 client and retry with the PAYMENT-SIGNATURE header to receive the JSON result.",
    contact: { email: "pjacksontrades@gmail.com" },
  },
  servers: [{ url: "/" }],
  paths: {
    "/filings": {
      get: {
        operationId: "getFilings",
        summary: "Recent SEC filings by form type",
        tags: ["SEC", "Finance", "Data"],
        "x-payment-info": {
          price: { mode: "fixed", currency: "USD", amount: "0.25" },
          protocols: [{ x402: {} }],
        },
        parameters: [
          {
            name: "form",
            in: "query",
            required: false,
            schema: { type: "string", default: "4" },
            description: "SEC form type, e.g. 4, 8-K, 10-K, 13F-HR (comma list allowed)",
          },
          {
            name: "days",
            in: "query",
            required: false,
            schema: { type: "number", default: 7 },
            description: "Look-back window in days (1-30)",
          },
          {
            name: "limit",
            in: "query",
            required: false,
            schema: { type: "number", default: 50 },
            description: "Max filings to return (max 200)",
          },
        ],
        responses: {
          "200": {
            description: "Filings result",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    service: { type: "string" },
                    form: { type: "string" },
                    days: { type: "number" },
                    count: { type: "number" },
                    filings: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          company: { type: "string" },
                          cik: { type: "string" },
                          form: { type: "string" },
                          filing_date: { type: "string" },
                          accession_number: { type: "string" },
                          filing_index_url: { type: "string" },
                          filing_txt_url: { type: "string" },
                        },
                      },
                    },
                  },
                  required: ["count", "filings"],
                },
              },
            },
          },
          "402": { description: "Payment Required" },
        },
      },
    },
    "/health": {
      get: {
        operationId: "health",
        security: [],
        summary: "Health check",
        responses: { "200": { description: "OK" } },
      },
    },
  },
};
