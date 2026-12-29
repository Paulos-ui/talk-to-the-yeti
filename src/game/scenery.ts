import * as THREE from "three";
import { chunk, iceMaterial } from "./ice";
import { drawn, INK, join, paintMaterial, part } from "./toon";
import { ARENA, EARS, heightAt, inEarshot, seeded, type Spot } from "./valley";

interface Hour { top: THREE.Color; low: THREE.Color; sun: THREE.Color; shade: THREE.Color; ground: THREE.Color; bright: number; fill: number }
const hour = (top: number, low: number, sun: number, shade: number, ground: number, bright: number, fill: number): Hour =>
  ({ top: new THREE.Color(top), low: new THREE.Color(low), sun: new THREE.Color(sun), shade: new THREE.Color(shade), ground: new THREE.Color(ground), bright, fill });

const HOURS = {
  day: hour(0x1d86d8, 0xbff0f5, 0xfff0cf, 0xa9c4ff, 0x9fb4f2, 2.5, 1.75),
  dusk: hour(0x3a2a86, 0xff9a6b, 0xffa667, 0x9486ee, 0x8a78d8, 2.3, 1.55),
  night: hour(0x0b1040, 0x3f55a8, 0x8fb0ff, 0x5b6cc8, 0x4c58a8, 1.5, 1.4),
  gold: hour(0x2f9fe0, 0xffe0a0, 0xffefcf, 0xe6d8ff, 0xf0c8d8, 2.6, 1.8),
};
const blend = (out: Hour, a: Hour, b: Hour, t: number) => {
  for (const k of ["top", "low", "sun", "shade", "ground"] as const) out[k].lerpColors(a[k], b[k], t);
  out.bright = a.bright + (b.bright - a.bright) * t;
  out.fill = a.fill + (b.fill - a.fill) * t;
};

const SIGNS: [string, number, number, number][] = [
  ["HE CAN HEAR YOU\nPAST THE STONES", 9.5, -5.2, -0.2],
  ["DO NOT FEED\nDO NOT ARGUE", -20, -2, 0.4],
  ["LOST: 1 CARROT\nVERY IMPORTANT", 24, 12, -0.6],
];

function sign(text: string): THREE.Object3D {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#c98a50";
  c.fillRect(0, 0, 512, 256);
  c.strokeStyle = "#a96d3a";
  c.lineWidth = 5;
  for (const y of [70, 140, 205]) { c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(160, y - 12, 330, y + 14, 512, y - 4); c.stroke(); }
  c.fillStyle = "#33205a";
  c.font = '800 54px "Shantell Sans", sans-serif';
  c.textAlign = "center";
  text.split("\n").forEach((line, i) => c.fillText(line, 256, 112 + i * 72, 480));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const root = new THREE.Group();
  root.add(drawn(join([
    part(new THREE.CylinderGeometry(0.12, 0.15, 2.6, 8), 0x8a5630, { at: [-0.9, 1.1, -0.12] }),
    part(new THREE.CylinderGeometry(0.12, 0.15, 2.6, 8), 0x8a5630, { at: [0.9, 1.1, -0.12] }),
    part(new THREE.BoxGeometry(3.3, 1.7, 0.16), 0xb87840, { at: [0, 2, 0] }),
    part(new THREE.SphereGeometry(1, 14, 8), 0xffffff, { at: [0, 2.88, 0], size: [1.75, 0.2, 0.26] }),
  ]), paintMaterial(), 0.05));
  const board = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.6), new THREE.MeshBasicMaterial({ map }));
  board.position.set(0, 2, 0.13);
  root.add(board);
  return root;
}

export interface Rock extends Spot { r: number }

export class Scenery {
  readonly root = new THREE.Group();
  readonly rocks: Rock[] = [];
  private signs: THREE.Object3D[] = [];
  readonly sun = new THREE.DirectionalLight(0xffffff, 2.5);
  private fill = new THREE.HemisphereLight(0xffffff, 0xffffff, 1.6);
  private fog = new THREE.Fog(0xffffff, 62, 210);
  private sky: THREE.ShaderMaterial;
  private dome: THREE.Mesh;
  private flakes: THREE.Points;
  private flame: THREE.Mesh;
  private ears: THREE.Mesh;
  private now = hour(0, 0, 0, 0, 0, 0, 0);
  private mix = hour(0, 0, 0, 0, 0, 0, 0);
  private time = 0;
  private ending = 0;
  /** 0 is full day, 1 is sundown. */
  dusk = 0;
  outcome: "playing" | "melted" | "frozen" = "playing";

  constructor(scene: THREE.Scene, shadowSize: number) {
    const random = seeded(23);
    scene.add(this.root, this.fill, this.sun, this.sun.target);
    scene.fog = this.fog;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(shadowSize);
    Object.assign(this.sun.shadow.camera, { left: -30, right: 30, top: 42, bottom: -30, near: 5, far: 170 });
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.25;

    this.sky = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, sunAt: { value: new THREE.Vector3() }, night: { value: 0 }, rays: { value: 0 }, time: { value: 0 } },
      vertexShader: "varying vec3 d; void main() { d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `
        varying vec3 d; uniform vec3 top, low, glow, sunAt; uniform float night, rays, time;
        void main() {
          vec3 n = normalize(d);
          vec3 c = mix(low, top, smoothstep(0.02, 0.62, n.y));
          float s = max(0.0, dot(n, sunAt));
          c = mix(c, glow, smoothstep(0.9965, 0.9972, s) * (1.0 - night * 0.5));
          c += glow * (pow(s, 26.0) * 0.32 + pow(s, 5.0) * 0.12);
          float a = atan(n.x, -n.z);
          c += glow * rays * 0.2 * step(0.0, sin(a * 22.0 + time * 0.25)) * smoothstep(0.75, 0.05, n.y);
          float w = n.y - 0.32 - 0.07 * sin(a * 3.0 + time * 0.2) - 0.03 * sin(a * 9.0 - time * 0.3);
          c += vec3(0.25, 1.0, 0.7) * night * 0.55 * smoothstep(0.0, 0.03, w) * smoothstep(0.3, 0.03, w) * (0.65 + 0.35 * sin(a * 46.0 + time));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 20), this.sky);
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
    this.root.add(this.dome);

    this.ground();
    this.mountains(random);
    this.trees(random);
    this.glacier(random);
    this.visitors(random);

    for (const [text, x, z, turn] of SIGNS) {
      const s = sign(text);
      s.position.set(x, 0, z);
      s.rotation.y = turn;
      this.root.add(s);
      this.signs.push(s);
      this.rocks.push({ x, z, r: 0.9 });
    }

    // Standing stones along the edge of what he can hear.
    const stones: THREE.BufferGeometry[] = [];
    for (let i = -4; i <= 4; i++) {
      if (i === 0) continue;
      const a = Math.PI / 2 + i * 0.2;
      const [x, z] = [EARS.x + Math.cos(a) * EARS.reach, EARS.z + Math.sin(a) * EARS.reach];
      if (Math.hypot(x - ARENA.x, z - ARENA.z) > ARENA.radius - 1) continue;
      const tall = 1.5 + random() * 0.8;
      stones.push(
        part(new THREE.DodecahedronGeometry(1, 0), 0x7480bd, { at: [x, tall * 0.55, z], size: [0.72, tall, 0.6], turn: [0, random() * 3, random() * 0.24 - 0.12] }),
        part(new THREE.SphereGeometry(1, 12, 8), 0xffffff, { at: [x, tall * 1.42, z], size: [0.58, 0.28, 0.5] }),
      );
      this.rocks.push({ x, z, r: 0.75 });
    }
    this.root.add(drawn(join(stones), paintMaterial(), 0.05));

    const arc = new THREE.RingGeometry(EARS.reach - 0.22, EARS.reach + 0.22, 90, 1, Math.PI * 1.18, Math.PI * 0.64);
    this.ears = new THREE.Mesh(arc, new THREE.MeshBasicMaterial({ color: 0xffb23d, transparent: true, opacity: 0.6, depthWrite: false }));
    this.ears.rotation.x = -Math.PI / 2;
    this.ears.position.set(EARS.x, 0.05, EARS.z);
    this.root.add(this.ears);

    const camp: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 5; i++) camp.push(part(new THREE.CylinderGeometry(0.14, 0.17, 1.5, 7), 0x7b4a2c, { at: [Math.cos(i * 1.257) * 0.35, 0.3, Math.sin(i * 1.257) * 0.35], turn: [Math.sin(i * 1.257) * -0.9, 0, Math.cos(i * 1.257) * 0.9] }));
    for (let i = 0; i < 8; i++) camp.push(part(new THREE.DodecahedronGeometry(0.33, 0), 0x7480bd, { at: [Math.cos(i * 0.785) * 1.2, 0.12, Math.sin(i * 0.785) * 1.2] }));
    const fire = drawn(join(camp), paintMaterial(), 0.04);
    fire.position.set(7, 0, 27);
    this.flame = new THREE.Mesh(join([
      part(new THREE.ConeGeometry(0.5, 1.6, 9), 0xff8a2b, { at: [0, 0.9, 0] }),
      part(new THREE.ConeGeometry(0.28, 1, 9), 0xffe37a, { at: [0, 0.7, 0.22] }),
    ]), new THREE.MeshBasicMaterial({ vertexColors: true }));
    fire.add(this.flame);
    this.root.add(fire);
    this.rocks.push({ x: 7, z: 27, r: 1.3 });

    const spots = new Float32Array(900 * 3);
    for (let i = 0; i < spots.length; i += 3) spots.set([random() * 80 - 40, random() * 40, random() * 80 - 40], i);
    this.flakes = new THREE.Points(
      new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(spots, 3)),
      new THREE.PointsMaterial({ color: 0xffffff, size: 0.26, transparent: true, opacity: 0.9, depthWrite: false }),
    );
    this.flakes.frustumCulled = false;
    this.root.add(this.flakes);
  }

  private ground() {
    const g = new THREE.PlaneGeometry(260, 260, 96, 96).rotateX(-Math.PI / 2);
    const pos = g.getAttribute("position");
    const colors = new Float32Array(pos.count * 3);
    const [snow, blue, path, c] = [new THREE.Color(0xf6faff), new THREE.Color(0xcfe0ff), new THREE.Color(0xe3edff), new THREE.Color()];
    for (let i = 0; i < pos.count; i++) {
      const [x, z] = [pos.getX(i), pos.getZ(i)];
      pos.setY(i, heightAt(x, z));
      const drift = Math.sin(x * 0.21 + Math.sin(z * 0.13) * 2) * Math.cos(z * 0.17 + x * 0.05);
      c.copy(snow).lerp(drift > 0.35 ? path : snow, 1);
      if (inEarshot({ x, z })) c.lerp(blue, 0.75);
      colors.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, paintMaterial());
    mesh.receiveShadow = true;
    this.root.add(mesh);
  }

  private mountains(random: () => number) {
    const peaks: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const r = 118 + random() * 55;
      const h = 44 + random() * 52;
      const w = 26 + random() * 22;
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      const shape = new THREE.ConeGeometry(w, h, 7, 4).toNonIndexed();
      const pos = shape.getAttribute("position");
      const colors = new Float32Array(pos.count * 3);
      const [rock, cap, ink] = [new THREE.Color(0x7f92da), new THREE.Color(0xf7fbff), new THREE.Color()];
      for (let k = 0; k < pos.count; k++) {
        const [px, py, pz] = [pos.getX(k), pos.getY(k), pos.getZ(k)];
        const n = Math.sin(Math.round(px * 3) * 1.7 + Math.round(pz * 3) * 2.3 + i) * w * 0.12;
        if (py > -h / 2 + 1 && py < h / 2 - 1) pos.setXYZ(k, px + n, py + n * 0.5, pz - n);
      }
      for (let k = 0; k < pos.count; k += 3) {
        const mid = (pos.getY(k) + pos.getY(k + 1) + pos.getY(k + 2)) / 3 / h + 0.5;
        ink.copy(mid > 0.42 ? cap : rock);
        for (let j = 0; j < 3; j++) colors.set([ink.r, ink.g, ink.b], (k + j) * 3);
      }
      shape.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      shape.deleteAttribute("uv");
      shape.translate(x, h / 2 - 7, z);
      shape.computeVertexNormals();
      peaks.push(shape);
    }
    this.root.add(new THREE.Mesh(join(peaks), paintMaterial()));
  }

  private trees(random: () => number) {
    const shape = join([
      part(new THREE.CylinderGeometry(0.3, 0.42, 1.6, 7), 0x7b4a2c, { at: [0, 0.7, 0] }),
      ...[[2.3, 2.6, 2.4], [1.85, 2.3, 4], [1.3, 2.1, 5.5]].flatMap(([r, h, y]) => [
        part(new THREE.ConeGeometry(r, h, 9), 0x1f8f86, { at: [0, y!, 0] }),
        part(new THREE.ConeGeometry(r! * 0.74, h! * 0.72, 9), 0xffffff, { at: [0, y! + h! * 0.2, 0] }),
      ]),
    ]);
    const spots: [number, number, number][] = [];
    for (let i = 0; i < 400 && spots.length < 95; i++) {
      const a = random() * Math.PI * 2;
      const r = ARENA.radius + 4 + random() * 44;
      const [x, z] = [ARENA.x + Math.cos(a) * r, ARENA.z + Math.sin(a) * r];
      if (z < -16 && Math.abs(x) < 44) continue;
      if (spots.some(([sx, sz]) => Math.hypot(sx - x, sz - z) < 4)) continue;
      spots.push([x, z, 0.85 + random() * 0.95]);
    }
    const trees = new THREE.InstancedMesh(shape, paintMaterial(), spots.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    spots.forEach(([x, z, s], i) => trees.setMatrixAt(i, m.compose(
      new THREE.Vector3(x, heightAt(x, z) - 0.2, z), q.setFromEuler(new THREE.Euler(0, random() * 6, 0)), new THREE.Vector3(s, s * (0.9 + random() * 0.3), s))));
    trees.castShadow = true;
    trees.frustumCulled = false;
    this.root.add(trees);
  }

  /** The wall of ice he is stuck in. */
  private glacier(random: () => number) {
    const count = 46;
    const mesh = new THREE.InstancedMesh(chunk(11), iceMaterial(0x86cff0, 1), count);
    const m = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const x = -92 + (184 * i) / (count - 1) + random() * 5;
      const gap = Math.abs(x) < 24;
      const tall = gap ? 9 + random() * 6 : 15 + random() * 17;
      m.compose(
        new THREE.Vector3(x, tall * 0.35, gap ? -68 - random() * 5 : -47 - random() * 14 + Math.max(0, Math.abs(x) - 40) * 0.35),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(random() * 0.4 - 0.2, random() * 6, random() * 0.4 - 0.2)),
        new THREE.Vector3(8 + random() * 5, tall, 8 + random() * 4),
      );
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, new THREE.Color(0xffffff).lerp(new THREE.Color(0x8fb4ff), random() * 0.6));
    }
    mesh.frustumCulled = false;
    this.root.add(mesh);
  }

  /** People who argued with him and lost. */
  private visitors(random: () => number) {
    const places: [number, number, number][] = [[-17, -13, 0xe0567a], [19, -12, 0xf2b33d], [-25.5, 9, 0x43b39a], [12.5, 22, 0xb06be0]];
    for (const [x, z, coat] of places) {
      const g = new THREE.Group();
      g.add(drawn(join([
        part(new THREE.CapsuleGeometry(0.55, 0.8, 5, 12), coat, { at: [0, 1.1, 0] }),
        part(new THREE.SphereGeometry(0.46, 14, 10), 0xf1c3a0, { at: [0, 2.15, 0] }),
        part(new THREE.SphereGeometry(0.5, 14, 8, 0, 6.3, 0, 1.5), coat, { at: [0, 2.25, 0] }),
        part(new THREE.SphereGeometry(0.16, 8, 6), 0xffffff, { at: [0, 2.82, 0] }),
        ...[-1, 1].map((s) => part(new THREE.CapsuleGeometry(0.15, 0.7, 4, 8), coat, { at: [s * 0.7, 1.95, 0.1], turn: [0, 0, -s * 0.5] })),
        ...[-0.16, 0.16].map((e) => part(new THREE.SphereGeometry(0.07, 8, 6), INK, { at: [e, 2.2, 0.42] })),
        part(new THREE.SphereGeometry(0.1, 8, 6), INK, { at: [0, 1.98, 0.42], size: [1, 1.4, 0.5] }),
      ]), paintMaterial(), 0.04));
      const block = new THREE.Mesh(chunk(random() * 9), iceMaterial(0x8fdcf5, 0.36));
      block.scale.set(1.75, 2.3, 1.75);
      block.position.y = 1.5;
      block.renderOrder = 2;
      g.add(block);
      g.position.set(x, 0, z);
      g.rotation.y = random() * 2 - 1;
      this.root.add(g);
      this.rocks.push({ x, z, r: 1.5 });
    }
  }

  reset() {
    this.outcome = "playing";
    this.ending = 0;
  }

  update(dt: number, focus: THREE.Vector3, eye: THREE.Vector3, wind: number) {
    this.time += dt;
    this.ending += ((this.outcome === "playing" ? 0 : 1) - this.ending) * (1 - Math.exp(-dt * 1.3));
    blend(this.mix, HOURS.day, HOURS.dusk, this.dusk);
    blend(this.now, this.mix, this.outcome === "frozen" ? HOURS.night : HOURS.gold, this.ending);
    const n = this.now;
    const won = this.outcome === "melted" ? this.ending : 0;
    const night = this.outcome === "frozen" ? this.ending : 0;

    this.sky.uniforms.top!.value.copy(n.top);
    this.sky.uniforms.low!.value.copy(n.low);
    this.sky.uniforms.glow!.value.copy(n.sun);
    this.sky.uniforms.night!.value = night;
    this.sky.uniforms.rays!.value = won;
    this.sky.uniforms.time!.value = this.time;
    this.fog.color.copy(n.low);
    this.fill.color.copy(n.shade);
    this.fill.groundColor.copy(n.ground);
    this.fill.intensity = n.fill;
    this.sun.color.copy(n.sun);
    this.sun.intensity = n.bright;

    // The sun goes down over the round, to the right of him. If you win it comes up behind him.
    const height = THREE.MathUtils.lerp(0.62, 0.1, this.dusk);
    const low = new THREE.Vector3(0.62, height, -0.72).normalize();
    this.sky.uniforms.sunAt!.value.copy(low).lerp(new THREE.Vector3(0, 0.34, -1).normalize(), won).normalize();
    const key = new THREE.Vector3(0.75, 0.62 + height * 0.9, 0.62).normalize();
    const texel = 60 / this.sun.shadow.mapSize.x;
    this.sun.target.position.set(Math.round(focus.x / texel) * texel, 0, Math.round((focus.z - 12) / texel) * texel);
    this.sun.position.copy(this.sun.target.position).addScaledVector(key, 85);
    this.dome.position.copy(eye);
    // A sign right in front of the camera would hide the game.
    for (const s of this.signs) s.visible = this.outcome === "playing" && s.position.distanceTo(eye) > 9.5;

    (this.ears.material as THREE.MeshBasicMaterial).opacity = this.outcome === "playing" ? 0.5 + Math.sin(this.time * 3) * 0.22 : 0;
    this.flame.scale.set(1 + Math.sin(this.time * 17) * 0.09, 1 + Math.sin(this.time * 13) * 0.16, 1);

    const p = this.flakes.geometry.getAttribute("position") as THREE.BufferAttribute;
    const wrap = (v: number, c: number) => c - 40 + ((((v - c + 40) % 80) + 80) % 80);
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) - dt * (2.4 + (i % 5) * 0.5);
      p.setXYZ(i, wrap(p.getX(i) + Math.sin(this.time + i) * dt, focus.x), y < 0 ? y + 40 : y, wrap(p.getZ(i) + dt * (1 + wind * 46), focus.z));
    }
    p.needsUpdate = true;
  }
}
