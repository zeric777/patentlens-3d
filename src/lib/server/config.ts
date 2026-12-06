import "server-only";

/**
 * 运行模式：
 *  - AI_PROVIDER=anthropic|deepseek 选择 AI 厂商；留空时按已配置的 Key 自动选择（优先 Anthropic）
 *  - 所选厂商未配置 Key → AI 能力走 Demo（预置解析 / 关键词重排 / 预置对比 / 模板 3D）
 *  - 未配置 PATENTSVIEW_API_KEY 且未配置 SERPAPI_API_KEY → 专利数据走内置 Demo 库
 *  - DEMO_MODE=1 可强制全部 Demo
 */
const anthropicKey = process.env.ANTHROPIC_API_KEY || "";
const deepseekKey = process.env.DEEPSEEK_API_KEY || "";
const providerEnv = (process.env.AI_PROVIDER || "").trim().toLowerCase();

export const config = {
  forceDemo: process.env.DEMO_MODE === "1" || process.env.DEMO_MODE === "true",
  aiProvider: (providerEnv === "deepseek" || providerEnv === "anthropic"
    ? providerEnv
    : !anthropicKey && deepseekKey
      ? "deepseek"
      : "anthropic") as "anthropic" | "deepseek",
  anthropicKey,
  anthropicModel: process.env.ANTHROPIC_MODEL || "claude-opus-5-5",
  deepseekKey,
  deepseekModel: process.env.DEEPSEEK_MODEL || "deepseek-flash",
  /** 请求里带图片时使用的模型（需支持视觉输入） */
  deepseekVisionModel: process.env.DEEPSEEK_VISION_MODEL || "deepseek-flash",
  deepseekBaseUrl: process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com",
  patentsViewKey: process.env.PATENTSVIEW_API_KEY || "",
  serpApiKey: process.env.SERPAPI_API_KEY || "",
  timeouts: {
    analyzeMs: Number(process.env.AI_TIMEOUT_ANALYZE_MS || 60_000),
    sceneMs: Number(process.env.AI_TIMEOUT_SCENE_MS || 180_000),
    patentApiMs: Number(process.env.PATENT_API_TIMEOUT_MS || 15_000),
  },
  sceneCacheDir: process.env.SCENE_CACHE_DIR || ".cache/scenes",
};

export const aiEnabled = () =>
  !config.forceDemo && !!(config.aiProvider === "deepseek" ? config.deepseekKey : config.anthropicKey);
/** 当前 AI 厂商使用的（文本）模型名 */
export const aiModel = () => (config.aiProvider === "deepseek" ? config.deepseekModel : config.anthropicModel);
/** 所选厂商对应的 Key 名，用于降级提示 */
export const aiKeyName = () => (config.aiProvider === "deepseek" ? "DEEPSEEK_API_KEY" : "ANTHROPIC_API_KEY");
export const patentSource = (): "patentsview" | "serpapi" | "demo" => {
  if (config.forceDemo) return "demo";
  if (config.patentsViewKey) return "patentsview";
  if (config.serpApiKey) return "serpapi";
  return "demo";
};
