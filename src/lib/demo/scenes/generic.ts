import type { PatentSceneSpecInput } from "@/lib/scene/schema";

/** 通用机构占位模板：齿轮-齿条传动 + 导轨滑块，用于无法归类时的降级展示 */
export const genericScene: PatentSceneSpecInput = {
  version: "1.0",
  meta: {
    patentNumber: "GENERIC",
    title: "Generic mechanism template (rack & pinion)",
    summaryZh: "通用占位模板：小齿轮转动带动齿条与滑块直线运动。",
    units: "mm",
    generatedBy: "template",
  },
  materials: {
    base: { color: "#d5dbe2", metalness: 0.1, roughness: 0.8, opacity: 1 },
    steel: { color: "#aeb8c2", metalness: 0.9, roughness: 0.3, opacity: 1, label: "45# 钢" },
    accent: { color: "#e8590c", metalness: 0.2, roughness: 0.5, opacity: 1, label: "POM" },
    cover: { color: "#39424d", metalness: 0.3, roughness: 0.5, opacity: 1, label: "ABS" },
  },
  parts: [
    { id: "plate", name: "Base plate", nameZh: "底板", role: "fixed", material: "base", geometry: { type: "box", size: [200, 6, 70], radius: 2 }, position: [0, -3, 0], explodeVector: [0, -20, 0] },
    { id: "rail", name: "Guide rail", nameZh: "导轨", role: "fixed", material: "steel", geometry: { type: "box", size: [190, 6, 10], radius: 1 }, position: [0, 3, -18], explodeVector: [0, 0, -20] },
    { id: "rack", name: "Rack", nameZh: "齿条", role: "moving", material: "steel", geometry: { type: "rack", length: 120, teeth: 20, height: 10, width: 12, toothDepth: 3 }, position: [-30, 11, 6], explodeVector: [0, 0, 20], label: { text: "齿条", offset: [-50, 8, 0] } },
    { id: "slider", name: "Slider", nameZh: "滑块", role: "housing", material: "cover", parent: "rack", geometry: { type: "box", size: [30, 16, 22], radius: 2 }, position: [40, -2, -20], explodeVector: [0, 20, 0], label: { text: "滑块", offset: [0, 12, 0] } },
    { id: "pinion", name: "Pinion", nameZh: "小齿轮", role: "moving", material: "accent", geometry: { type: "gear", teeth: 16, radius: 20, toothDepth: 3, thickness: 12, boreRadius: 4 }, position: [0, 33, 6], explodeVector: [0, 30, 20], label: { text: "小齿轮", offset: [0, 26, 0] } },
    { id: "axle", name: "Axle", nameZh: "轴", role: "fastener", material: "steel", parent: "pinion", geometry: { type: "cylinder", radiusTop: 4, radiusBottom: 4, height: 30, axis: "z" }, position: [0, 0, 0], explodeVector: [0, 0, 20] },
  ],
  animations: [
    { id: "pinion_rot", target: "pinion", type: "rotate", axis: [0, 0, 1], from: 0, to: -180, start: 0, end: 1, yoyo: true, easing: "easeInOut" },
    { id: "rack_move", target: "rack", type: "translate", axis: [1, 0, 0], from: 0, to: 59, start: 0, end: 1, yoyo: true, easing: "easeInOut" },
  ],
  arrows: [{ id: "m_rack", kind: "motion", origin: [70, 30, 6], direction: [1, 0, 0], length: 20, label: "直线输出", visibleDuring: [0, 0.5] }],
  timeline: { duration: 6, loop: true, steps: [{ t: 0, label: "小齿轮旋转 → 齿条与滑块直线往复" }] },
};
