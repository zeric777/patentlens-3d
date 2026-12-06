import "server-only";
import { z } from "zod";
import { config } from "../config";
import { callClaudeJSON, imageBlock, type ContentBlock } from "./claude";
import { ANALYZE_SYSTEM, COMPARE_SYSTEM, RERANK_SYSTEM, SCENE_SYSTEM } from "./prompts";
import { Comparison, ImageAnalysis, type PatentRecord } from "@/lib/types";
import { PatentSceneSpec, validateSceneReferences } from "@/lib/scene/schema";

export async function analyzeImage(imageDataUrl: string, focusText?: string) {
  const content: ContentBlock[] = [
    imageBlock(imageDataUrl),
    {
      type: "text",
      text: focusText
        ? `用户补充关注的结构特征：${focusText}\n请重点围绕这些特征生成检索要素。`
        : "请解析图片中的核心机械/结构特征。",
    },
  ];
  return callClaudeJSON({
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
  return callClaudeJSON({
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
  const content: ContentBlock[] = [];
  if (args.imageDataUrl) {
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
  return callClaudeJSON({
    system: COMPARE_SYSTEM,
    content,
    schema: Comparison,
    timeoutMs: config.timeouts.analyzeMs,
    maxTokens: 8000,
    effort: "medium",
  });
}

export async function generateSceneWithAI(patent: PatentRecord) {
  return callClaudeJSON({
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
