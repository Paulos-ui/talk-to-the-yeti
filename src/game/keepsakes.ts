import * as THREE from "three";
import type { KeepsakeId } from "@/lib/yeti/keepsakes";
import { chunk, iceMaterial } from "./ice";
import { drawn, horn, join, paintMaterial, part } from "./toon";
import type { Spot } from "./valley";

type Shapes = THREE.BufferGeometry[];
const cyl = (top: number, bottom: number, h: number, sides = 18) => new THREE.CylinderGeometry(top, bottom, h, sides);
const ball = (r: number) => new THREE.SphereGeometry(r, 16, 12);
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
const cone = (r: number, h: number, sides = 12) => new THREE.ConeGeometry(r, h, sides);

const SHAPES: Record<KeepsakeId, () => Shapes> = {
  brother: () => [
    part(box(1.6, 1.1, 0.1), 0xfff3d6),
    part(cyl(0.9, 0.9, 0.05, 3), 0xefd39c, { at: [0, 0.3, 0.06], turn: [Math.PI / 2, 0, 0], size: [1, 1, 0.55] }),
    part(ball(0.18), 0xe0392f, { at: [0, -0.05, 0.1], size: [1, 1, 0.5] }),
  ],
  soup: () => [
    part(cyl(0.8, 0.62, 0.72), 0xd8432f),
    part(cyl(0.88, 0.88, 0.12), 0xf0644c, { at: [0, 0.38, 0] }),
    part(cyl(0.74, 0.74, 0.06), 0xffb545, { at: [0, 0.43, 0] }),
    ...([[-0.3, 0.1], [0.25, -0.2], [0.15, 0.3]] as const).map(([x, z]) => part(ball(0.13), 0xf27b28, { at: [x, 0.47, z] })),
    ...[-1, 1].map((s) => part(new THREE.TorusGeometry(0.2, 0.07, 8, 14), 0x4a2a35, { at: [s * 0.9, 0.12, 0] })),
    part(cyl(0.05, 0.05, 1.2, 8), 0xb8804a, { at: [0.35, 0.8, 0], turn: [0, 0, -0.5] }),
  ],
  singing: () => [
    part(box(1.1, 0.42, 1), 0x9a5a34, { at: [0, -0.4, 0] }),
    part(cyl(0.44, 0.44, 0.06), 0x23233b, { at: [0, -0.15, 0] }),
    part(cyl(0.12, 0.12, 0.08), 0xe0392f, { at: [0, -0.12, 0] }),
    part(horn([[0.3, -0.1, -0.3], [0.25, 0.4, -0.35], [0, 0.65, -0.1]], 0.07, 0.13), 0xf2b33d),
    part(new THREE.ConeGeometry(0.7, 0.9, 18, 1, true), 0xffc94f, { at: [-0.05, 0.85, 0.3], turn: [-1.15, 0, 0.15] }),
    part(ball(0.52), 0x8a5a1c, { at: [-0.05, 0.94, 0.52], size: [1, 1, 0.2], turn: [0.42, 0, 0] }),
  ],
  birthday: () => [
    part(cyl(0.85, 0.85, 0.5), 0xf7b8c9, { at: [0, -0.3, 0] }),
    part(cyl(0.55, 0.55, 0.42), 0xfff2e2, { at: [0, 0.15, 0] }),
    ...Array.from({ length: 9 }, (_, i) => part(ball(0.13), 0xffffff, { at: [Math.cos((i / 9) * 6.283) * 0.8, -0.05, Math.sin((i / 9) * 6.283) * 0.8] })),
    ...[-0.25, 0, 0.25].flatMap((x) => [part(cyl(0.05, 0.05, 0.36, 8), 0x4fb0d8, { at: [x, 0.52, 0] }), part(cone(0.08, 0.24, 8), 0xffc02e, { at: [x, 0.82, 0] })]),
  ],
  small: () => [
    part(box(1.4, 0.16, 0.6), 0xd18a4a, { at: [0, 0.42, -0.25] }),
    part(box(1.4, 0.16, 0.6), 0xe09c58, { at: [0, -0.02, 0.3] }),
    ...[-0.55, 0.55].flatMap((x) => [part(box(0.16, 1, 0.16), 0xa86432, { at: [x, -0.1, -0.35] }), part(box(0.16, 0.55, 0.16), 0xa86432, { at: [x, -0.33, 0.42] })]),
  ],
  dark: () => [
    part(cyl(0.45, 0.52, 0.18, 8), 0x3a3f66, { at: [0, -0.62, 0] }),
    part(cyl(0.36, 0.4, 0.85, 8), 0xffd25e, { at: [0, -0.12, 0] }),
    ...Array.from({ length: 4 }, (_, i) => part(box(0.07, 0.9, 0.07), 0x3a3f66, { at: [Math.cos(i * 1.571 + 0.78) * 0.42, -0.12, Math.sin(i * 1.571 + 0.78) * 0.42] })),
    part(cone(0.55, 0.42, 8), 0x3a3f66, { at: [0, 0.5, 0] }),
    part(new THREE.TorusGeometry(0.24, 0.05, 8, 16), 0x3a3f66, { at: [0, 0.86, 0] }),
  ],
  snowman: () => [
    part(ball(0.75), 0xffffff, { at: [0, -0.1, 0] }),
    part(cone(0.15, 0.85, 10), 0xff7a2a, { at: [0, -0.12, 1.05], turn: [Math.PI / 2, 0, 0] }),
    ...[-0.26, 0.26].map((x) => part(ball(0.1), 0x1b1f3d, { at: [x, 0.14, 0.68] })),
    ...[-0.3, -0.1, 0.1, 0.3].map((x) => part(ball(0.06), 0x1b1f3d, { at: [x, -0.42 + x * x * 1.4, 0.62] })),
    part(cyl(0.72, 0.72, 0.08), 0x2a2d52, { at: [0, 0.52, 0] }),
    part(cyl(0.45, 0.48, 0.62), 0x2a2d52, { at: [0, 0.85, 0] }),
    part(cyl(0.49, 0.5, 0.14), 0xe0392f, { at: [0, 0.63, 0] }),
  ],
  retire: () => [
    part(ball(0.8), 0xbfe3f5, { size: [1.15, 0.42, 0.8] }),
    ...([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).map(([x, z]) => part(ball(0.17), 0x6db6dd, { at: [x * 0.78, 0, z * 0.46] })),
    part(cone(0.34, 0.8, 14), 0x5b6fd0, { at: [0.1, 0.55, 0], turn: [0, 0, -0.35] }),
    part(ball(0.14), 0xffffff, { at: [0.25, 0.95, 0] }),
  ],
};

export interface Keepsake {
  id: KeepsakeId; object: THREE.Group; shell: THREE.Mesh; at: Spot;
  frozen: boolean; held: boolean;
  /** Seconds before it can be picked up again after being dropped. */
  wait: number;
}

export function makeKeepsake(id: KeepsakeId, seed: number): Keepsake {
  const object = new THREE.Group();
  object.add(drawn(join(SHAPES[id]()), paintMaterial({ side: id === "singing" ? THREE.DoubleSide : THREE.FrontSide }), 0.045));
  const shell = new THREE.Mesh(chunk(seed), iceMaterial(0x8fdcf5, 0.3));
  shell.scale.setScalar(1.7);
  shell.renderOrder = 2;
  object.add(shell);
  return { id, object, shell, at: { x: 0, z: 0 }, frozen: true, held: false, wait: 0 };
}
