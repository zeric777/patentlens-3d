import "server-only";
import { z } from "zod";
import { activeAI, config } from "../config";
import { imageBlock, type AIContent } from "./core";
import { callAIJSON } from "./json";
import { ANALYZE_SYSTEM, COMPARE_SYSTEM, ENRICH_PATENT_SYSTEM, RERANK_SYSTEM, SCENE_SYSTEM } from "./prompts";
import { Comparison, ImageAnalysis, type PatentRecord } from "@/lib/types";
import { PatentSceneSpec, validateSceneReferences } from "@/lib/scene/schema";

export async function analyzeImage(imageDataUrl: string, focusText?: string) {
  const content: AIContent[] = [
    imageBlock(imageDataUrl),
    {
      type: "text",
      text: focusText
        ? `用户补充关注的结构特征：${focusText}\n请重点围绕这些特征生成检索要素。`
        : "请解析图片中的核心机械/结构特征。",
    },
  ];
  return callAIJSON({
    system: ANALYZE_SYSTEM,
    content,
    schema: ImageAnalysis,
    timeoutMs: config.timeouts.analyzeMs,
    maxTokens: 8000,
    effort: "medium",
  });
}

const RerankOut = z.object({
  items: z.array(
    z.object({ number: z.string(), similarity: z.number().min(0).max(100), reason: z.string() }),
  ),
});

export async function rerankWithAI(features: string[], patents: PatentRecord[]) {
  const list = patents
    .map((p, i) => `[${i + 1}] ${p.number} | ${p.title}\n${p.abstract.slice(0, 900)}`)
    .join("\n\n");
  return callAIJSON({
    system: RERANK_SYSTEM,
    content: [
      {
        type: "text",
        text: `用户产品结构特征：\n${features.map((f) => `- ${f}`).join("\n")}\n\n候选专利：\n${list}`,
      },
    ],
    schema: RerankOut,
    timeoutMs: config.timeouts.analyzeMs,
    maxTokens: 6000,
    effort: "low",
  });
}

export async function compareWithAI(args: {
  patent: PatentRecord;
  features: string[];
  imageDataUrl?: string;
}) {
  const { patent } = args;
  const ai = activeAI();
  const content: AIContent[] = [];
  // 若用户特意选用纯文本推理模型（如 deepseek-v4-pro）且已有结构特征，则不附带图片以免被强制降级回视觉模型
  const canUseImage = ai.model === ai.visionModel || args.features.length === 0;
  if (args.imageDataUrl && canUseImage) {
    try {
      content.push(imageBlock(args.imageDataUrl));
    } catch {
      /* 图片无效则只用文字 */
    }
  }
  content.push({
    type: "text",
    text: [
      `用户产品结构特征：\n${args.features.map((f) => `- ${f}`).join("\n")}`,
      `目标专利：${patent.displayNumber} ${patent.title}（${patent.assignee}）`,
      `CPC：${patent.cpc.join(", ")}`,
      `摘要：${patent.abstract}`,
      patent.claim1Elements?.length
        ? `Claim 1 要素：\n${patent.claim1Elements.map((c) => `${c.label} ${c.en}`).join("\n")}`
        : "",
    ].join("\n\n"),
  });
  return callAIJSON({
    system: COMPARE_SYSTEM,
    content,
    schema: Comparison,
    timeoutMs: config.timeouts.analyzeMs,
    maxTokens: 8000,
    effort: "medium",
  });
}

const PatentEnrichment = z.object({
  titleZh: z.string(),
  principleZh: z.string(),
  claim1Zh: z.array(z.string()).default([]),
});
export type PatentEnrichment = z.infer<typeof PatentEnrichment>;

export async function enrichPatentWithAI(patent: PatentRecord) {
  const claims = patent.claim1Elements ?? [];
  return callAIJSON({
    system: ENRICH_PATENT_SYSTEM,
    content: [
      {
        type: "text",
        text: [
          `专利号：${patent.displayNumber}`,
          `英文标题：${patent.title}`,
          `摘要：${patent.abstract || "无"}`,
          claims.length
            ? `Claim 1 要素（共 ${claims.length} 条，请按顺序返回等长 claim1Zh）：\n${claims.map((c, i) => `${i + 1}. ${c.label} ${c.en}`).join("\n")}`
            : "Claim 1 要素：无（请将 claim1Zh 返回 []）",
        ].join("\n\n"),
      },
    ],
    schema: PatentEnrichment,
    timeoutMs: config.timeouts.analyzeMs,
    maxTokens: 4000,
    effort: "low",
  });
}

export async function generateSceneWithAI(patent: PatentRecord) {
  return callAIJSON({
    system: SCENE_SYSTEM,
    content: [
      {
        type: "text",
        text: [
          `专利号：${patent.number}`,
          `标题：${patent.title}`,
          `CPC：${patent.cpc.join(", ")}`,
          `摘要：${patent.abstract}`,
          patent.claim1Elements?.length
            ? `独立权利要求 1 要素：\n${patent.claim1Elements.map((c) => `${c.label} ${c.en}`).join("\n")}`
            : "",
          "请生成该专利核心原理的 PatentSceneSpec JSON。meta.generatedBy 必须为 \"ai\"。",
        ].join("\n\n"),
      },
    ],
    schema: PatentSceneSpec,
    extraValidate: validateSceneReferences,
    timeoutMs: config.timeouts.sceneMs,
    maxTokens: 64000,
    effort: "high",
    repairRounds: 2,
  });
}
