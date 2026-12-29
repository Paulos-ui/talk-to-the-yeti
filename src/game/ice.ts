import * as THREE from "three";
import { blocksLeft, GRAVITY, landing, LOFI_Z, seeded, type Spot } from "./valley";

/** Clear ice with drawn white edges. */
export function iceMaterial(color: number, opacity: number): THREE.MeshPhongMaterial {
  const m = new THREE.MeshPhongMaterial({ color, opacity, transparent: opacity < 1, depthWrite: opacity >= 1, flatShading: true, shininess: 70, specular: 0x9fdcff });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 bary; varying vec3 vBary;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvBary = bary;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vBary;")
      .replace("#include <opaque_fragment>", `
        float e = min(min(vBary.x, vBary.y), vBary.z);
        float line = 1.0 - smoothstep(0.012, 0.02 + fwidth(e) * 1.5, e);
        float rim = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.0);
        outgoingLight = mix(outgoingLight, vec3(0.93, 1.0, 1.0), clamp(line * 0.75 + rim * 0.4, 0.0, 1.0));
        diffuseColor.a = clamp(diffuseColor.a + line * 0.4 + rim * 0.28, 0.0, 1.0);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => "clear-ice";
  return m;
}

/** A rough block of ice. */
export function chunk(seed: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 0);
  const pos = g.getAttribute("position");
  const bary = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    // Rounded first, so corners shared by several faces move together.
    const wobble = Math.sin(Math.round(x * 100) * 0.129 + Math.round(y * 100) * 0.782 + Math.round(z * 100) * 0.377 + seed) * 437.585;
    const s = 0.78 + (wobble - Math.floor(wobble)) * 0.5;
    pos.setXYZ(i, x * s, y * s, z * s);
    bary[i * 3 + (i % 3)] = 1;
  }
  g.setAttribute("bary", new THREE.BufferAttribute(bary, 3));
  g.computeVertexNormals();
  return g;
}

interface Block {
  home: THREE.Vector3; at: THREE.Vector3; turn: THREE.Euler; spin: THREE.Vector3; v: THREE.Vector3;
  size: number; grown: number; state: "held" | "falling" | "gone" | "growing";
}

export class Ice {
  readonly root = new THREE.Group();
  private blocks: Block[] = [];
  private mesh: THREE.InstancedMesh;
  private pane: THREE.Mesh;
  private cracks: THREE.LineSegments;
  private crackCount = 0;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3();

  constructor(private onFall: (at: Spot, time: number, size: number) => void, private onLand: (at: THREE.Vector3, size: number) => void) {
    const random = seeded(9);
    const add = (x: number, y: number, z: number, size: number) => {
      const home = new THREE.Vector3(x, y, z + LOFI_Z);
      this.blocks.push({
        home, at: home.clone(), turn: new THREE.Euler(random() * 6, random() * 6, random() * 6),
        spin: new THREE.Vector3(), v: new THREE.Vector3(), size, grown: 1, state: "held",
      });
    };
    // A crown of blocks around his head, a wall across his chest, nothing over his face.
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + random() * 0.2;
      add(Math.cos(a) * (15 + random() * 3), 24 + Math.sin(a) * (14 + random() * 3), 3 + random() * 6, 4.2 + random() * 2.4);
    }
    for (let i = 0; i < 24; i++) {
      const x = -22 + (i % 8) * 6.2;
      add(x + random() * 2, 1.5 + Math.floor(i / 8) * 4.4 + random() * 1.5, 10.5 - Math.abs(x) * 0.18 + random() * 2, 3.8 + random() * 2);
    }
    this.blocks.sort(() => random() - 0.5);

    this.mesh = new THREE.InstancedMesh(chunk(3), iceMaterial(0x7fd3ee, 0.5), this.blocks.length);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;

    const outline = Array.from({ length: 11 }, (_, i) => {
      const a = (i / 11) * Math.PI * 2;
      const r = 12.4 + random() * 2.4;
      return new THREE.Vector2(Math.cos(a) * r, 23 + Math.sin(a) * r);
    });
    this.pane = new THREE.Mesh(
      new THREE.ShapeGeometry(new THREE.Shape(outline)),
      new THREE.MeshBasicMaterial({ color: 0xaeeaff, transparent: true, opacity: 0.2, depthWrite: false }),
    );
    this.pane.position.z = LOFI_Z + 16;
    this.pane.renderOrder = 4;

    const lines: number[] = [];
    const grow = (x: number, y: number, a: number, left: number) => {
      const step = 1.1 + random() * 1.6;
      const [nx, ny] = [x + Math.cos(a) * step, y + Math.sin(a) * step];
      if (left <= 0 || Math.hypot(nx, ny - 23) > 12.6) return;
      lines.push(x, y, 0, nx, ny, 0, x + 0.12, y + 0.1, 0, nx + 0.12, ny + 0.1, 0);
      grow(nx, ny, a + (random() - 0.5) * 0.9, left - 1);
      if (random() < 0.34) grow(nx, ny, a + (random() < 0.5 ? 0.8 : -0.8), left - 2);
    };
    for (let i = 0; i < 9; i++) grow(6.5, 30, (i / 9) * Math.PI * 2, 8);
    this.crackCount = lines.length / 3;
    this.cracks = new THREE.LineSegments(
      new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(lines, 3)),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }),
    );
    this.cracks.position.z = this.pane.position.z + 0.05;
    this.cracks.renderOrder = 5;
    this.root.add(this.mesh, this.pane, this.cracks);
    this.reset();
  }

  reset() {
    for (const b of this.blocks) {
      b.state = "held";
      b.grown = 1;
      b.at.copy(b.home);
    }
    this.pane.visible = this.cracks.visible = true;
    this.crack(10);
    this.update(0);
  }

  private crack(warmth: number) {
    this.cracks.geometry.setDrawRange(0, Math.floor((this.crackCount * Math.max(0, warmth - 10)) / 90 / 4) * 4);
  }

  /** Blocks break off as he warms, and freeze back on when he cools. */
  setWarmth(warmth: number, towards: Spot) {
    this.crack(warmth);
    const keep = blocksLeft(this.blocks.length, warmth);
    const held = this.blocks.filter((b) => b.state === "held" || b.state === "growing");
    held.slice(keep).forEach((b, i) => this.release(b, towards, i));
    for (const b of this.blocks.filter((x) => x.state === "gone").slice(0, Math.max(0, keep - held.length))) {
      b.state = "growing";
      b.grown = 0;
      b.at.copy(b.home);
    }
  }

  private release(b: Block, towards: Spot, i: number) {
    b.state = "falling";
    b.spin.set(Math.random() * 5 - 2.5, Math.random() * 5 - 2.5, Math.random() * 5 - 2.5);
    b.v.set(0, 9 + Math.random() * 6, 0);
    const { time } = landing(b.at, b.v);
    // The first few come your way. The rest tumble down around his feet.
    const close = i < 3;
    const x = close ? towards.x + (Math.random() - 0.5) * 9 : b.home.x * 1.25 + (Math.random() - 0.5) * 6;
    const z = close ? Math.max(-23, towards.z + (Math.random() - 0.5) * 9) : -33 + Math.random() * 5;
    b.v.x = (x - b.at.x) / time;
    b.v.z = (z - b.at.z) / time;
    if (close) this.onFall({ x, z }, time, b.size);
  }

  /** All of it, at once. */
  shatter() {
    this.pane.visible = this.cracks.visible = false;
    for (const b of this.blocks) {
      if (b.state === "gone" || b.state === "falling") continue;
      b.state = "falling";
      b.v.set(b.home.x * (0.7 + Math.random()), 14 + Math.random() * 16, 14 + Math.random() * 20);
      b.spin.set(Math.random() * 8 - 4, Math.random() * 8 - 4, Math.random() * 8 - 4);
    }
  }

  update(dt: number) {
    this.blocks.forEach((b, i) => {
      if (b.state === "falling") {
        b.at.addScaledVector(b.v, dt);
        b.v.y -= GRAVITY * dt;
        b.turn.x += b.spin.x * dt;
        b.turn.y += b.spin.y * dt;
        b.turn.z += b.spin.z * dt;
        if (b.at.y < b.size * 0.3 && b.v.y < 0) {
          b.state = "gone";
          this.onLand(b.at.clone().setY(0), b.size);
        }
      } else if (b.state === "growing") {
        b.grown = Math.min(1, b.grown + dt * 1.6);
        if (b.grown === 1) b.state = "held";
      }
      const s = b.state === "gone" ? 0 : b.size * b.grown;
      this.mesh.setMatrixAt(i, this.m.compose(b.at, this.q.setFromEuler(b.turn), this.s.set(s, s, s)));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
