import * as THREE from "three";
import { INK, inkMaterial, paintMaterial, part } from "./toon";
import type { Spot } from "./valley";

interface Puff { at: THREE.Vector3; v: THREE.Vector3; size: number; age: number; life: number; fall: number }

/** Snow kicked up by feet, fists and falling ice. */
export class Puffs {
  readonly root = new THREE.Group();
  private list: Puff[] = [];
  private mesh: THREE.InstancedMesh;
  private edge: THREE.InstancedMesh;
  private next = 0;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3();

  constructor(private count = 170) {
    const shape = part(new THREE.IcosahedronGeometry(1, 1), 0xffffff);
    shape.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(shape, paintMaterial(), count);
    this.edge = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), inkMaterial(0.13, 0x8fa4e8), count);
    this.mesh.frustumCulled = this.edge.frustumCulled = false;
    this.list = Array.from({ length: count }, () => ({ at: new THREE.Vector3(), v: new THREE.Vector3(), size: 0, age: 1, life: 1, fall: 0 }));
    this.root.add(this.mesh, this.edge);
  }

  burst(at: THREE.Vector3, amount: number, power: number, size: number) {
    for (let i = 0; i < amount; i++) {
      const p = this.list[this.next++ % this.count]!;
      const a = Math.random() * Math.PI * 2;
      const out = power * (0.35 + Math.random() * 0.65);
      p.at.copy(at).add(new THREE.Vector3(Math.cos(a) * size, 0.1, Math.sin(a) * size));
      p.v.set(Math.cos(a) * out, power * (0.35 + Math.random() * 0.7), Math.sin(a) * out);
      p.size = size * (0.6 + Math.random() * 0.8);
      p.age = 0;
      p.life = 0.45 + Math.random() * 0.4 + power * 0.02;
      p.fall = 20;
    }
  }

  update(dt: number) {
    this.list.forEach((p, i) => {
      p.age += dt;
      const t = Math.min(1, p.age / p.life);
      if (t < 1) {
        p.v.y -= p.fall * dt;
        p.at.addScaledVector(p.v, dt);
        if (p.at.y < 0) p.at.y = 0;
      }
      const s = t >= 1 ? 0 : p.size * Math.min(1, t * 9) * (1 - t * t);
      this.m.compose(p.at, this.q, this.s.set(s, s, s));
      this.mesh.setMatrixAt(i, this.m);
      this.edge.setMatrixAt(i, this.m);
    });
    this.mesh.instanceMatrix.needsUpdate = this.edge.instanceMatrix.needsUpdate = true;
  }
}

/** Your voice, drawn as rings that fly up to his face. */
export class Shouts {
  readonly root = new THREE.Group();
  private rings = Array.from({ length: 12 }, () => {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(1, 0.13, 8, 36), new THREE.MeshBasicMaterial({ color: 0xffb23d, transparent: true, depthWrite: false }));
    mesh.visible = false;
    this.root.add(mesh);
    return { mesh, from: new THREE.Vector3(), to: new THREE.Vector3(), t: 2, big: 1 };
  });
  private next = 0;

  send(from: THREE.Vector3, to: THREE.Vector3, big: number, delay = 0) {
    const r = this.rings[this.next++ % this.rings.length]!;
    r.from.copy(from);
    r.to.copy(to);
    r.t = -delay;
    r.big = big;
  }

  update(dt: number) {
    for (const r of this.rings) {
      r.t += dt * 1.5;
      r.mesh.visible = r.t > 0 && r.t < 1;
      if (!r.mesh.visible) continue;
      r.mesh.position.lerpVectors(r.from, r.to, r.t);
      r.mesh.lookAt(r.to);
      r.mesh.scale.setScalar(0.5 + r.t * 3.6 * r.big);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(1, (1 - r.t) * 2.5);
    }
  }
}

/** The dark ring on the snow that says something is about to land here. */
export class Marks {
  readonly root = new THREE.Group();
  private marks = Array.from({ length: 16 }, () => {
    const g = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 28), new THREE.MeshBasicMaterial({ color: INK, transparent: true, opacity: 0.35, depthWrite: false }));
    const rim = new THREE.Mesh(new THREE.RingGeometry(0.88, 1, 36), new THREE.MeshBasicMaterial({ color: 0xff4f3d, transparent: true, depthWrite: false }));
    g.add(disc, rim);
    g.rotation.x = -Math.PI / 2;
    g.position.y = 0.07;
    g.visible = false;
    this.root.add(g);
    return { g, disc, left: 0, time: 1, r: 1 };
  });
  private next = 0;

  put(at: Spot, time: number, r: number) {
    const m = this.marks[this.next++ % this.marks.length]!;
    m.g.position.set(at.x, 0.07 + (this.next % 16) * 0.002, at.z);
    m.left = m.time = time;
    m.r = r;
  }

  clear() { for (const m of this.marks) m.left = 0; }

  update(dt: number) {
    for (const m of this.marks) {
      m.left -= dt;
      m.g.visible = m.left > 0;
      m.g.scale.setScalar(m.r);
      m.disc.scale.setScalar(Math.max(0.05, 1 - m.left / m.time));
    }
  }
}

/** A ridge of snow running out from where his fist landed. Jump it. */
export class Wave {
  readonly root = new THREE.Group();
  readonly at = new THREE.Vector3();
  radius = 0;
  live = false;
  private mesh: THREE.InstancedMesh;
  private edge: THREE.InstancedMesh;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();

  constructor(private count = 84) {
    const shape = part(new THREE.ConeGeometry(1, 1.5, 6), 0xffffff, { at: [0, 0.4, 0] });
    this.mesh = new THREE.InstancedMesh(shape, paintMaterial(), count);
    this.edge = new THREE.InstancedMesh(shape, inkMaterial(0.12), count);
    this.mesh.frustumCulled = this.edge.frustumCulled = false;
    this.root.add(this.mesh, this.edge);
    this.root.visible = false;
  }

  start(at: THREE.Vector3) {
    this.at.copy(at);
    this.radius = 3;
    this.live = this.root.visible = true;
  }

  stop() { this.live = this.root.visible = false; }

  update(dt: number) {
    if (!this.live) return;
    this.radius += dt * 17;
    if (this.radius > 66) return this.stop();
    const fade = Math.min(1, (66 - this.radius) / 12);
    for (let i = 0; i < this.count; i++) {
      // Only the half that runs out into the valley.
      const a = (i / (this.count - 1)) * Math.PI;
      const wide = Math.max(0.45, (this.radius * Math.PI) / this.count / 1.35);
      const tall = (0.95 + Math.sin(i * 2.4) * 0.25) * fade;
      this.m.compose(new THREE.Vector3(this.at.x + Math.cos(a) * this.radius, 0, this.at.z + Math.sin(a) * this.radius), this.q, new THREE.Vector3(wide, tall, 0.8));
      this.mesh.setMatrixAt(i, this.m);
      this.edge.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = this.edge.instanceMatrix.needsUpdate = true;
  }
}

/** Icicles that drop out of the sky onto a mark. */
export class Icicles {
  readonly root = new THREE.Group();
  private list = Array.from({ length: 8 }, () => {
    const mesh = new THREE.Mesh(part(new THREE.ConeGeometry(0.75, 4.2, 6), 0x9fe4fa, { turn: [Math.PI, 0, 0], at: [0, 2.1, 0] }), paintMaterial());
    mesh.add(new THREE.Mesh(mesh.geometry, inkMaterial(0.08)));
    mesh.visible = false;
    mesh.castShadow = true;
    this.root.add(mesh);
    return { mesh, left: -9, landed: true };
  });
  private next = 0;

  drop(at: Spot, time: number) {
    const i = this.list[this.next++ % this.list.length]!;
    i.mesh.position.set(at.x, 40, at.z);
    i.left = time;
    i.landed = false;
  }

  clear() { for (const i of this.list) { i.left = -9; i.landed = true; i.mesh.visible = false; } }

  update(dt: number, onLand: (at: THREE.Vector3) => void) {
    for (const i of this.list) {
      i.left -= dt;
      i.mesh.visible = i.left > -1.4 && i.left < 1;
      i.mesh.position.y = i.left > 0 ? i.left * 42 : Math.min(0, (i.left + 0.9) * 5) - 0.4;
      if (!i.landed && i.left <= 0) {
        i.landed = true;
        onLand(i.mesh.position.clone().setY(0));
      }
    }
  }
}
