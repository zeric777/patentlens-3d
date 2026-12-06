import "server-only";
import type { PatentRecord } from "@/lib/types";

/** 专利数据源适配器接口：PatentsView / SerpApi / Demo 均实现它 */
export interface PatentSource {
  readonly name: "patentsview" | "serpapi" | "demo";
  search(input: { query: string; keywords: string[]; cpc: string[]; limit: number }): Promise<PatentRecord[]>;
  get(number: string): Promise<PatentRecord | null>;
}
