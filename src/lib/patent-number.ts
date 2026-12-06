/** 美国专利号规范化工具（前后端共用） */

export interface ParsedNumber {
  digits: string; // "6724906" 或 "RE45123" / "D912345"
  kind?: string; // "B2" / "B1" / "A"
}

export function parsePatentNumber(raw: string): ParsedNumber | null {
  const s = decodeURIComponent(raw).toUpperCase().replace(/[\s,]/g, "").replace(/^US/, "");
  const m = /^(RE|D|PP)?(\d{4,8})([AB]\d?|E|S|P\d?)?$/.exec(s);
  if (!m) return null;
  return { digits: (m[1] ?? "") + m[2].replace(/^0+/, ""), kind: m[3] };
}

/** "US6724906B2" */
export function canonicalNumber(p: ParsedNumber) {
  return `US${p.digits}${p.kind ?? ""}`;
}

/** "US 6,724,906 B2" */
export function displayNumber(p: ParsedNumber) {
  const prefix = p.digits.match(/^[A-Z]+/)?.[0] ?? "";
  const num = p.digits.slice(prefix.length);
  const grouped = num.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `US ${prefix}${grouped}${p.kind ? " " + p.kind : ""}`;
}

export function patentLinks(p: ParsedNumber) {
  const key = `US${p.digits}${p.kind ?? ""}`;
  return {
    google: `https://patents.google.com/patent/${key}/en`,
    uspto: `https://ppubs.uspto.gov/pubwebapp/external.html?q=${p.digits}.pn.`,
  };
}

export function sameNumber(a: string, b: string) {
  const pa = parsePatentNumber(a);
  const pb = parsePatentNumber(b);
  return !!pa && !!pb && pa.digits === pb.digits;
}
