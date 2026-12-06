/**
 * 校验所有预置 3D 装配数据：Zod 结构 + 引用完整性。
 * 用法：npm run validate:scenes
 */
import { parseSceneSpec } from "../src/lib/scene/schema";
import { PRESET_SCENES } from "../src/lib/demo/scenes";
import { genericScene } from "../src/lib/demo/scenes/generic";

let failed = 0;
for (const [key, input] of Object.entries({ ...PRESET_SCENES, generic: genericScene })) {
  const r = parseSceneSpec(input);
  if (r.ok) {
    console.log(`✓ ${key}  parts=${r.spec.parts.length} anims=${r.spec.animations.length} arrows=${r.spec.arrows.length}`);
  } else {
    failed++;
    console.error(`✗ ${key}\n  ${r.errors.join("\n  ")}`);
  }
}
process.exit(failed ? 1 : 0);
