// Shared SEC EDGAR live-pull logic (used by both the Express server and
// the Cloudflare Worker build). Source: EDGAR daily form index files.
// EDGAR fair access: declared user agent, well under 10 req/sec.

const EDGAR_UA = "Miracle Research Agent pjacksontrades@gmail.com";
const dayCache = new Map(); // yyyymmdd -> parsed rows[]

function quarterOf(month1to12) {
  return Math.floor((month1to12 - 1) / 3) + 1;
}

async function fetchDayIndex(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  const stamp = `${y}${m}${d}`;
  if (dayCache.has(stamp)) return dayCache.get(stamp);
  const url = `https://www.sec.gov/Archives/edgar/daily-index/${y}/QTR${quarterOf(
    date.getUTCMonth() + 1,
  )}/form.${stamp}.idx`;
  let rows = [];
  try {
    const res = await fetch(url, { headers: { "User-Agent": EDGAR_UA } });
    if (res.ok) {
      const text = await res.text();
      rows = parseFormIndex(text);
    }
  } catch {
    rows = [];
  }
  dayCache.set(stamp, rows);
  return rows;
}

export function parseFormIndex(text) {
  const rows = [];
  const lineRe = /^(.+?)\s{2,}(.+?)\s+(\d{7,10})\s+(\d{8})\s+(edgar\/data\/\S+)\s*$/;
  let pastHeader = false;
  for (const line of text.split("\n")) {
    if (/^-+$/.test(line.trim())) {
      pastHeader = true;
      continue;
    }
    if (!pastHeader) continue;
    const match = line.match(lineRe);
    if (!match) continue;
    const [, form, company, cik, yyyymmdd, file] = match;
    const accession = file.split("/").pop().replace(/\.txt$/, "");
    const accessionNoDashes = accession.replace(/-/g, "");
    rows.push({
      company: company.trim(),
      cik: cik.padStart(10, "0"),
      form: form.trim(),
      filing_date: `${yyyymmdd.slice(0, 4)}-${yyyymmdd.slice(4, 6)}-${yyyymmdd.slice(6, 8)}`,
      accession_number: accession,
      filing_index_url: `https://www.sec.gov/Archives/edgar/data/${Number(
        cik,
      )}/${accessionNoDashes}/${accession}-index.htm`,
      filing_txt_url: `https://www.sec.gov/Archives/${file}`,
    });
  }
  return rows;
}

export async function getFilings({ forms, days, limit }) {
  const filings = [];
  const now = new Date();
  for (let i = 0; i < days && filings.length < limit; i++) {
    const day = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i),
    );
    const rows = await fetchDayIndex(day);
    for (const row of rows) {
      if (forms.includes(row.form.toUpperCase())) {
        filings.push(row);
        if (filings.length >= limit) break;
      }
    }
  }
  return {
    service: "SEC filings pull",
    source: "SEC EDGAR daily form index (live pull)",
    form: forms.join(","),
    days,
    count: filings.length,
    generated_at: new Date().toISOString(),
    filings,
  };
}

export function parseFilingsQuery(query) {
  const forms = String(query.form || "4")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  const days = Math.min(30, Math.max(1, parseInt(query.days, 10) || 7));
  const limit = Math.min(200, Math.max(1, parseInt(query.limit, 10) || 50));
  return { forms, days, limit };
}
