import * as THREE from "three";
import type { Face } from "@/lib/yeti/rules";
import { drawn, fur, horn, INK, join, paintMaterial, part } from "./toon";
import { LOFI_Z, seeded } from "./valley";

const SKIN = 0x7f8fe0;
const SKIN_DEEP = 0x6170c4;
const FUR: [number, number] = [0xffffff, 0xd9e4ff];
const HORN = 0xf3dfa6;

/** Height of his neck. Everything on the head is placed relative to it. */
const NECK = 14;
const FACE = { y: 22.6, z: 6.2, rx: 8.8, ry: 9, rz: 6.6 };
/** How far his face sticks out at a point, so features sit on the skin. */
const skinZ = (x: number, y: number) =>
  FACE.z + FACE.rz * Math.sqrt(Math.max(0.02, 1 - (x / FACE.rx) ** 2 - ((y - FACE.y) / FACE.ry) ** 2));

interface Mood { brow: number; browY: number; lid: number; smile: number; pupil: number; tilt: number }
const MOODS: Record<Face, Mood> = {
  grumpy: { brow: -0.34, browY: 0, lid: -0.28, smile: -0.75, pupil: 1, tilt: 0 },
  amused: { brow: 0.12, browY: 0.7, lid: -0.42, smile: 0.85, pupil: 1, tilt: 0.08 },
  offended: { brow: -0.5, browY: -0.3, lid: -0.62, smile: -1, pupil: 0.72, tilt: -0.05 },
  suspicious: { brow: -0.2, browY: -0.4, lid: 0.02, smile: -0.35, pupil: 0.85, tilt: 0.14 },
  touched: { brow: 0.42, browY: 0.9, lid: -0.7, smile: 0.25, pupil: 1.32, tilt: 0.05 },
  melting: { brow: 0.5, browY: 1.2, lid: -0.6, smile: 1, pupil: 1.4, tilt: 0 },
};

const COLUMNS = 21;

/** A strip that can be bent into any mouth. */
function mouthStrip(color: number) {
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(COLUMNS * 2 * 3), 3);
  geometry.setAttribute("position", position);
  const index: number[] = [];
  for (let i = 0; i < COLUMNS - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  geometry.setIndex(index);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  const bend = (smile: number, open: number, edge: number, from: number, z: number) => {
    const w = 4.1 + smile * 0.5 + edge;
    for (let i = 0; i < COLUMNS; i++) {
      const t = (i / (COLUMNS - 1)) * 2 - 1;
      const x = t * w;
      const curve = 17.9 + smile * 1.7 * (t * t - 0.4);
      const depth = open * 3.4 * Math.sqrt(Math.max(0, 1 - t * t));
      const top = curve + edge - depth * from;
      const bottom = Math.min(top, curve - edge - depth);
      position.setXYZ(i * 2, x, top - NECK, skinZ(x, top) + z);
      position.setXYZ(i * 2 + 1, x, bottom - NECK, skinZ(x, bottom) + z);
    }
    position.needsUpdate = true;
  };
  return { mesh, bend };
}

function eye(side: 1 | -1) {
  const root = new THREE.Group();
  const [x, y] = [side * 3.55, 24.4];
  root.position.set(x, y - NECK, skinZ(x, y) - 0.75);
  root.rotation.y = side * 0.24;
  root.scale.set(1, 1.06, 0.62);
  root.add(new THREE.Mesh(new THREE.SphereGeometry(2.55, 24, 18), new THREE.MeshBasicMaterial({ color: 0xffffff })));
  const rim = new THREE.Mesh(new THREE.SphereGeometry(2.8, 24, 18), new THREE.MeshBasicMaterial({ color: INK }));
  rim.position.z = -0.7;
  root.add(rim);
  const pupil = new THREE.Group();
  const dark = new THREE.Mesh(new THREE.SphereGeometry(1.25, 20, 14), new THREE.MeshBasicMaterial({ color: 0x141a3d }));
  dark.scale.z = 0.4;
  const glint = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  glint.position.set(0.45, 0.5, 0.42);
  pupil.add(dark, glint);
  root.add(pupil);
  const lid = new THREE.Group();
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(2.72, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshToonMaterial({ color: SKIN_DEEP, side: THREE.DoubleSide }),
  );
  const lash = new THREE.Mesh(new THREE.TorusGeometry(2.72, 0.14, 6, 30), new THREE.MeshBasicMaterial({ color: INK }));
  lash.rotation.x = Math.PI / 2;
  lid.add(cap, lash);
  root.add(lid);
  return { root, pupil, lid };
}

const KNUCKLES = [-2.55, -0.85, 0.85, 2.5];

function hand(side: 1 | -1, random: () => number) {
  const root = new THREE.Group();
  const reach = (i: number) => Math.abs(i - 1.5) * 0.35;
  const skin = [
    part(new THREE.SphereGeometry(3.6, 20, 14), SKIN, { size: [1.05, 0.62, 1] }),
    ...KNUCKLES.map((x, i) => part(new THREE.CapsuleGeometry(0.98, 2.4, 6, 12), SKIN, { at: [x, -0.3, 3.5 - reach(i)], turn: [1.35, 0, -x * 0.05] })),
    part(new THREE.CapsuleGeometry(1.05, 1.7, 6, 12), SKIN, { at: [-side * 3.7, -0.2, 1.1], turn: [1.2, 0, -side * 0.9] }),
    ...KNUCKLES.map((x, i) => part(new THREE.SphereGeometry(0.62, 10, 8), HORN, { size: [1, 0.55, 1.1], at: [x * 1.04, 0.15, 5.4 - reach(i)] })),
  ];
  root.add(drawn(join(skin), paintMaterial(), 0.2));
  root.add(fur({ radii: [3.8, 3.4, 6], centre: [side * 0.8, 1.7, -5.6], count: 190, size: 1.65, random, colors: FUR, ink: 0.13, droop: 1.1 }));
  return root;
}

export class Lofi {
  readonly root = new THREE.Group();
  private head = new THREE.Group();
  private face = new THREE.Group();
  private eyes = [eye(-1), eye(1)] as const;
  private brows: THREE.Object3D[];
  private hands: [THREE.Group, THREE.Group];
  private lip = mouthStrip(INK);
  private inside = mouthStrip(0x5b1f3f);
  private tongue = mouthStrip(0xf0788a);
  private fang: THREE.Mesh;
  private cheeks: THREE.MeshBasicMaterial;
  private mood: Mood = { ...MOODS.grumpy };
  private target: Mood = MOODS.grumpy;
  private jaw = 0;
  private jawTarget = 0;
  private blink = 3;
  private look = new THREE.Vector2();
  private flinch = 0;
  private time = 0;
  private freed = 0;
  /** 0 rests on the ground, 1 is raised to strike. Left, right. */
  readonly raise: [number, number] = [0, 0];
  thinking = false;
  /** 0 to 1 while he blows. */
  puff = 0;
  isFree = false;

  constructor() {
    const random = seeded(71);
    this.root.position.set(0, 0, LOFI_Z);
    const paint = paintMaterial();
    const under = (g: THREE.BufferGeometry) => {
      const mesh = new THREE.Mesh(g, new THREE.MeshToonMaterial({ color: 0xcfdcff }));
      mesh.castShadow = true;
      return mesh;
    };

    this.root.add(under(new THREE.SphereGeometry(1, 24, 16).scale(20, 19, 12.5).translate(0, 1, -2)));
    this.root.add(fur({ radii: [20.5, 19.5, 13], centre: [0, 1, -2], count: 620, size: 4.3, random, colors: FUR, ink: 0.24, skip: (_, y, z) => y < -0.1 || z < -0.45 }));

    this.head.position.y = NECK;
    this.root.add(this.head);
    this.head.add(under(new THREE.SphereGeometry(1, 24, 18).scale(11.6, 11.4, 9.4).translate(0, 9.4, 1)));
    this.head.add(fur({
      radii: [12.2, 12, 10], centre: [0, 9.4, 1.4], count: 520, size: 3.7, random, colors: FUR, ink: 0.22,
      skip: (x, y, z) => z > 0.25 && Math.hypot(x / 0.72, (y + 0.05) / 0.72) < 1,
    }));
    // A fringe that falls over his forehead.
    this.head.add(fur({ radii: [7.2, 1.8, 3], centre: [0, 20.6, 6.6], count: 50, size: 2.3, random, colors: FUR, ink: 0.2, droop: 1.5, skip: (_, y, z) => z < -0.3 || y > 0.8 }));

    const horns = [-1, 1].map((s) => part(horn([[s * 7.5, 17, 0], [s * 12.5, 19.5, 0], [s * 15.2, 24, 0.5], [s * 13.8, 28.5, 2]], 2.3, 0.15, 10, 16), HORN));
    this.head.add(drawn(join(horns), paint, 0.24));

    this.face.add(drawn(part(new THREE.SphereGeometry(1, 40, 30), SKIN, { size: [FACE.rx, FACE.ry, FACE.rz], at: [0, FACE.y - NECK, FACE.z] }), paint, 0.2));
    this.face.add(drawn(join([
      part(new THREE.SphereGeometry(1, 20, 14), 0x3d4796, { size: [1.75, 1.2, 1.1], at: [0, 21.1 - NECK, skinZ(0, 21.1) + 0.35] }),
      part(new THREE.SphereGeometry(1, 10, 8), 0xaab6ff, { size: [0.55, 0.22, 0.2], at: [-0.5, 21.75 - NECK, skinZ(0, 21.6) + 1.3] }),
    ]), paint, 0.14));

    this.cheeks = new THREE.MeshBasicMaterial({ color: 0xf08a9c, transparent: true, opacity: 0.35 });
    for (const s of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), this.cheeks);
      cheek.scale.set(1.75, 1.05, 0.3);
      cheek.position.set(s * 6, 20.2 - NECK, skinZ(s * 6, 20.2) - 0.02);
      cheek.rotation.y = s * 0.72;
      this.face.add(cheek);
    }

    this.brows = [-1, 1].map((s) => {
      const brow = new THREE.Group();
      const tufts = [-2.1, -1, 0.1, 1.2, 2.2].map((x, i) =>
        part(horn([[x, 0, 0], [x + s * 0.7, 0.35, 0.3], [x + s * 2, -0.1 - Math.abs(i - 2) * 0.12, 0.4]], 0.95, 0.05, 7, 6), 0xffffff));
      brow.add(drawn(join(tufts), paint, 0.17));
      brow.position.set(s * 3.6, 27.9 - NECK, skinZ(s * 3.6, 27.9) + 0.7);
      this.face.add(brow);
      return brow;
    });
    this.eyes.forEach((e) => this.face.add(e.root));
    this.fang = drawn(part(new THREE.ConeGeometry(0.52, 1.6, 8), 0xffffff, { turn: [Math.PI, 0, 0], at: [0, -0.7, 0] }), paint, 0.13);
    this.face.add(this.lip.mesh, this.inside.mesh, this.tongue.mesh, this.fang);
    this.head.add(this.face);

    this.hands = [hand(-1, random), hand(1, random)];
    this.root.add(...this.hands);
    this.update(0, new THREE.Vector3(0, 0, 30));
  }

  setFace(face: Face) { this.target = MOODS[face]; }
  setJaw(open: number) { this.jawTarget = open; }
  startle() { this.flinch = 1; }

  reset() {
    this.isFree = this.thinking = false;
    this.freed = this.puff = this.raise[0] = this.raise[1] = 0;
    this.setFace("grumpy");
  }

  /** Where one of his fists meets the ground. */
  fist(side: 0 | 1): THREE.Vector3 { return new THREE.Vector3(side ? 14 : -14, 0, LOFI_Z + 18); }
  mouth(): THREE.Vector3 { return this.head.localToWorld(new THREE.Vector3(0, 4, 13)); }

  update(dt: number, player: THREE.Vector3) {
    this.time += dt;
    const ease = 1 - Math.exp(-dt * 7);
    for (const key of Object.keys(this.mood) as (keyof Mood)[]) this.mood[key] += (this.target[key] - this.mood[key]) * ease;
    this.jaw += (this.jawTarget - this.jaw) * (1 - Math.exp(-dt * 24));
    this.flinch = Math.max(0, this.flinch - dt * 1.6);
    this.freed += ((this.isFree ? 1 : 0) - this.freed) * (1 - Math.exp(-dt * 1.8));

    this.root.position.y = this.freed * 5 + Math.sin(this.time * 1.1) * 0.12;
    this.head.rotation.y = THREE.MathUtils.clamp(player.x * 0.009, -0.24, 0.24);
    this.head.rotation.z = this.mood.tilt + Math.sin(this.time * 0.8) * 0.012 + Math.sin(this.time * 40) * this.flinch * 0.02;
    this.head.rotation.x = 0.1 - this.puff * 0.13 + this.jaw * 0.02 - this.freed * 0.08 - Math.sin(this.freed * Math.PI) * 0.1;

    // He watches you, unless he is thinking about what you said.
    const nearness = THREE.MathUtils.clamp((30 - player.z) / 54, 0, 1);
    const tx = this.thinking ? Math.sin(this.time * 1.7) * 0.75 : THREE.MathUtils.clamp(player.x / 17, -1, 1);
    const ty = this.thinking ? 0.85 : -0.3 - nearness * 0.55;
    const glance = 1 - Math.exp(-dt * 9);
    this.look.x += (tx - this.look.x) * glance;
    this.look.y += (ty - this.look.y) * glance;
    this.blink -= dt;
    if (this.blink < -0.16) this.blink = 1.6 + Math.random() * 3.4;
    const shut = this.blink < 0 ? Math.sin((-this.blink / 0.16) * Math.PI) : 0;
    this.eyes.forEach(({ pupil, lid }, i) => {
      const [x, y] = [this.look.x * 1.02, this.look.y * 0.95];
      pupil.position.set(x, y, Math.sqrt(Math.max(0, 2.55 ** 2 - x * x - y * y)) - 0.05);
      pupil.rotation.set(-y * 0.35, x * 0.4, 0);
      pupil.scale.setScalar(this.mood.pupil);
      lid.rotation.x = THREE.MathUtils.lerp(this.mood.lid - this.flinch * 0.3, 1.05, shut);
      lid.rotation.z = (i ? -1 : 1) * this.mood.brow * 0.45;
    });
    this.brows.forEach((brow, i) => {
      brow.rotation.z = (i ? -1 : 1) * this.mood.brow;
      brow.position.y = 27.9 - NECK + this.mood.browY + this.flinch * 0.7 + this.jaw * 0.25;
    });
    const open = Math.max(this.jaw, this.puff * 0.75, this.flinch * 0.35, this.freed * 0.5);
    const { smile } = this.mood;
    this.lip.bend(smile, open, 0.27, 0, 0.1);
    this.inside.bend(smile, open, 0.02, 0, 0.17);
    this.tongue.bend(smile, open, 0.02, 0.62, 0.23);
    this.tongue.mesh.scale.x = 0.72;
    const fx = -1.9;
    const fy = 17.9 + smile * 1.7 * ((fx / (4.1 + smile * 0.5)) ** 2 - 0.4);
    this.fang.position.set(fx, fy - NECK + 0.12, skinZ(fx, fy) + 0.32);
    this.cheeks.opacity = 0.3 + Math.max(0, this.mood.browY) * 0.4;

    this.hands.forEach((h, i) => {
      const s = i ? 1 : -1;
      const up = this.raise[i as 0 | 1];
      const cheer = this.freed;
      h.position.set(s * (14 - up * 1.5 + cheer * 9), 2.3 + up * 15 + cheer * (17 + Math.sin(this.time * 5 + i) * 1.6), 16.5 - up * 5 - cheer * 9);
      h.rotation.set(-up * 0.85 - cheer * 1.35, -s * 0.12, s * cheer * 0.25);
    });
  }
}
