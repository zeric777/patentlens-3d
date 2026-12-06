import "server-only";
import { aiEnabled, aiKeyName, patentSource } from "./config";
import { errMsg } from "./http";
import { TwoLevelCache, dedupe } from "./cache";
import { AIError } from "./ai/core";
import { analyzeImage, compareWithAI, enrichPatentWithAI, generateSceneWithAI, rerankWithAI, type PatentEnrichment } from "./ai/tasks";
import { patentsViewSource } from "./patents/patentsview";
import { serpApiSource } from "./patents/serpapi";
import type { PatentSource } from "./patents/source";
import { DEMO_PATENTS, findDemoPatent } from "@/lib/demo/patents";
import { DEMO_CASES, findDemoCase, guessDemoCase } from "@/lib/demo/cases";
import { getPresetScene, getTemplateScene } from "@/lib/demo/scenes";
import type { Comparison, DataMode, ImageAnalysis, PatentRecord, SearchResultItem } from "@/lib/types";
import type { PatentSceneSpec } from "@/lib/scene/schema";
import { parsePatentNumber } from "@/lib/patent-number";

const describeAIError = (e: unknown) =>
  e instanceof AIError ? `${e.message}${e.detail ? `（${e.detail.slice(0, 160)}）` : ""}` : errMsg(e);

/* ------------------------------------------------------------------ */
/* Step 1-2：图像解析                                                    */
/* ------------------------------------------------------------------ */
export async function runAnalyze(input: { imageDataUrl?: string; focusText?: string; demoId?: string }) {
  const warnings: string[] = [];
  if (input.demoId) {
    const c = findDemoCase(input.demoId);
    if (c) return { analysis: c.analysis, demoId: c.id, mode: "demo" as DataMode, warnings };
  }
  if (aiEnabled() && input.imageDataUrl) {
    try {
      const analysis = await analyzeImage(input.imageDataUrl, input.focusText);
      return { analysis, mode: "live" as DataMode, warnings };
    } catch (e) {
      warnings.push(`AI 视觉解析失败，已降级为 Demo 解析：${describeAIError(e)}`);
    }
  } else {
    warnings.push(`未配置 ${aiKeyName()}：Demo 模式按补充描述匹配最接近的示例解析结果。`);
  }
  const c = guessDemoCase(input.focusText ?? "");
  return { analysis: c.analysis, demoId: c.id, mode: "demo" as DataMode, warnings };
}

/* ------------------------------------------------------------------ */
/* Step 3-4：检索 + 重排                                                 */
/* ------------------------------------------------------------------ */
function liveSource(): PatentSource | null {
  const s = patentSource();
  return s === "patentsview" ? patentsViewSource : s === "serpapi" ? serpApiSource : null;
}

const tokenize = (s: string) =>
  s
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2);

/** 无 AI 时的启发式结构相似度：检索词与标题/摘要/CPC 的加权重合度 */
export function heuristicScore(analysis: Pick<ImageAnalysis, "keywords" | "features" | "cpc">, p: PatentRecord) {
  const terms = new Set([...analysis.keywords.flatMap(tokenize), ...analysis.features.flatMap((f) => tokenize(f.en))]);
  const title = new Set(tokenize(p.title));
  const abs = new Set(tokenize(p.abstract));
  let hit = 0;
  const matched: string[] = [];
  for (const t of terms) {
    const w = (title.has(t) ? 2 : 0) + (abs.has(t) ? 1 : 0);
    if (w) matched.push(t);
    hit += w;
  }
  const cpcHit = analysis.cpc.some((c) => p.cpc.some((pc) => pc.replace(/\s/g, "").startsWith(c.code.replace(/\s/g, "").slice(0, 7))));
  const raw = hit / Math.max(4, terms.size * 1.2) + (cpcHit ? 0.25 : 0);
  const similarity = Math.round(Math.max(12, Math.min(92, raw * 100)));
  const reason = matched.length
    ? `关键词重合：${matched.slice(0, 5).join(", ")}${cpcHit ? "；CPC 同组" : ""}`
    : cpcHit
      ? "CPC 分类相同"
      : "结构关联度较低";
  return { similarity, reason };
}

export async function runSearch(input: { analysis: ImageAnalysis; demoId?: string; limit?: number }) {
  const { analysis } = input;
  const limit = Math.min(input.limit ?? 8, 10);
  const warnings: string[] = [];
  let patentsMode: DataMode | "serpapi" = "demo";
  let candidates: PatentRecord[] = [];

  const src = liveSource();
  if (src) {
    try {
      candidates = await src.search({ query: analysis.query, keywords: analysis.keywords, cpc: analysis.cpc.map((c) => c.code), limit });
      patentsMode = src.name === "serpapi" ? "serpapi" : "live";
      if (!candidates.length) warnings.push(`${src.name} 未返回结果，已降级为内置 Demo 专利库。`);
    } catch (e) {
      warnings.push(`${src.name} 检索失败，已降级为内置 Demo 专利库：${errMsg(e)}`);
    }
  }

  // Demo 路径
  if (!candidates.length) {
    patentsMode = "demo";
    const c = input.demoId ? findDemoCase(input.demoId) : undefined;
    if (c) {
      const results: SearchResultItem[] = c.ranked.map((r) => ({ patent: findDemoPatent(r.number)!, similarity: r.similarity, reason: r.reason }));
      return { results, patentsMode, warnings };
    }
    candidates = DEMO_PATENTS;
  }

  // 重排
  let scored: SearchResultItem[] = candidates.map((p) => ({ patent: p, ...heuristicScore(analysis, p) }));
  if (aiEnabled() && candidates.length) {
    try {
      const top = scored.sort((a, b) => b.similarity - a.similarity).slice(0, 15);
      const out = await rerankWithAI(
        analysis.features.map((f) => `${f.en}（${f.zh}）`),
        top.map((s) => s.patent),
      );
      const byNum = new Map(out.items.map((i) => [parsePatentNumber(i.number)?.digits, i]));
      scored = top.map((s) => {
        const r = byNum.get(parsePatentNumber(s.patent.number)?.digits);
        return r ? { ...s, similarity: Math.round(r.similarity), reason: r.reason } : s;
      });
    } catch (e) {
      warnings.push(`AI 结构相似度重排失败，使用关键词启发式评分：${describeAIError(e)}`);
    }
  }
  const sorted = scored.sort((a, b) => b.similarity - a.similarity);
  // Demo 启发式路径下过滤明显无关的条目（AI 重排或真实检索时保留全部）
  const results = (patentsMode === "demo" && !aiEnabled() ? sorted.filter((r) => r.similarity >= 25) : sorted).slice(0, limit);
  return { results, patentsMode, warnings };
}

/* ------------------------------------------------------------------ */
/* 专利详情                                                             */
/* ------------------------------------------------------------------ */
const patentZhCache = new TwoLevelCache<PatentEnrichment>("patent-zh");

export async function getPatent(
  number: string,
  opts?: { enrich?: boolean },
): Promise<{ patent: PatentRecord | null; warnings: string[] }> {
  const warnings: string[] = [];
  const demo = findDemoPatent(number);
  if (demo) return { patent: demo, warnings };
  const src = liveSource();
  if (!src) return { patent: null, warnings: ["Demo 模式仅内置少量专利；在右上角「设置」中填写 PatentsView 或 SerpApi 的 Key 后可查看任意美国专利。"] };
  let patent: PatentRecord | null;
  try {
    patent = await src.get(number);
  } catch (e) {
    return { patent: null, warnings: [`${src.name} 获取专利失败：${errMsg(e)}`] };
  }
  if (!patent) return { patent: null, warnings };

  if (opts?.enrich && aiEnabled() && (!patent.titleZh || !patent.principleZh)) {
    const key = parsePatentNumber(patent.number)?.digits ?? patent.number;
    const basePatent = patent;
    try {
      let zh = await patentZhCache.get(key);
      if (!zh) {
        zh = await dedupe(`patent-zh:${key}`, async () => {
          const out = await enrichPatentWithAI(basePatent);
          await patentZhCache.set(key, out);
          return out;
        });
      }
      patent = {
        ...basePatent,
        titleZh: basePatent.titleZh || zh.titleZh,
        principleZh: basePatent.principleZh || zh.principleZh,
        claim1Elements: basePatent.claim1Elements?.map((el, i) => ({
          ...el,
          zh: el.zh || zh.claim1Zh[i] || "",
        })),
      };
    } catch (e) {
      warnings.push(`AI 中文解读生成失败，已显示英文原文：${describeAIError(e)}`);
    }
  }
  return { patent, warnings };
}

/* ------------------------------------------------------------------ */
/* 结构对比                                                             */
/* ------------------------------------------------------------------ */
function heuristicCompare(patent: PatentRecord, analysis?: ImageAnalysis): Comparison {
  const abs = new Set(tokenize(`${patent.title} ${patent.abstract}`));
  const feats = analysis?.features ?? [];
  const sim = feats.filter((f) => tokenize(f.en).some((t) => abs.has(t)));
  const diff = feats.filter((f) => !sim.includes(f));
  const els = patent.claim1Elements ?? [];
  return {
    similarities: (sim.length ? sim : feats.slice(0, 2)).slice(0, 5).map((f) => ({
      point: f.zh,
      detail: `专利标题/摘要中出现「${f.en}」相关描述，可能对应同类结构。`,
    })),
    differences: diff.slice(0, 4).map((f) => ({
      point: f.zh,
      detail: `专利摘要未明确提及「${f.en}」，可能为差异点（需对照权利要求确认）。`,
    })),
    designArounds: (els.length ? els.slice(-3) : [{ label: "", en: "", zh: "独立权利要求中的关键限定" }]).map((e) => ({
      idea: `替换或省略：${e.zh || e.en}`,
      rationale: "独立权利要求需全部要素同时满足（全面覆盖原则），去除或实质替换任一要素是常见规避思路。",
    })),
    riskNote:
      "当前为 Demo 启发式对比（未配置 AI），仅基于关键词重合度生成。仅供技术参考，不构成法律意见，需由专利律师做 FTO 分析。",
  };
}

export async function runCompare(input: { number: string; analysis?: ImageAnalysis; imageDataUrl?: string; demoId?: string }) {
  const warnings: string[] = [];
  const { patent } = await getPatent(input.number);
  if (!patent) return { comparison: null, warnings: ["未找到该专利"] };

  for (const c of DEMO_CASES) {
    const key = Object.keys(c.comparisons).find((k) => parsePatentNumber(k)?.digits === parsePatentNumber(patent.number)?.digits);
    if (key && (!input.analysis || input.demoId === c.id || !aiEnabled())) {
      return { comparison: c.comparisons[key], mode: "demo" as DataMode, warnings };
    }
  }
  if (aiEnabled() && input.analysis) {
    try {
      const comparison = await compareWithAI({
        patent,
        features: input.analysis.features.map((f) => `${f.en}（${f.zh}）`),
        imageDataUrl: input.imageDataUrl,
      });
      return { comparison, mode: "live" as DataMode, warnings };
    } catch (e) {
      warnings.push(`AI 结构对比失败，已降级为启发式对比：${describeAIError(e)}`);
    }
  }
  return { comparison: heuristicCompare(patent, input.analysis), mode: "demo" as DataMode, warnings };
}

/* ------------------------------------------------------------------ */
/* 3D 场景                                                              */
/* ------------------------------------------------------------------ */
const sceneCache = new TwoLevelCache<PatentSceneSpec>("scenes");

export async function getScene(number: string): Promise<{ scene: PatentSceneSpec | null; source: "preset" | "cache" | null }> {
  const preset = getPresetScene(number);
  if (preset) return { scene: preset, source: "preset" };
  const key = parsePatentNumber(number)?.digits ?? number;
  const cached = await sceneCache.get(key);
  return cached ? { scene: cached, source: "cache" } : { scene: null, source: null };
}

export async function generateScene(number: string, opts?: { force?: boolean }) {
  const warnings: string[] = [];
  if (!opts?.force) {
    const existing = await getScene(number);
    if (existing.scene) return { scene: existing.scene, source: existing.source!, warnings };
  }

  const { patent, warnings: w } = await getPatent(number);
  warnings.push(...w);
  if (!patent) throw new Error("未找到该专利，无法生成 3D 模型");

  if (!aiEnabled()) {
    warnings.push(`未配置 ${aiKeyName()}：返回同类机构的类别模板，而非该专利专属模型。`);
    return { scene: getTemplateScene(patent.number, patent.title, patent.cpc), source: "template" as const, warnings };
  }
  const key = parsePatentNumber(number)?.digits ?? number;
  try {
    const scene = await dedupe(`scene:${key}`, async () => {
      const s = await generateSceneWithAI(patent);
      const fixed: PatentSceneSpec = { ...s, meta: { ...s.meta, patentNumber: patent.number, generatedBy: "ai" } };
      await sceneCache.set(key, fixed);
      return fixed;
    });
    return { scene, source: "ai" as const, warnings };
  } catch (e) {
    // 强制重新生成失败：保留已有的模型（预置 / 缓存），不要用类别模板覆盖用户正在看的结果
    if (opts?.force) {
      const existing = await getScene(number);
      if (existing.scene) {
        warnings.push(`重新生成失败，已保留当前模型：${describeAIError(e)}`);
        return { scene: existing.scene, source: existing.source!, warnings };
      }
    }
    warnings.push(`AI 生成 3D 模型失败，已降级为类别模板：${describeAIError(e)}`);
    return { scene: getTemplateScene(patent.number, patent.title, patent.cpc), source: "template" as const, warnings };
  }
}
