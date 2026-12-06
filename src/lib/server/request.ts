import "server-only";
import { z } from "zod";
import { jsonError } from "./http";

/** 解析并校验 JSON 请求体；失败时返回 400 Response */
export async function readJson<T>(req: Request, schema: z.ZodType<T>, maxBytes = 12 * 1024 * 1024): Promise<T | Response> {
  const len = Number(req.headers.get("content-length") || 0);
  if (len > maxBytes) return jsonError("请求体过大", 413, `上限 ${Math.round(maxBytes / 1024 / 1024)}MB`);
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("请求体不是合法 JSON", 400);
  }
  const r = schema.safeParse(body);
  if (!r.success) {
    return jsonError("请求参数不合法", 400, r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  }
  return r.data;
}
