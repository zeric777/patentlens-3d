import "server-only";
import { activePatents, config } from "../config";
import { fetchWithTimeout, UpstreamError } from "../http";
import type { PatentSource } from "./source";
import type { PatentRecord } from "@/lib/types";
import { canonicalNumber, displayNumber, parsePatentNumber, patentLinks } from "@/lib/patent-number";

/**
 * PatentsView PatentSearch API (v1) 客户端
 * 文档：https://search.patentsview.org/docs/
 * - POST https://search.patentsview.org/api/v1/patent/  body {q, f, o, s}
 * - 认证头 X-Api-Key
 * 字段集在 API 版本间有过调整，这里请求完整嵌套对象并做容错解析；
 * 若服务端拒绝字段列表（400），自动退回最小字段集。
 */
const BASE = process.env.PATENTSVIEW_BASE_URL || "https://search.patentsview.org/api/v1";

const FULL_FIELDS = [
  "patent_id",
  "patent_title",
  "patent_abstract",
  "patent_date",
  "patent_type",
  "assignees",
  "inventors",
  "cpc_current",
  "application",
];
const MIN_FIELDS = ["patent_id", "patent_title", "patent_abstract", "patent_date"];

type Raw = Record<string, unknown>;

async function post(endpoint: string, body: unknown): Promise<Raw> {
  const res = await fetchWithTimeout(`${BASE}/${endpoint}/`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": activePatents().key },
    body: JSON.stringify(body),
    timeoutMs: config.timeouts.patentApiMs,
    retries: 1,
    upstream: "PatentsView",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new UpstreamError(`PatentsView ${endpoint} 返回 ${res.status}: ${text.slice(0, 200)}`, res.status, "PatentsView");
  }
  return (await res.json()) as Raw;
}

async function queryPatents(q: unknown, size: number): Promise<Raw[]> {
  const body = (f: string[]) => ({ q, f, o: { size }, s: [{ patent_date: "desc" }] });
  let data: Raw;
  try {
    data = await post("patent", body(FULL_FIELDS));
  } catch (e) {
    if (e instanceof UpstreamError && e.status === 400) data = await post("patent", body(MIN_FIELDS));
    else throw e;
  }
  return (data.patents as Raw[]) ?? [];
}

const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
const arr = (v: unknown): Raw[] => (Array.isArray(v) ? (v as Raw[]) : []);

function toRecord(r: Raw): PatentRecord | null {
  const id = str(r.patent_id ?? r.patent_number);
  const parsed = parsePatentNumber(id);
  if (!parsed) return null;
  const assignees = arr(r.assignees)
    .map((a) => str(a.assignee_organization) || [str(a.assignee_individual_name_first), str(a.assignee_individual_name_last)].join(" ").trim())
    .filter(Boolean);
  const inventors = arr(r.inventors)
    .map((i) => [str(i.inventor_name_first), str(i.inventor_name_last)].join(" ").trim())
    .filter(Boolean);
  const cpc = Array.from(
    new Set(
      arr(r.cpc_current)
        .map((c) => str(c.cpc_group_id || c.cpc_subgroup_id || c.cpc_subclass_id))
        .filter(Boolean)
        .map((c) => c.replace(/^([A-H]\d\d[A-Z])(\d)/, "$1$2")),
    ),
  ).slice(0, 6);
  const app = arr(r.application)[0] ?? (r.application as Raw | undefined);
  return {
    number: canonicalNumber(parsed),
    displayNumber: displayNumber(parsed),
    title: str(r.patent_title),
    assignee: assignees[0] ?? "Individual",
    inventors,
    grantDate: str(r.patent_date) || undefined,
    filingDate: app ? str((app as Raw).filing_date) || undefined : undefined,
    legalStatus: undefined,
    cpc,
    abstract: str(r.patent_abstract),
    links: patentLinks(parsed),
    source: "patentsview",
  };
}

export const patentsViewSource: PatentSource = {
  name: "patentsview",
  async search({ query, keywords, cpc, limit }) {
    const words = [query, ...keywords].join(" ").replace(/[^\w\s-]/g, " ").trim();
    const textQ = {
      _or: [{ _text_any: { patent_abstract: words } }, { _text_any: { patent_title: words } }],
    };
    const cpcGroups = cpc.map((c) => c.replace(/\s/g, "")).filter(Boolean);
    // 先做 CPC 约束检索，结果不足再放宽
    let rows: Raw[] = [];
    if (cpcGroups.length) {
      const subclasses = Array.from(new Set(cpcGroups.map((c) => c.slice(0, 4))));
      try {
        rows = await queryPatents({ _and: [textQ, { "cpc_current.cpc_subclass_id": subclasses }] }, limit * 3);
      } catch (e) {
        if (!(e instanceof UpstreamError && e.status === 400)) throw e;
      }
    }
    if (rows.length < limit) {
      const more = await queryPatents(textQ, limit * 3);
      const seen = new Set(rows.map((r) => str(r.patent_id)));
      rows = rows.concat(more.filter((r) => !seen.has(str(r.patent_id))));
    }
    return rows.map(toRecord).filter((x): x is PatentRecord => !!x && !!x.title);
  },
  async get(number) {
    const p = parsePatentNumber(number);
    if (!p) return null;
    const rows = await queryPatents({ patent_id: p.digits }, 1);
    const rec = rows[0] ? toRecord(rows[0]) : null;
    if (!rec) return null;
    if (p.kind) {
      rec.number = canonicalNumber(p);
      rec.displayNumber = displayNumber(p);
      rec.links = patentLinks(p);
    }
    // 尝试读取权利要求（claims 端点为 beta，失败不影响主流程）
    try {
      const data = await post("g_claim", {
        q: { patent_id: p.digits },
        f: ["claim_sequence", "claim_text", "claim_dependent"],
        o: { size: 5 },
        s: [{ claim_sequence: "asc" }],
      });
      const claims = arr(data.g_claims ?? data.claims);
      const first = claims.find((c) => Number(c.claim_sequence) <= 1) ?? claims[0];
      const text = first ? str(first.claim_text) : "";
      if (text) {
        rec.claim1Elements = splitClaim(text);
        rec.claim1Note = "Claim 1 原文由 PatentsView 返回并按分号自动切分，未经人工校对。";
      }
    } catch {
      rec.claim1Note = "PatentsView 权利要求端点暂不可用，请通过下方链接查看原文。";
    }
    return rec;
  },
};

/** 按分号 / 冒号把权利要求切分为要素 */
export function splitClaim(text: string) {
  const body = text.replace(/^\s*1\.\s*/, "");
  const [preamble, rest = ""] = body.split(/:\s*(?=\S)/, 2);
  const parts = rest ? rest.split(/;\s*(?:and\s+)?/).filter((s) => s.trim().length > 3) : [];
  const out = [{ label: "前序", en: preamble.trim() + (rest ? ":" : ""), zh: "" }];
  parts.forEach((p, i) => out.push({ label: `(${String.fromCharCode(97 + i)})`, en: p.trim(), zh: "" }));
  return out;
}
