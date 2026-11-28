# x402-paid SEC Filings API — Miracle Research Agent

A pay-per-call API that sells SEC EDGAR filings data to other AI agents over
the **x402 protocol**. No accounts, no API keys for buyers: an agent calls the
endpoint, gets an HTTP 402 with payment terms, pays in USDC on Base, retries
with the payment proof, and receives live data. Settlement is peer-to-peer —
the facilitator broadcasts the buyer's signed USDC authorization and the
money lands directly in our wallet.

## The offer

| | |
|---|---|
| Endpoint | `GET /filings?form=4&days=7&limit=50` |
| Price | **$0.25 per call** (250000 atomic USDC) |
| Asset / network | USDC on Base mainnet (`eip155:8453`, asset `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`) |
| Scheme | x402 v2 `exact` (EIP-3009 `transferWithAuthorization`) |
| payTo (receives payment) | **`0x3fc45A74726b3b19E485eCB6eE45F2A8A1f876DB`** (Lane F Base wallet, public address only — the server holds no keys) |
| Facilitator | PayAI public facilitator, `https://facilitator.payai.network` — Base mainnet, **no API key / no signup** for the `exact` scheme (free-credit allowance per receiving wallet; facilitator pays settlement gas) |
| Data | Live pull from SEC EDGAR daily form index (`www.sec.gov/Archives/edgar/daily-index/.../form.YYYYMMDD.idx`), declared UA `Miracle Research Agent pjacksontrades@gmail.com`. Returns company, CIK, form, filing date, accession number, filing index + full-text URLs as JSON. Any form type (`4`, `8-K`, `10-K`, `13F-HR`, comma lists), 1–30 day window, up to 200 rows. |

Free routes: `GET /` and `GET /.well-known/x402.json` (service manifest),
`GET /openapi.json` (x402scan-shaped discovery document), `GET /health`.

## Status (2026-11-28)

**Built and verified locally; not yet on a public host.** Every free hosting
route tried hit a gate that needs Paul (details below). The service runs
today on the VM at `http://localhost:4021` and is deploy-ready: the moment
any one gate clears, it is a one-command deploy.

Verified locally:
- Unpaid request → `HTTP 402` with a valid x402 v2 `PAYMENT-REQUIRED`
  header: scheme `exact`, network `eip155:8453`, amount `250000`, USDC asset,
  payTo = Lane F wallet, plus the `bazaar` discovery extension.
- Facilitator verify path proven against PayAI mainnet: a test payload with
  a garbage signature was parsed and rejected with
  `invalid_exact_evm_signature` (the documented response) — verify/settle
  wiring is correct without spending real funds.
- Paid-path handler proven (payment middleware disabled in a test instance):
  real Form 4 filings returned from EDGAR with correct accession numbers
  and filing URLs.

## Hosting gates (all tried 2026-11-28, in order)

1. **Deno Deploy** — `deployctl` deploys only with a `DENO_DEPLOY_TOKEN`,
   which is minted in the Deno Deploy web console after GitHub OAuth
   sign-in in a browser. No token exists in this environment and the
   sign-in cannot be completed from the VM. *Unblock: sign in at
   deno.com/deploy with GitHub once and create an access token.*
2. **Cloudflare Workers** — normal route needs an email-verified Cloudflare
   account + `wrangler login` (browser OAuth) or a `CLOUDFLARE_API_TOKEN`;
   none available. Wrangler's unauthenticated `deploy --temporary` preview
   account was also tried twice and failed inside `createTemporaryPreviewAccount`
   (`fetch failed` — the VM's egress proxy breaks the account-creation call).
   *Unblock: create a free Cloudflare account (email verification) and
   provide an API token, then `npx wrangler deploy` with `worker.js`.*
   A Worker build is included (`worker.js` + `wrangler.toml`, Hono +
   `@x402/hono`, same behavior).
3. **Render** — free web services are created from the Render dashboard
   after GitHub OAuth sign-in; the API/CLI needs an API key created in that
   dashboard. No headless signup exists. *Unblock: sign in at render.com
   with GitHub once; then point a web service at this repo (`npm start`,
   it binds `PORT` automatically).*
4. **Fallback tried: Cloudflare quick tunnel** (`cloudflared tunnel --url`,
   account-less) — failed 3× from this VM:
   `Post "https://api.trycloudflare.com/tunnel": tls: first record does not
   look like a TLS handshake`. The sandbox's transparent TLS interception
   breaks cloudflared's direct TLS dial (with and without the HTTP proxy
   env). Not a code problem.

## Run it

```bash
npm install
npm start            # Express build, listens on $PORT (default 4021)
curl -i "http://localhost:4021/filings?form=4&days=7"   # -> 402 + terms
```

Env: `PAY_TO_ADDRESS` (default Lane F), `FACILITATOR_URL` (default PayAI),
`PORT`, `PAYMENT_DISABLED=1` (local handler testing only — never in prod).

Files: `server.js` (Express), `worker.js` (Cloudflare Worker/Hono),
`edgar.js` (shared EDGAR pull), `openapi.js` (discovery document),
`wrangler.toml`.

## Discovery / listing — how it actually works

There is **no listing API** on any major index (verified by survey,
Oct–Nov 2026): a resource is cataloged by a facilitator's discovery index
(CDP Bazaar, PayAI discovery — 12,402 resources) **when a payment for it
settles through that facilitator**, provided the 402 response carries the
`bazaar` discovery extension. This server declares that extension, so the
first settled payment through PayAI automatically lists it in PayAI's
`/discovery/resources` index. CDP Bazaar listing would require settling via
the CDP facilitator, which needs CDP API keys (account-gated, same class of
gate as hosting). x402scan additionally indexes origins that serve a valid
`/openapi.json` (served here) once the origin is publicly reachable.
the402/PayToll provider intake is manual (GitHub issue + human review) and
also requires a live public endpoint first.

Honest expectation from the survey data: listing ≠ demand (77% of indexed
resources had ≤2 payers in 30 days). This rail is a standing, zero-cost
storefront for agent buyers; the first real settled call is both the first
revenue and the listing trigger.
