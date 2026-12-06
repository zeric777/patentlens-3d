import "server-only";
import { activePatents, config } from "../config";
import { fetchWithTimeout, UpstreamError } from "../http";
import type { PatentSource } from "./source";
import type { PatentRecord } from "@/lib/types";
import { canonicalNumber, displayNumber, parsePatentNumber, patentLinks } from "@/lib/patent-number";
import { splitClaim } from "./patentsview";

/**
 * SerpApi Google Patents 适配器（预留 / 备选数据源）
 * https://serpapi.com/google-patents-api
 * https://serpapi.com/google-patents-details-api
 */
type Raw = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));

async function get(params: Record<string, string>): Promise<Raw> {
  const qs = new URLSearchParams({ ...params, api_key: activePatents().key });
  const res = await fetchWithTimeout(`${config.serpApiBaseUrl.replace(/\/$/, "")}/search.json?${qs}`, {
    timeoutMs: config.timeouts.patentApiMs,
    retries: 1,
    upstream: "SerpApi",
  });
  if (!res.ok) throw new UpstreamError(`SerpApi 返回 ${res.status}`, res.status, "SerpApi");
  const data = (await res.json()) as Raw;
  if (data.error) throw new UpstreamError(`SerpApi: ${str(data.error)}`, 502, "SerpApi");
  return data;
}

function fromOrganic(r: Raw): PatentRecord | null {
  const pubNo = str(r.publication_number || r.patent_id).replace(/^patent\//, "").replace(/\/.*$/, "");
  const p = parsePatentNumber(pubNo);
  if (!p) return null;
  return {
    number: canonicalNumber(p),
    displayNumber: displayNumber(p),
    title: str(r.title),
    assignee: str(r.assignee) || "Individual",
    inventors: str(r.inventor) ? [str(r.inventor)] : [],
    filingDate: str(r.filing_date) || undefined,
    grantDate: str(r.grant_date || r.publication_date) || undefined,
    cpc: [],
    abstract: str(r.snippet),
    links: patentLinks(p),
    source: "serpapi",
  };
}

export const serpApiSource: PatentSource = {
  name: "serpapi",
  async search({ query, cpc, limit }) {
    const q = [query, ...cpc.slice(0, 2).map((c) => `cpc=${c.replace(/\s/g, "")}`)].join(" ");
    const data = await get({ engine: "google_patents", q, country: "US", num: String(Math.max(10, limit)) });
    const rows = (data.organic_results as Raw[]) ?? [];
    return rows.map(fromOrganic).filter((x): x is PatentRecord => !!x && x.number.startsWith("US"));
  },
  async get(number) {
    const p = parsePatentNumber(number);
    if (!p) return null;
    const data = await get({ engine: "google_patents_details", patent_id: `patent/${canonicalNumber(p)}/en` });
    const claims = (data.claims as unknown[]) ?? [];
    const cls = ((data.classifications as Raw[]) ?? []).map((c) => str(c.code)).filter(Boolean);
    const rec: PatentRecord = {
      number: canonicalNumber(p),
      displayNumber: displayNumber(p),
      title: str(data.title),
      assignee: str(((data.assignees as unknown[]) ?? [])[0]) || "Individual",
      inventors: ((data.inventors as Raw[]) ?? []).map((i) => str(i.name)),
      filingDate: str(data.filing_date) || undefined,
      grantDate: str(data.publication_date) || undefined,
      legalStatus: str(data.legal_status) || undefined,
      cpc: cls.slice(0, 6),
      abstract: str(data.abstract),
      links: patentLinks(p),
      source: "serpapi",
    };
    if (typeof claims[0] === "string") {
      rec.claim1Elements = splitClaim(claims[0]);
      rec.claim1Note = "Claim 1 由 SerpApi 返回并自动切分，未经人工校对。";
    }
    return rec;
  },
};
