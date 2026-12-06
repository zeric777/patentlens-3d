import { PatentSceneSpec, type PatentSceneSpecInput } from "@/lib/scene/schema";
import { parsePatentNumber } from "@/lib/patent-number";
import { headphoneScene } from "./headphone";
import { boaScene } from "./boa";
import { standScene } from "./stand";
import { genericScene } from "./generic";

/** 精细预置模型：专利号 → 场景 */
export const PRESET_SCENES: Record<string, PatentSceneSpecInput> = {
  "6724906": headphoneScene,
  "5934599": boaScene,
  "8550421": standScene,
};

export function getPresetScene(number: string): PatentSceneSpec | null {
  const p = parsePatentNumber(number);
  const input = p ? PRESET_SCENES[p.digits] : undefined;
  return input ? PatentSceneSpec.parse(input) : null;
}

/**
 * 无 AI 时的降级：按 CPC 大类借用同类预置模型作为「类别模板」，
 * 明确标注 generatedBy = "template"，避免被误认为该专利的专属模型。
 */
export function getTemplateScene(number: string, title: string, cpc: string[]): PatentSceneSpec {
  const c = cpc.join(" ");
  let base: PatentSceneSpecInput = genericScene;
  let category = "通用机构";
  if (/H04R/.test(c)) {
    base = headphoneScene;
    category = "耳机头梁调节类";
  } else if (/A43C/.test(c)) {
    base = boaScene;
    category = "旋钮收线系带类";
  } else if (/F16M|G06F1\/16|H05K5\/02|E05D/.test(c)) {
    base = standScene;
    category = "折叠支架/铰链类";
  }
  return PatentSceneSpec.parse({
    ...base,
    meta: {
      ...base.meta,
      patentNumber: number,
      title,
      summaryZh: `「${category}」通用原理示意，仅帮助理解同类机构，具体结构请以专利附图与权利要求为准。`,
      generatedBy: "template",
      notes: `类别模板（${category}）：当前未配置 AI 或 AI 生成失败，此模型借用同类机构示意，并非该专利的专属结构。`,
    },
  });
}
