import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { GeometrySpec } from "@/lib/scene/schema";

const DEG = Math.PI / 180;

function centeredExtrude(shape: THREE.Shape, depth: number, bevel = 0, curveSegments = 24) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    curveSegments,
  });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** 圆环扇形（annulus sector），角度单位为弧度 */
function annulusSector(rOuter: number, rInner: number, a0: number, a1: number) {
  const s = new THREE.Shape();
  s.absarc(0, 0, rOuter, a0, a1, false);
  s.absarc(0, 0, rInner, a1, a0, true);
  s.closePath();
  return s;
}

function gearShape(teeth: number, radius: number, depth: number, ratchet: boolean) {
  const s = new THREE.Shape();
  const rRoot = radius - depth;
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const pts: [number, number][] = ratchet
      ? [
          [rRoot, a],
          [radius, a + step * 0.85],
          [rRoot, a + step * 0.9],
        ]
      : [
          [rRoot, a],
          [radius, a + step * 0.2],
          [radius, a + step * 0.45],
          [rRoot, a + step * 0.65],
        ];
    pts.forEach(([r, ang], j) => {
      const x = Math.cos(ang) * r;
      const y = Math.sin(ang) * r;
      if (i === 0 && j === 0) s.moveTo(x, y);
      else s.lineTo(x, y);
    });
  }
  s.closePath();
  return s;
}

export function buildGeometry(g: GeometrySpec): THREE.BufferGeometry {
  switch (g.type) {
    case "box": {
      const [x, y, z] = g.size;
      if (g.radius && g.radius > 0) {
        const r = Math.min(g.radius, x / 2, y / 2, z / 2);
        return new RoundedBoxGeometry(x, y, z, 3, r);
      }
      return new THREE.BoxGeometry(x, y, z);
    }
    case "cylinder": {
      const geo = new THREE.CylinderGeometry(g.radiusTop, g.radiusBottom, g.height, g.radialSegments ?? 40);
      if (g.axis === "x") geo.rotateZ(-Math.PI / 2);
      if (g.axis === "z") geo.rotateX(Math.PI / 2);
      return geo;
    }
    case "sphere":
      return new THREE.SphereGeometry(g.radius, 40, 24, 0, Math.PI * 2, 0, (g.thetaLength ?? 180) * DEG);
    case "torus":
      return new THREE.TorusGeometry(g.radius, g.tube, 20, 72, (g.arc ?? 360) * DEG);
    case "tube": {
      const curve = new THREE.CatmullRomCurve3(
        g.points.map((p) => new THREE.Vector3(...p)),
        g.closed ?? false,
        "centripetal",
      );
      return new THREE.TubeGeometry(curve, g.tubularSegments ?? Math.max(32, g.points.length * 16), g.radius, 12, g.closed ?? false);
    }
    case "curvedTube": {
      const a0 = Math.min(g.startAngle, g.endAngle) * DEG;
      const a1 = Math.max(g.startAngle, g.endAngle) * DEG;
      const arc = Math.max(1e-3, a1 - a0);
      if (g.width && g.thickness) {
        const inner = Math.max(0.2, g.bendRadius - g.thickness / 2);
        const outer = Math.max(inner + 0.2, g.bendRadius + g.thickness / 2);
        return centeredExtrude(annulusSector(outer, inner, a0, a0 + arc), g.width, 0, 64);
      }
      const geo = new THREE.TorusGeometry(g.bendRadius, g.tubeRadius ?? 2, 16, 72, arc);
      geo.rotateZ(a0);
      return geo;
    }
    case "cClip": {
      const inner = Math.min(g.innerRadius, g.outerRadius - 0.2);
      const outer = Math.max(g.outerRadius, inner + 0.2);
      const half = (g.gapAngle * DEG) / 2;
      const a0 = -Math.PI / 2 + half;
      const a1 = (3 * Math.PI) / 2 - half;
      return centeredExtrude(annulusSector(outer, inner, a0, a1), g.width, 0, 48);
    }
    case "gear": {
      const depth = Math.min(g.toothDepth, g.radius * 0.8);
      const shape = gearShape(g.teeth, g.radius, depth, !!g.ratchet);
      const maxBore = Math.max(0, g.radius - depth - 0.2);
      if (g.boreRadius && g.boreRadius > 0 && maxBore > 0) {
        const hole = new THREE.Path();
        hole.absarc(0, 0, Math.min(g.boreRadius, maxBore), 0, Math.PI * 2, true);
        shape.holes.push(hole);
      }
      return centeredExtrude(shape, g.thickness, 0, 8);
    }
    case "rack": {
      const { length: L, teeth: n, height: h, width: w } = g;
      const d = Math.min(g.toothDepth, h * 0.85);
      const s = new THREE.Shape();
      const baseTop = h - d;
      const pitch = L / n;
      s.moveTo(-L / 2, 0);
      s.lineTo(L / 2, 0);
      s.lineTo(L / 2, baseTop);
      for (let i = n - 1; i >= 0; i--) {
        const x0 = -L / 2 + i * pitch;
        s.lineTo(x0 + pitch * 0.85, baseTop);
        s.lineTo(x0 + pitch * 0.65, h);
        s.lineTo(x0 + pitch * 0.35, h);
        s.lineTo(x0 + pitch * 0.15, baseTop);
      }
      s.lineTo(-L / 2, baseTop);
      s.closePath();
      const geo = centeredExtrude(s, w, 0, 4);
      geo.translate(0, -h / 2, 0);
      return geo;
    }
    case "extrude": {
      const s = new THREE.Shape(g.shape.map(([x, y]) => new THREE.Vector2(x, y)));
      for (const h of g.holes ?? []) s.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
      return centeredExtrude(s, g.depth, g.bevel ?? 0);
    }
  }
}
