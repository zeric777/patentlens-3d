import { connection } from "next/server";
import { z } from "zod";
import { generateScene, getScene } from "@/lib/server/services";
import { readJson } from "@/lib/server/request";
import { errMsg, jsonError } from "@/lib/server/http";
import { withAI } from "@/lib/server/ai-settings";
import { aiEnabled } from "@/lib/server/config";

export const maxDuration = 300;

/** GET /api/scene?number=US6724906B2 —— 读取预置或已缓存的模型 */
export async function GET(req: Request) {
  await connection();
  const number = new URL(req.url).searchParams.get("number");
  if (!number) return jsonError("缺少 number 参数", 400);
  try {
    const { scene, source } = await getScene(number);
    return Response.json({ scene, source, aiEnabled: await withAI(req, async () => aiEnabled()) });
  } catch (e) {
    return jsonError("读取 3D 模型失败", 500, errMsg(e));
  }
}

/** POST /api/scene {number, force?} —— AI 生成（或降级为类别模板），force=true 时忽略缓存重新生成 */
export async function POST(req: Request) {
  const body = await readJson(req, z.object({ number: z.string().min(4), force: z.boolean().optional() }), 4096);
  if (body instanceof Response) return body;
  try {
    return Response.json(await withAI(req, () => generateScene(body.number, { force: body.force })));
  } catch (e) {
    return jsonError("生成 3D 模型失败", 500, errMsg(e));
  }
}
