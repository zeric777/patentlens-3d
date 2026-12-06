/**
 * PatentSceneSpec — 通用 3D 装配描述格式 (v1.0)
 *
 * 一份 PatentSceneSpec 完整描述一个「专利原理演示模型」：
 *   - materials : 命名材质表
 *   - parts     : 零件树（参数化几何体 + 层级父子关系 + 爆炸向量 + 标注）
 *   - animations: 绑定到零件的运动通道（平移 / 绕枢轴旋转 / 弹性外扩 / 缩放）
 *   - arrows    : 运动 / 受力箭头（可限定在时间轴某段显示）
 *   - timeline  : 总时长、循环、步骤说明
 *   - views     : 视角预设（可省略，引擎根据包围球自动计算）
 *   - section   : 剖切平面的默认法向与位置
 *
 * 单位约定：长度单位为毫米 (mm)，角度单位为度 (deg)，Y 轴朝上，右手坐标系。
 * 位置/旋转均相对于父零件（无父零件时相对世界原点）。
 *
 * 该 Schema 同时用于：
 *   1) 内置 Demo 的预置模型（编译期类型检查）
 *   2) LLM 生成结果的运行期校验（Zod safeParse）
 */
import { z } from "zod";

export const Vec3 = z.tuple([z.number(), z.number(), z.number()]);
export type Vec3 = z.infer<typeof Vec3>;
export const Vec2 = z.tuple([z.number(), z.number()]);
export type Vec2 = z.infer<typeof Vec2>;

const hexColor = z
  .string()
  .regex(/^#([0-9a-fA-F]{6})$/, "颜色需为 #RRGGBB");

/* ------------------------------------------------------------------ */
/* 材质                                                                 */
/* ------------------------------------------------------------------ */
export const MaterialSpec = z.object({
  color: hexColor,
  metalness: z.number().min(0).max(1).default(0.1),
  roughness: z.number().min(0).max(1).default(0.6),
  opacity: z.number().min(0).max(1).default(1),
  emissive: hexColor.optional(),
  /** 用于 BOM 展示的材料说明，如 "PA66 + 30% GF" */
  label: z.string().optional(),
});
export type MaterialSpec = z.infer<typeof MaterialSpec>;

/* ------------------------------------------------------------------ */
/* 参数化几何体                                                          */
/* ------------------------------------------------------------------ */
export const BoxGeometry = z.object({
  type: z.literal("box"),
  size: Vec3,
  /** 圆角半径（>0 时使用圆角盒） */
  radius: z.number().min(0).optional(),
});

export const CylinderGeometry = z.object({
  type: z.literal("cylinder"),
  radiusTop: z.number().positive(),
  radiusBottom: z.number().positive(),
  height: z.number().positive(),
  radialSegments: z.number().int().min(3).max(128).optional(),
  /** 默认沿 Y 轴；可选 x / z */
  axis: z.enum(["x", "y", "z"]).optional(),
});

export const SphereGeometry = z.object({
  type: z.literal("sphere"),
  radius: z.number().positive(),
  /** 半球等：0-180 */
  thetaLength: z.number().min(1).max(180).optional(),
});

export const TorusGeometry = z.object({
  type: z.literal("torus"),
  radius: z.number().positive(),
  tube: z.number().positive(),
  /** 圆弧角度，默认 360 */
  arc: z.number().min(1).max(360).optional(),
});

/** 沿 Catmull-Rom 样条扫掠的圆管（线缆、鞋带、弹簧丝） */
export const TubeGeometry = z.object({
  type: z.literal("tube"),
  points: z.array(Vec3).min(2),
  radius: z.number().positive(),
  closed: z.boolean().optional(),
  tubularSegments: z.number().int().min(8).max(512).optional(),
});

/** 平面内的圆弧弯管 / 弯带（头梁、弹性弓形件），XY 平面，圆心在原点 */
export const CurvedTubeGeometry = z
  .object({
    type: z.literal("curvedTube"),
    bendRadius: z.number().positive(),
    /** 圆截面半径；若给出 width/thickness 则为矩形截面 */
    tubeRadius: z.number().positive().optional(),
    width: z.number().positive().optional(),
    thickness: z.number().positive().optional(),
    /** 起始角与终止角（度，0 = +X 方向，逆时针） */
    startAngle: z.number(),
    endAngle: z.number(),
  })
  .refine((g) => g.startAngle !== g.endAngle, "curvedTube 的 startAngle 与 endAngle 不能相等")
  .refine((g) => !g.thickness || g.bendRadius > g.thickness / 2, "curvedTube 的 bendRadius 必须大于 thickness / 2");

/** C 形卡扣：带开口的环形截面挤出（XY 平面，沿 Z 挤出） */
export const CClipGeometry = z
  .object({
    type: z.literal("cClip"),
    outerRadius: z.number().positive(),
    innerRadius: z.number().positive(),
    width: z.number().positive(),
    /** 开口角度（度），开口朝 -Y */
    gapAngle: z.number().min(0).max(300),
  })
  .refine((g) => g.outerRadius > g.innerRadius, "cClip 的 outerRadius 必须大于 innerRadius");

/** 外齿轮 / 棘轮（XY 平面，沿 Z 挤出） */
export const GearGeometry = z
  .object({
    type: z.literal("gear"),
    teeth: z.number().int().min(4).max(200),
    radius: z.number().positive(),
    toothDepth: z.number().positive(),
    thickness: z.number().positive(),
    /** 棘轮锯齿形 */
    ratchet: z.boolean().optional(),
    boreRadius: z.number().min(0).optional(),
  })
  .refine((g) => g.radius > g.toothDepth, "gear 的 radius 必须大于 toothDepth")
  .refine((g) => !g.boreRadius || g.boreRadius < g.radius - g.toothDepth, "gear 的 boreRadius 必须小于齿根圆半径");

/** 齿条 / 卡位槽（沿 X 方向排列） */
export const RackGeometry = z
  .object({
    type: z.literal("rack"),
    length: z.number().positive(),
    teeth: z.number().int().min(1).max(200),
    height: z.number().positive(),
    width: z.number().positive(),
    toothDepth: z.number().positive(),
  })
  .refine((g) => g.height > g.toothDepth, "rack 的 height 必须大于 toothDepth");

/** 通用多边形挤出（XY 平面轮廓，沿 Z 挤出） */
export const ExtrudeGeometry = z.object({
  type: z.literal("extrude"),
  shape: z.array(Vec2).min(3),
  /** 内孔轮廓（可选） */
  holes: z.array(z.array(Vec2).min(3)).max(8).optional(),
  depth: z.number().positive(),
  bevel: z.number().min(0).optional(),
});

export const GeometrySpec = z.discriminatedUnion("type", [
  BoxGeometry,
  CylinderGeometry,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  CurvedTubeGeometry,
  CClipGeometry,
  GearGeometry,
  RackGeometry,
  ExtrudeGeometry,
]);
export type GeometrySpec = z.infer<typeof GeometrySpec>;

/* ------------------------------------------------------------------ */
/* 零件                                                                 */
/* ------------------------------------------------------------------ */
export const PartRole = z.enum([
  "housing", // 外壳（透明外壳开关作用于此）
  "fixed", // 固定结构件
  "moving", // 运动件
  "elastic", // 弹性件
  "cable", // 线缆 / 绳索
  "fastener", // 紧固件
  "context", // 环境参考件（如鞋面、人头轮廓）
]);
export type PartRole = z.infer<typeof PartRole>;

export const PartSpec = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]+$/),
  name: z.string(),
  nameZh: z.string().optional(),
  /** 对应专利说明书附图标记，如 "64" */
  refNumeral: z.string().optional(),
  description: z.string().optional(),
  role: PartRole.default("fixed"),
  material: z.string(),
  parent: z.string().optional(),
  geometry: GeometrySpec,
  position: Vec3.default([0, 0, 0]),
  /** 欧拉角 XYZ（度） */
  rotation: Vec3.default([0, 0, 0]),
  scale: Vec3.optional(),
  /** 爆炸图方向与距离（父空间，mm），explode=1 时的偏移量 */
  explodeVector: Vec3.default([0, 0, 0]),
  /** 3D 悬浮标注；offset 为相对零件原点的偏移 */
  label: z
    .object({ text: z.string(), offset: Vec3.default([0, 0, 0]) })
    .optional(),
});
export type PartSpec = z.infer<typeof PartSpec>;
export type PartSpecInput = z.input<typeof PartSpec>;

/* ------------------------------------------------------------------ */
/* 动画                                                                 */
/* ------------------------------------------------------------------ */
export const Easing = z.enum(["linear", "easeIn", "easeOut", "easeInOut", "spring"]);
export type Easing = z.infer<typeof Easing>;

export const AnimationSpec = z.object({
  id: z.string(),
  target: z.string(),
  /**
   * translate: 沿 axis 平移 from→to (mm)
   * rotate   : 绕经过 pivot、方向为 axis 的轴旋转 from→to (deg)
   * flex     : 以 pivot 为中心沿 axis 方向缩放 from→to（弹性外扩/压缩，1 = 原尺寸）
   * scale    : 等比缩放 from→to
   */
  type: z.enum(["translate", "rotate", "flex", "scale"]),
  axis: Vec3.default([0, 1, 0]),
  pivot: Vec3.optional(),
  from: z.number(),
  to: z.number(),
  /** 归一化时间区间 0..1 */
  start: z.number().min(0).max(1),
  end: z.number().min(0).max(1),
  easing: Easing.default("easeInOut"),
  /** 区间后半程回到 from（往返） */
  yoyo: z.boolean().default(false),
});
export type AnimationSpec = z.infer<typeof AnimationSpec>;

export const ArrowSpec = z.object({
  id: z.string(),
  kind: z.enum(["motion", "force"]),
  origin: Vec3,
  direction: Vec3,
  length: z.number().positive(),
  label: z.string().optional(),
  /** 若指定，则箭头挂在该零件下随其运动 */
  attachTo: z.string().optional(),
  /** 仅在时间轴该区间内显示 */
  visibleDuring: Vec2.optional(),
  color: hexColor.optional(),
});
export type ArrowSpec = z.infer<typeof ArrowSpec>;

export const ViewSpec = z.object({ position: Vec3, target: Vec3 });

export const PatentSceneSpec = z.object({
  version: z.literal("1.0"),
  meta: z.object({
    patentNumber: z.string(),
    title: z.string(),
    summaryZh: z.string().optional(),
    units: z.literal("mm").default("mm"),
    generatedBy: z.enum(["preset", "ai", "template"]),
    notes: z.string().optional(),
  }),
  environment: z
    .object({
      background: hexColor.default("#eef1f4"),
      grid: z.boolean().default(true),
    })
    .default({ background: "#eef1f4", grid: true }),
  camera: z
    .object({ position: Vec3, target: Vec3, fov: z.number().min(10).max(90).default(40) })
    .optional(),
  views: z
    .object({
      front: ViewSpec.optional(),
      side: ViewSpec.optional(),
      top: ViewSpec.optional(),
      iso: ViewSpec.optional(),
    })
    .optional(),
  materials: z.record(z.string(), MaterialSpec),
  parts: z.array(PartSpec).min(1).max(200),
  animations: z.array(AnimationSpec).default([]),
  arrows: z.array(ArrowSpec).default([]),
  timeline: z
    .object({
      duration: z.number().positive().default(6),
      loop: z.boolean().default(true),
      steps: z
        .array(z.object({ t: z.number().min(0).max(1), label: z.string() }))
        .default([]),
    })
    .default({ duration: 6, loop: true, steps: [] }),
  section: z
    .object({ normal: Vec3.default([0, 0, -1]), offset: z.number().default(0) })
    .default({ normal: [0, 0, -1], offset: 0 }),
});

/** 解析后的完整类型（默认值已填充） */
export type PatentSceneSpec = z.infer<typeof PatentSceneSpec>;
/** 书写用的输入类型（可省略带默认值的字段） */
export type PatentSceneSpecInput = z.input<typeof PatentSceneSpec>;

/**
 * 语义校验：Zod 结构校验之外的引用完整性检查。
 * 返回错误列表（空 = 通过）。
 */
export function validateSceneReferences(spec: PatentSceneSpec): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const p of spec.parts) {
    if (ids.has(p.id)) errors.push(`零件 id 重复: ${p.id}`);
    ids.add(p.id);
  }
  for (const p of spec.parts) {
    if (!spec.materials[p.material]) errors.push(`零件 ${p.id} 引用了不存在的材质 ${p.material}`);
    if (p.parent && !ids.has(p.parent)) errors.push(`零件 ${p.id} 的父零件 ${p.parent} 不存在`);
    if (p.parent === p.id) errors.push(`零件 ${p.id} 不能以自身为父`);
  }
  // 环检测
  const parentOf = new Map(spec.parts.map((p) => [p.id, p.parent]));
  for (const p of spec.parts) {
    const seen = new Set<string>();
    let cur: string | undefined = p.id;
    while (cur) {
      if (seen.has(cur)) {
        errors.push(`父子关系存在环: ${p.id}`);
        break;
      }
      seen.add(cur);
      cur = parentOf.get(cur);
    }
  }
  for (const a of spec.animations) {
    if (!ids.has(a.target)) errors.push(`动画 ${a.id} 目标零件 ${a.target} 不存在`);
    if (a.end < a.start) errors.push(`动画 ${a.id} 的 end < start`);
  }
  for (const ar of spec.arrows) {
    if (ar.attachTo && !ids.has(ar.attachTo)) errors.push(`箭头 ${ar.id} 挂载零件 ${ar.attachTo} 不存在`);
  }
  return errors;
}

export type SceneParseResult =
  | { ok: true; spec: PatentSceneSpec }
  | { ok: false; errors: string[] };

export function parseSceneSpec(input: unknown): SceneParseResult {
  const r = PatentSceneSpec.safeParse(input);
  if (!r.success) {
    return {
      ok: false,
      errors: r.error.issues
        .slice(0, 30)
        .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`),
    };
  }
  const refErrors = validateSceneReferences(r.data);
  if (refErrors.length) return { ok: false, errors: refErrors };
  return { ok: true, spec: r.data };
}
