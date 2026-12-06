import { z } from "zod";

/** 图像解析结果（Step 1 + 2） */
export const ImageAnalysis = z.object({
  productName: z.string(),
  productNameZh: z.string(),
  summaryZh: z.string(),
  features: z
    .array(z.object({ en: z.string(), zh: z.string() }))
    .min(1)
    .max(12),
  keywords: z.array(z.string()).min(1).max(20),
  cpc: z
    .array(z.object({ code: z.string(), desc: z.string() }))
    .min(1)
    .max(8),
  /** 面向 PatentsView 全文检索的英文检索式 */
  query: z.string(),
});
export type ImageAnalysis = z.infer<typeof ImageAnalysis>;

export interface PatentRecord {
  /** 规范化编号，如 "US6724906B2" */
  number: string;
  /** 展示用编号，如 "US 6,724,906 B2" */
  displayNumber: string;
  title: string;
  titleZh?: string;
  assignee: string;
  inventors: string[];
  filingDate?: string;
  grantDate?: string;
  legalStatus?: string;
  cpc: string[];
  abstract: string;
  /** 通俗中文工作原理 */
  principleZh?: string;
  /** Claim 1 拆解：每个元素一条 */
  claim1Elements?: { label: string; en: string; zh: string }[];
  claim1Note?: string;
  links: { google: string; uspto: string };
  source: "demo" | "patentsview" | "serpapi";
}

export interface SearchResultItem {
  patent: PatentRecord;
  /** 0-100 */
  similarity: number;
  reason: string;
}

export const Comparison = z.object({
  similarities: z.array(z.object({ point: z.string(), detail: z.string() })).max(10),
  differences: z.array(z.object({ point: z.string(), detail: z.string() })).max(10),
  designArounds: z.array(z.object({ idea: z.string(), rationale: z.string() })).max(8),
  riskNote: z.string(),
});
export type Comparison = z.infer<typeof Comparison>;

export type DataMode = "demo" | "live";

export interface SearchSession {
  id: string;
  createdAt: number;
  demoId?: string;
  imageDataUrl?: string;
  focusText?: string;
  analysis: ImageAnalysis;
  results: SearchResultItem[];
  mode: { ai: DataMode; patents: DataMode | "serpapi" };
  warnings: string[];
}

/** 统一的 API 错误响应 */
export interface ApiError {
  error: string;
  detail?: string;
}
