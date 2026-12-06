import "server-only";
import { currentAIOverride, type AIProviderName, type PatentProviderName } from "./ai-settings";

/**
 * 运行模式：
 *  - AI_PROVIDER=anthropic|deepseek 选择 AI 厂商；留空时按已配置的 Key 自动选择（优先 Anthropic）
 *  - 所选厂商未配置 Key → AI 能力走 Demo（预置解析 / 关键词重排 / 预置对比 / 模板 3D）
 *  - 未配置 PATENTSVIEW_API_KEY 且未配置 SERPAPI_API_KEY → 专利数据走内置 Demo 库
 *  - 网页右上角「设置」中填写的 AI 厂商 / Key / 模型随请求发送，优先于环境变量（见 ai-settings.ts）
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
  serpApiBaseUrl: process.env.SERPAPI_BASE_URL || "https://serpapi.com",
  timeouts: {
    analyzeMs: Number(process.env.AI_TIMEOUT_ANALYZE_MS || 90_000),
    sceneMs: Number(process.env.AI_TIMEOUT_SCENE_MS || 180_000),
    patentApiMs: Number(process.env.PATENT_API_TIMEOUT_MS || 15_000),
  },
  sceneCacheDir: process.env.SCENE_CACHE_DIR || ".cache/scenes",
};

/** 已知仅支持纯文本、不支持图片输入的 DeepSeek 模型 */
const DEEPSEEK_TEXT_ONLY_RE = /^(deepseek-v4-pro|deepseek-reasoner|deepseek-r1)/i;

export interface ActiveAI {
  provider: AIProviderName;
  key: string;
  /** 文本任务模型 */
  model: string;
  /** 带图片的请求使用的模型 */
  visionModel: string;
  /** 配置来自浏览器设置还是服务端环境变量 */
  from: "browser" | "env";
}

/** 当前请求实际生效的 AI 配置：浏览器设置 > 环境变量 */
export function activeAI(): ActiveAI {
  const o = currentAIOverride();
  const provider = o.provider ?? config.aiProvider;
  const envKey = provider === "deepseek" ? config.deepseekKey : config.anthropicKey;
  const envModel = provider === "deepseek" ? config.deepseekModel : config.anthropicModel;
  const model = o.model || envModel;
  let visionModel = model;
  if (provider === "deepseek") {
    const fallbackVision = DEEPSEEK_TEXT_ONLY_RE.test(config.deepseekVisionModel)
      ? "deepseek-flash"
      : config.deepseekVisionModel;
    // 用户自定义了支持视觉的模型时尊重其选择；仅当主模型为纯文本模型（如 deepseek-v4-pro）时切回视觉模型
    visionModel = DEEPSEEK_TEXT_ONLY_RE.test(model) ? fallbackVision : model;
  }
  return {
    provider,
    key: o.key || envKey,
    model,
    visionModel,
    from: o.key ? "browser" : "env",
  };
}

export const aiEnabled = () => !config.forceDemo && !!activeAI().key;
/** 当前 AI 厂商使用的（文本）模型名 */
export const aiModel = () => activeAI().model;
/** 降级提示里告诉用户去哪里填 Key */
export const aiKeyName = () =>
  `${activeAI().provider === "deepseek" ? "DeepSeek" : "Claude"} API Key（可在右上角「设置」中填写）`;
export interface ActivePatents {
  source: PatentProviderName | "demo";
  key: string;
  /** 配置来自浏览器设置还是服务端环境变量 */
  from: "browser" | "env" | null;
}

/** 当前请求实际生效的专利数据源：浏览器设置（数据源 + Key）> 环境变量（PatentsView 优先） */
export function activePatents(): ActivePatents {
  if (config.forceDemo) return { source: "demo", key: "", from: null };
  const o = currentAIOverride();
  if (o.patentSource) {
    if (o.patentKey) return { source: o.patentSource, key: o.patentKey, from: "browser" };
    // 浏览器只选了数据源、没填 Key：使用该数据源在环境变量里的 Key
    const envKey = o.patentSource === "patentsview" ? config.patentsViewKey : config.serpApiKey;
    if (envKey) return { source: o.patentSource, key: envKey, from: "env" };
  }
  if (config.patentsViewKey) return { source: "patentsview", key: config.patentsViewKey, from: "env" };
  if (config.serpApiKey) return { source: "serpapi", key: config.serpApiKey, from: "env" };
  return { source: "demo", key: "", from: null };
}

export const patentSource = (): "patentsview" | "serpapi" | "demo" => activePatents().source;
