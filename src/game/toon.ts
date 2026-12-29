import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const INK = 0x1d2350;

const steps = new THREE.DataTexture(new Uint8Array([0, 150, 255, 255]), 4, 1, THREE.RedFormat);
steps.minFilter = steps.magFilter = THREE.NearestFilter;
steps.needsUpdate = true;

/** One painted material for nearly everything. Colour lives in the vertices. */
export const paintMaterial = (options: THREE.MeshToonMaterialParameters = {}) =>
  new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: steps, ...options });

export function inkMaterial(width: number, color: number = INK): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", `vec3 transformed = position + normalize(normal) * ${width.toFixed(4)};`);
  };
  material.customProgramCacheKey = () => `ink-${width}`;
  return material;
}

type Place = { at?: [number, number, number]; turn?: [number, number, number]; size?: [number, number, number] | number };

/** Moves a shape into place and paints it one colour, ready to merge. */
export function part(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation, place: Place = {}): THREE.BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const size = typeof place.size === "number" ? [place.size, place.size, place.size] : (place.size ?? [1, 1, 1]);
  g.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(...(place.at ?? [0, 0, 0])),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(place.turn ?? [0, 0, 0]))),
      new THREE.Vector3(size[0], size[1], size[2]),
    ),
  );
  const c = new THREE.Color(color);
  const n = g.getAttribute("position").count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  g.deleteAttribute("uv");
  return g;
}

export function join(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts);
  if (!merged) throw new Error("Shapes could not be joined");
  parts.forEach((p) => p.dispose());
  return merged;
}

/** A painted mesh with its ink outline as a child. */
export function drawn(geometry: THREE.BufferGeometry, material: THREE.Material, ink = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (ink > 0) mesh.add(new THREE.Mesh(geometry, inkMaterial(ink)));
  return mesh;
}

/** A tube that thins towards the end: horns, twigs, wisps. */
export function horn(points: [number, number, number][], thick: number, thin: number, sides = 8, rings = 12): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(curve, rings, 1, sides, false);
  const pos = g.getAttribute("position");
  const v = new THREE.Vector3();
  for (let i = 0; i <= rings; i++) {
    const centre = curve.getPointAt(i / rings);
    const r = thick + (thin - thick) * (i / rings);
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j;
      v.fromBufferAttribute(pos, k).sub(centre).multiplyScalar(r).add(centre);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  return g;
}

/** One lock of fur: fat at the root, bent to a point. */
export const lock = () => horn([[0, -0.2, 0], [0, 0.5, 0.05], [0, 1, 0.28], [0, 1.35, 0.7]], 0.5, 0.02, 5, 3);

/** Covers an egg shape in locks of fur that hang downwards. */
export function fur(o: {
  radii: [number, number, number]; centre: [number, number, number]; count: number; size: number;
  skip?: (x: number, y: number, z: number) => boolean; random: () => number; colors: [number, number]; ink: number; droop?: number; shadow?: boolean;
}): THREE.Group {
  const spots: { p: THREE.Vector3; n: THREE.Vector3 }[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < o.count; i++) {
    const y = 1 - (2 * (i + 0.5)) / o.count;
    const r = Math.sqrt(1 - y * y);
    const a = i * golden;
    const [ux, uz] = [Math.cos(a) * r, Math.sin(a) * r];
    if (o.skip?.(ux, y, uz)) continue;
    spots.push({
      p: new THREE.Vector3(ux * o.radii[0], y * o.radii[1], uz * o.radii[2]).add(new THREE.Vector3(...o.centre)),
      n: new THREE.Vector3(ux / o.radii[0], y / o.radii[1], uz / o.radii[2]).normalize(),
    });
  }
  const shape = lock();
  shape.deleteAttribute("uv");
  const hair = new THREE.InstancedMesh(shape, new THREE.MeshToonMaterial({ gradientMap: steps }), spots.length);
  const edge = new THREE.InstancedMesh(shape, inkMaterial(o.ink / o.size), spots.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const [light, dark] = [new THREE.Color(o.colors[0]), new THREE.Color(o.colors[1])];
  spots.forEach(({ p, n }, i) => {
    const out = n.clone().addScaledVector(up, -(o.droop ?? 0.75)).normalize();
    // The bend of each lock points down as well.
    const down = up.clone().negate().addScaledVector(out, out.y).normalize();
    const side = new THREE.Vector3().crossVectors(out, down).normalize();
    m.makeBasis(side, out, down);
    q.setFromRotationMatrix(m);
    const s = o.size * (0.75 + o.random() * 0.5);
    m.compose(p, q, new THREE.Vector3(s, s * (0.9 + o.random() * 0.4), s));
    hair.setMatrixAt(i, m);
    edge.setMatrixAt(i, m);
    hair.setColorAt(i, light.clone().lerp(dark, o.random()));
  });
  hair.castShadow = o.shadow ?? false;
  hair.frustumCulled = edge.frustumCulled = false;
  const group = new THREE.Group();
  group.add(hair, edge);
  return group;
}

export function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    for (const m of Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []) {
      (m as THREE.MeshBasicMaterial).map?.dispose();
      m.dispose();
    }
  });
}
