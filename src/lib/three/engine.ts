import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CSS2DObject, CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { AnimationSpec, Easing, PatentSceneSpec, PartSpec } from "@/lib/scene/schema";
import { buildGeometry } from "./geometry";

const DEG = Math.PI / 180;

export type ViewName = "front" | "side" | "top" | "iso";

export interface EngineCallbacks {
  onSelect?: (partId: string | null) => void;
  onProgress?: (progress: number, playing: boolean) => void;
  onError?: (err: Error) => void;
}

interface PartNode {
  spec: PartSpec;
  group: THREE.Group; // 承载变换（matrixAutoUpdate = false）
  mesh: THREE.Mesh;
  edges: THREE.LineSegments;
  material: THREE.MeshStandardMaterial;
  baseOpacity: number;
  baseMatrix: THREE.Matrix4;
  label?: CSS2DObject;
  anims: AnimationSpec[];
}

interface ArrowNode {
  group: THREE.Group;
  label?: CSS2DObject;
  visibleDuring?: [number, number];
}

const ease = (e: Easing, t: number) => {
  switch (e) {
    case "linear":
      return t;
    case "easeIn":
      return t * t;
    case "easeOut":
      return 1 - (1 - t) * (1 - t);
    case "spring": {
      const c = (2 * Math.PI) / 3;
      return t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c) + 1;
    }
    default:
      return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }
};

/**
 * PatentSceneEngine —— 把 PatentSceneSpec 渲染为可交互的 Three.js 场景。
 * 生命周期：new → (setXxx …) → dispose()。dispose 会释放全部 GPU 资源与 DOM / 事件监听。
 */
export class PatentSceneEngine {
  private renderer: THREE.WebGLRenderer;
  private labelRenderer: CSS2DRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private root = new THREE.Group();
  private arrowsRoot = new THREE.Group();
  private parts = new Map<string, PartNode>();
  private meshToPart = new Map<THREE.Object3D, string>();
  private arrows: ArrowNode[] = [];
  private envTexture: THREE.Texture | null = null;
  private grid: THREE.GridHelper | null = null;
  private clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
  private resizeObserver: ResizeObserver;
  private raf = 0;
  private clock = new THREE.Clock();
  private disposed = false;
  private pointerDown: { x: number; y: number } | null = null;
  private camTween: { from: THREE.Vector3; to: THREE.Vector3; tFrom: THREE.Vector3; tTo: THREE.Vector3; t: number } | null = null;
  private lastProgressEmit = 0;
  private bounds = new THREE.Box3();
  private sphere = new THREE.Sphere();

  // 状态
  private progress = 0;
  private playing = true;
  private speed = 1;
  private explode = 0;
  private shellTransparent = false;
  private sectionEnabled = false;
  private sectionT = 0.5;
  private labelsVisible = true;
  private arrowsVisible = true;
  private selected: string | null = null;

  constructor(
    private container: HTMLElement,
    private spec: PatentSceneSpec,
    private cb: EngineCallbacks = {},
  ) {
    const { clientWidth: w, clientHeight: h } = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(Math.max(w, 1), Math.max(h, 1));
    this.renderer.localClippingEnabled = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.display = "block";
    container.appendChild(this.renderer.domElement);

    this.labelRenderer = new CSS2DRenderer();
    this.labelRenderer.setSize(Math.max(w, 1), Math.max(h, 1));
    Object.assign(this.labelRenderer.domElement.style, {
      position: "absolute",
      inset: "0",
      pointerEvents: "none",
    });
    container.appendChild(this.labelRenderer.domElement);

    this.scene.background = new THREE.Color(spec.environment.background);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.envTexture = pmrem.fromScene(room, 0.04).texture;
    this.scene.environment = this.envTexture;
    room.dispose?.();
    pmrem.dispose();

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb8c0cc, 0.6));
    const key = new THREE.DirectionalLight(0xffffff, 1.4);
    key.position.set(200, 300, 250);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xdde6ff, 0.5);
    fill.position.set(-250, 100, -150);
    this.scene.add(fill);

    this.camera = new THREE.PerspectiveCamera(spec.camera?.fov ?? 40, Math.max(w, 1) / Math.max(h, 1), 0.5, 20000);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;

    this.scene.add(this.root);
    this.scene.add(this.arrowsRoot);
    this.build();

    this.renderer.domElement.addEventListener("pointerdown", this.handlePointerDown);
    this.renderer.domElement.addEventListener("pointerup", this.handlePointerUp);
    this.renderer.domElement.addEventListener("webglcontextlost", this.handleContextLost);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);

    this.clock.start();
    this.loop();
  }

  /* ------------------------------ 构建 ------------------------------ */
  private build() {
    const { spec } = this;
    // 动画按目标分组
    const animsByPart = new Map<string, AnimationSpec[]>();
    for (const a of spec.animations) {
      const list = animsByPart.get(a.target) ?? [];
      list.push(a);
      animsByPart.set(a.target, list);
    }

    for (const p of spec.parts) {
      const mat = spec.materials[p.material];
      const material = new THREE.MeshStandardMaterial({
        color: new THREE.Color(mat.color),
        metalness: mat.metalness,
        roughness: mat.roughness,
        transparent: mat.opacity < 1,
        opacity: mat.opacity,
        depthWrite: mat.opacity >= 1,
        emissive: new THREE.Color(mat.emissive ?? "#000000"),
        clippingPlanes: [],
        clipShadows: true,
      });
      let geometry: THREE.BufferGeometry;
      try {
        geometry = buildGeometry(p.geometry);
      } catch (e) {
        this.cb.onError?.(new Error(`零件 ${p.id} 几何体构建失败: ${(e as Error).message}`));
        geometry = new THREE.BoxGeometry(5, 5, 5);
      }
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = p.id;
      const edgeGeo = new THREE.EdgesGeometry(geometry, 35);
      const edges = new THREE.LineSegments(
        edgeGeo,
        new THREE.LineBasicMaterial({ color: 0x1f2937, transparent: true, opacity: 0.18, clippingPlanes: [] }),
      );
      mesh.add(edges);

      const group = new THREE.Group();
      group.name = `part:${p.id}`;
      group.matrixAutoUpdate = false;
      const base = new THREE.Matrix4().compose(
        new THREE.Vector3(...p.position),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rotation[0] * DEG, p.rotation[1] * DEG, p.rotation[2] * DEG, "XYZ")),
        new THREE.Vector3(...(p.scale ?? [1, 1, 1])),
      );
      group.matrix.copy(base);
      group.add(mesh);

      let label: CSS2DObject | undefined;
      if (p.label) {
        const el = document.createElement("div");
        el.className = "pl-label";
        el.textContent = p.label.text;
        el.dataset.part = p.id;
        label = new CSS2DObject(el);
        label.position.set(...p.label.offset);
        group.add(label);
      }

      this.parts.set(p.id, {
        spec: p,
        group,
        mesh,
        edges,
        material,
        baseOpacity: mat.opacity,
        baseMatrix: base,
        label,
        anims: animsByPart.get(p.id) ?? [],
      });
      this.meshToPart.set(mesh, p.id);
    }
    // 层级
    for (const node of this.parts.values()) {
      const parent = node.spec.parent ? this.parts.get(node.spec.parent) : undefined;
      (parent ? parent.group : this.root).add(node.group);
    }

    // 箭头
    for (const a of spec.arrows) {
      const color = new THREE.Color(a.color ?? (a.kind === "force" ? "#dc2626" : "#2563eb"));
      const group = this.makeArrow(color, a.length);
      group.position.set(...a.origin);
      const dir = new THREE.Vector3(...a.direction).normalize();
      group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      let label: CSS2DObject | undefined;
      if (a.label) {
        const el = document.createElement("div");
        el.className = `pl-arrow-label ${a.kind}`;
        el.textContent = a.label;
        label = new CSS2DObject(el);
        label.position.set(0, a.length + 4, 0);
        group.add(label);
      }
      const host = a.attachTo ? this.parts.get(a.attachTo)?.group : undefined;
      (host ?? this.arrowsRoot).add(group);
      this.arrows.push({ group, label, visibleDuring: a.visibleDuring });
    }

    this.applyPose();
    this.computeBounds();

    // 地面网格
    if (spec.environment.grid) {
      const size = Math.ceil((this.sphere.radius * 4) / 10) * 10;
      this.grid = new THREE.GridHelper(size, Math.round(size / 10), 0xc3cad4, 0xdde2e8);
      this.grid.position.y = this.bounds.min.y - 2;
      this.scene.add(this.grid);
    }

    if (spec.camera) {
      this.camera.position.set(...spec.camera.position);
      this.controls.target.set(...spec.camera.target);
    } else {
      const v = this.viewFor("iso");
      this.camera.position.copy(v.position);
      this.controls.target.copy(v.target);
    }
    this.camera.near = Math.max(0.1, this.sphere.radius / 200);
    this.camera.far = this.sphere.radius * 60;
    this.camera.updateProjectionMatrix();
    this.controls.update();
    this.updateSectionPlane();
  }

  private makeArrow(color: THREE.Color, length: number) {
    const g = new THREE.Group();
    const headLen = Math.min(length * 0.3, 10);
    const r = Math.max(0.6, length * 0.025);
    const mat = new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.95 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r, r, length - headLen, 12), mat);
    shaft.position.y = (length - headLen) / 2;
    const head = new THREE.Mesh(new THREE.ConeGeometry(r * 2.6, headLen, 16), mat);
    head.position.y = length - headLen / 2;
    shaft.renderOrder = head.renderOrder = 10;
    g.add(shaft, head);
    return g;
  }

  private computeBounds() {
    this.root.updateMatrixWorld(true);
    this.bounds.makeEmpty();
    for (const n of this.parts.values()) {
      if (n.spec.role === "context") continue;
      this.bounds.expandByObject(n.mesh);
    }
    if (this.bounds.isEmpty()) this.bounds.setFromObject(this.root);
    this.bounds.getBoundingSphere(this.sphere);
  }

  /* ---------------------------- 姿态计算 ---------------------------- */
  private tmpM = new THREE.Matrix4();
  private tmpT = new THREE.Matrix4();
  private tmpTi = new THREE.Matrix4();
  private tmpV = new THREE.Vector3();
  private tmpBasePos = new THREE.Vector3();
  private tmpPivot = new THREE.Vector3();
  private tmpQ = new THREE.Quaternion();

  private animValue(a: AnimationSpec, p: number) {
    const span = Math.max(1e-6, a.end - a.start);
    let t = THREE.MathUtils.clamp((p - a.start) / span, 0, 1);
    if (a.yoyo) t = t < 0.5 ? t * 2 : 2 - t * 2;
    return a.from + (a.to - a.from) * ease(a.easing, t);
  }

  private applyPose() {
    const p = this.progress;
    for (const n of this.parts.values()) {
      const M = n.group.matrix.copy(n.baseMatrix);
      const basePos = this.tmpBasePos.setFromMatrixPosition(n.baseMatrix);
      for (const a of n.anims) {
        const v = this.animValue(a, p);
        const axis = this.tmpV.set(...a.axis);
        if (axis.lengthSq() < 1e-9) continue;
        axis.normalize();
        const pivot = a.pivot ? this.tmpPivot.set(...a.pivot) : basePos;
        switch (a.type) {
          case "translate":
            M.premultiply(this.tmpM.makeTranslation(axis.x * v, axis.y * v, axis.z * v));
            break;
          case "rotate": {
            this.tmpQ.setFromAxisAngle(axis, v * DEG);
            this.tmpM.makeRotationFromQuaternion(this.tmpQ);
            this.tmpT.makeTranslation(pivot.x, pivot.y, pivot.z);
            this.tmpTi.makeTranslation(-pivot.x, -pivot.y, -pivot.z);
            M.premultiply(this.tmpTi).premultiply(this.tmpM).premultiply(this.tmpT);
            break;
          }
          case "flex":
          case "scale": {
            if (a.type === "scale") this.tmpM.makeScale(v, v, v);
            else {
              // S = I + (s-1)·a·aᵀ
              const k = v - 1;
              const { x, y, z } = axis;
              this.tmpM.set(
                1 + k * x * x, k * x * y, k * x * z, 0,
                k * y * x, 1 + k * y * y, k * y * z, 0,
                k * z * x, k * z * y, 1 + k * z * z, 0,
                0, 0, 0, 1,
              );
            }
            this.tmpT.makeTranslation(pivot.x, pivot.y, pivot.z);
            this.tmpTi.makeTranslation(-pivot.x, -pivot.y, -pivot.z);
            M.premultiply(this.tmpTi).premultiply(this.tmpM).premultiply(this.tmpT);
            break;
          }
        }
      }
      if (this.explode > 0) {
        const [x, y, z] = n.spec.explodeVector;
        M.premultiply(this.tmpM.makeTranslation(x * this.explode, y * this.explode, z * this.explode));
      }
      n.group.matrixWorldNeedsUpdate = true;
    }
    for (const a of this.arrows) {
      const inRange = !a.visibleDuring || (p >= a.visibleDuring[0] - 1e-3 && p <= a.visibleDuring[1] + 1e-3);
      a.group.visible = this.arrowsVisible && inRange;
      if (a.label) a.label.visible = a.group.visible;
    }
  }

  /* ------------------------------ 循环 ------------------------------ */
  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.1);
    if (this.playing) {
      const dur = this.spec.timeline.duration;
      this.progress += (dt * this.speed) / dur;
      if (this.progress >= 1) {
        if (this.spec.timeline.loop) this.progress %= 1;
        else {
          this.progress = 1;
          this.playing = false;
        }
      }
      this.applyPose();
      const now = performance.now();
      if (now - this.lastProgressEmit > 60) {
        this.lastProgressEmit = now;
        this.cb.onProgress?.(this.progress, this.playing);
      }
    }
    if (this.camTween) {
      const tw = this.camTween;
      tw.t = Math.min(1, tw.t + dt / 0.6);
      const k = ease("easeInOut", tw.t);
      this.camera.position.lerpVectors(tw.from, tw.to, k);
      this.controls.target.lerpVectors(tw.tFrom, tw.tTo, k);
      if (tw.t >= 1) this.camTween = null;
    }
    this.controls.update();
    if (this.sectionEnabled) this.cullClippedLabels();
    this.renderer.render(this.scene, this.camera);
    this.labelRenderer.render(this.scene, this.camera);
  };

  /** 剖面开启时，隐藏锚点位于被剖掉一侧的零件标注 */
  private tmpW = new THREE.Vector3();
  private cullClippedLabels() {
    this.scene.updateMatrixWorld();
    for (const [pid, n] of this.parts) {
      if (!n.label) continue;
      const want = this.labelsVisible || pid === this.selected;
      n.label.visible = want && this.clipPlane.distanceToPoint(n.label.getWorldPosition(this.tmpW)) >= 0;
    }
  }

  private resize() {
    if (this.disposed) return;
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.labelRenderer.setSize(w, h);
  }

  /* ------------------------------ 交互 ------------------------------ */
  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDown = { x: e.clientX, y: e.clientY };
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (!this.pointerDown) return;
    const moved = Math.hypot(e.clientX - this.pointerDown.x, e.clientY - this.pointerDown.y);
    this.pointerDown = null;
    if (moved > 4) return; // 拖拽旋转，不算点击
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const meshes = Array.from(this.parts.values())
      .filter((n) => n.group.visible)
      .map((n) => n.mesh);
    const hits = ray.intersectObjects(meshes, false).filter((h) => {
      if (!this.sectionEnabled) return true;
      return this.clipPlane.distanceToPoint(h.point) >= 0;
    });
    // 透明外壳时优先选中内部零件
    const pick =
      (this.shellTransparent && hits.find((h) => this.parts.get(this.meshToPart.get(h.object)!)?.spec.role !== "housing")) ||
      hits[0];
    const id = pick ? (this.meshToPart.get(pick.object) ?? null) : null;
    this.select(id);
    this.cb.onSelect?.(id);
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.cb.onError?.(new Error("WebGL 上下文丢失，请刷新页面"));
  };

  /* ---------------------------- 公共 API ---------------------------- */
  play() {
    if (this.progress >= 1 && !this.spec.timeline.loop) this.progress = 0;
    this.playing = true;
    this.clock.getDelta();
    this.cb.onProgress?.(this.progress, true);
  }
  pause() {
    this.playing = false;
    this.cb.onProgress?.(this.progress, false);
  }
  reset() {
    this.progress = 0;
    this.applyPose();
    this.cb.onProgress?.(0, this.playing);
  }
  setSpeed(s: number) {
    this.speed = s;
  }
  seek(p: number) {
    this.progress = THREE.MathUtils.clamp(p, 0, 1);
    this.applyPose();
    this.cb.onProgress?.(this.progress, this.playing);
  }
  setExplode(f: number) {
    this.explode = THREE.MathUtils.clamp(f, 0, 1);
    this.applyPose();
    if (this.sectionEnabled) {
      this.computeBounds();
      this.updateSectionPlane();
    }
  }
  setShellTransparent(on: boolean) {
    this.shellTransparent = on;
    for (const n of this.parts.values()) {
      if (n.spec.role !== "housing") continue;
      const op = on ? Math.min(0.22, n.baseOpacity) : n.baseOpacity;
      n.material.opacity = op;
      n.material.transparent = op < 1;
      n.material.depthWrite = op >= 1;
      (n.edges.material as THREE.LineBasicMaterial).opacity = on ? 0.35 : 0.18;
      n.material.needsUpdate = true;
    }
  }
  setSection(on: boolean, t = this.sectionT) {
    this.sectionEnabled = on;
    this.sectionT = t;
    this.updateSectionPlane();
    if (!on) this.setLabelsVisible(this.labelsVisible);
    for (const n of this.parts.values()) {
      const planes = on ? [this.clipPlane] : [];
      n.material.clippingPlanes = planes;
      n.material.side = on ? THREE.DoubleSide : THREE.FrontSide;
      (n.edges.material as THREE.LineBasicMaterial).clippingPlanes = planes;
      n.material.needsUpdate = true;
    }
  }
  private updateSectionPlane() {
    const n = new THREE.Vector3(...this.spec.section.normal).normalize();
    // 把包围盒 8 个角点投影到法向上，t∈[0,1] 映射到投影区间
    let lo = Infinity;
    let hi = -Infinity;
    const { min, max } = this.bounds;
    for (const x of [min.x, max.x])
      for (const y of [min.y, max.y])
        for (const z of [min.z, max.z]) {
          const d = n.x * x + n.y * y + n.z * z;
          lo = Math.min(lo, d);
          hi = Math.max(hi, d);
        }
    if (!Number.isFinite(lo)) {
      lo = -this.sphere.radius;
      hi = this.sphere.radius;
    }
    const s = lo + (hi - lo) * this.sectionT + this.spec.section.offset;
    // Three.js 丢弃 n·x + constant < 0 的片元：保留沿法向位于 s 之后的部分
    this.clipPlane.normal.copy(n);
    this.clipPlane.constant = -s;
  }
  setLabelsVisible(on: boolean) {
    this.labelsVisible = on;
    for (const n of this.parts.values()) if (n.label) n.label.visible = on;
  }
  setArrowsVisible(on: boolean) {
    this.arrowsVisible = on;
    this.applyPose();
  }
  select(id: string | null) {
    this.selected = id;
    for (const [pid, n] of this.parts) {
      const mat = this.spec.materials[n.spec.material];
      const on = pid === id;
      n.material.emissive.set(on ? "#f59e0b" : (mat.emissive ?? "#000000"));
      n.material.emissiveIntensity = on ? 0.55 : 1;
      if (n.label) n.label.element.classList.toggle("active", on);
      if (n.label && on) n.label.visible = true;
      else if (n.label) n.label.visible = this.labelsVisible;
    }
  }
  private viewFor(name: ViewName) {
    const preset = this.spec.views?.[name];
    if (preset) return { position: new THREE.Vector3(...preset.position), target: new THREE.Vector3(...preset.target) };
    const dirs: Record<ViewName, THREE.Vector3> = {
      front: new THREE.Vector3(0, 0.05, 1),
      side: new THREE.Vector3(1, 0.05, 0),
      top: new THREE.Vector3(0, 1, 0.001),
      iso: new THREE.Vector3(1, 0.75, 1.1),
    };
    const fov = this.camera.fov * DEG;
    const dist = (this.sphere.radius / Math.sin(fov / 2)) * 1.05;
    const target = this.sphere.center.clone();
    return { position: target.clone().add(dirs[name].normalize().multiplyScalar(dist)), target };
  }
  setView(name: ViewName) {
    const v = this.viewFor(name);
    this.camTween = {
      from: this.camera.position.clone(),
      to: v.position,
      tFrom: this.controls.target.clone(),
      tTo: v.target,
      t: 0,
    };
  }
  getState() {
    return { progress: this.progress, playing: this.playing, selected: this.selected };
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.resizeObserver.disconnect();
    const el = this.renderer.domElement;
    el.removeEventListener("pointerdown", this.handlePointerDown);
    el.removeEventListener("pointerup", this.handlePointerUp);
    el.removeEventListener("webglcontextlost", this.handleContextLost);
    this.controls.dispose();
    const mats = new Set<THREE.Material>();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => mats.add(x));
      else if (mat) mats.add(mat);
      if (o instanceof CSS2DObject) o.element.remove();
    });
    mats.forEach((m) => m.dispose());
    this.envTexture?.dispose();
    this.grid?.dispose();
    this.scene.clear();
    this.renderer.renderLists.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    el.remove();
    this.labelRenderer.domElement.remove();
    this.parts.clear();
    this.meshToPart.clear();
    this.arrows = [];
  }
}
