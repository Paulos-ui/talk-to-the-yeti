import * as THREE from "three";
import { KEEPSAKES, type KeepsakeId } from "@/lib/yeti/keepsakes";
import { LEVELS, type Level } from "@/lib/yeti/levels";
import type { Face } from "@/lib/yeti/rules";
import { sounds } from "@/lib/sound/sound";
import { Cub } from "./cub";
import { Icicles, Marks, Puffs, Shouts, Wave } from "./effects";
import { chunk, Ice, iceMaterial } from "./ice";
import { makeKeepsake } from "./keepsakes";
import { Lofi } from "./lofi";
import { Scenery } from "./scenery";
import { disposeTree, drawn, join, paintMaterial, part } from "./toon";
import { GRAVITY, HIT_COSTS_SECONDS, inEarshot, JUMP_SPEED, keepInArena, pushOut, RUN_SPEED, scatter, waveHits } from "./valley";

export interface GameEvents {
  hold(id: KeepsakeId | null): void;
  earshot(near: boolean): void;
  clock(seconds: number): void;
  timeUp(): void;
  hurt(): void;
  attack(kind: Attack | null): void;
}
export type Attack = "slam" | "blow" | "icicles";
export type Scene = "title" | "playing" | "melted" | "frozen";

const SHADOW = 1536;
const START = { x: 0, z: 25 };

export class GameEngine {
  readonly input = { x: 0, y: 0 };
  /** Stops the clock and holds back new attacks. */
  clockRunning = false;
  /** Slows everything that can hurt you, while you are busy talking. */
  slow = false;
  shouting = false;

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(52, 1, 0.5, 700);
  private lofi = new Lofi();
  private cub = new Cub();
  private scenery: Scenery;
  private puffs = new Puffs();
  private shouts = new Shouts();
  private marks = new Marks();
  private wave = new Wave();
  private icicles = new Icicles();
  private ice: Ice;
  private keepsakes = (Object.keys(KEEPSAKES) as KeepsakeId[]).map((id, i) => makeKeepsake(id, i * 3.1 + 1));
  private chest = new THREE.Group();
  private lid = new THREE.Group();
  private coins: THREE.InstancedMesh;
  private tomb: THREE.Mesh;

  private mode: Scene = "title";
  private at = new THREE.Vector3(START.x, 0, START.z);
  private v = new THREE.Vector3();
  private facing = Math.PI;
  private onGround = true;
  private jumpWish = 0;
  private lastGround = 0;
  private tumble = 0;
  private safe = 0;
  private stepped = 0;
  private near = false;
  private level: Level = LEVELS[0];
  private left = this.level.seconds;
  private shownSeconds = this.left;
  private shake = 0;
  private wind = 0;
  private attack: { kind: Attack; age: number; side: 0 | 1; struck: boolean } | null = null;
  private rest = 9;
  private lastKind: Attack = "blow";
  private anger = 1;
  private endAge = 0;
  private time = 0;
  private slowness = 1;
  private lastFrame = 0;
  private frame = 0;
  private slowFrames = 0;
  private frames = 0;
  private quality = Math.min(1.25, typeof devicePixelRatio === "number" ? devicePixelRatio : 1);
  private look = new THREE.Vector3(0, 18, -44);
  private calm: boolean;
  private keys = new Set<string>();

  constructor(private canvas: HTMLCanvasElement, private on: GameEvents) {
    this.calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scenery = new Scenery(this.scene, SHADOW);
    this.ice = new Ice(
      (spot, time, size) => { if (this.mode === "playing") this.marks.put(spot, time, size * 0.85); },
      (spot, size) => {
        this.puffs.burst(spot, 9, 9, size * 0.2);
        this.bump(0.35);
        sounds.thud(0.5);
        this.strike(spot, size * 0.8);
      },
    );

    // The chest he has been frozen around.
    const wood = [part(new THREE.BoxGeometry(4, 2, 2.6), 0xa85a2e, { at: [0, 1, 0] }), ...[-1.4, 1.4].map((x) => part(new THREE.BoxGeometry(0.4, 2.1, 2.75), 0xf2b33d, { at: [x, 1, 0] }))];
    const top = new THREE.CylinderGeometry(1.32, 1.32, 4, 18, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2);
    this.lid.position.set(0, 2, -1.3);
    this.lid.add(drawn(join([part(top, 0xbd6a38, { at: [0, 0, 1.3] }), part(new THREE.BoxGeometry(0.8, 0.9, 0.3), 0xffd25e, { at: [0, 0.1, 2.65] })]), paintMaterial({ side: THREE.DoubleSide }), 0.08));
    this.chest.add(drawn(join(wood), paintMaterial(), 0.08), this.lid);
    this.chest.visible = false;
    this.coins = new THREE.InstancedMesh(part(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 16), 0xffc93d), paintMaterial(), 60);
    this.coins.frustumCulled = false;
    this.coins.visible = false;
    this.tomb = new THREE.Mesh(chunk(4), iceMaterial(0x8fdcf5, 0.42));
    this.tomb.visible = false;
    this.tomb.renderOrder = 6;

    this.scene.add(
      this.lofi.root, this.cub.root, this.ice.root, this.puffs.root, this.shouts.root, this.marks.root,
      this.wave.root, this.icicles.root, this.chest, this.coins, this.tomb, ...this.keepsakes.map((k) => k.object),
    );
    this.reset("title");
    this.placeCamera(1);
    addEventListener("keydown", this.keyDown);
    addEventListener("keyup", this.keyUp);
    addEventListener("blur", this.letGo);
    this.frame = requestAnimationFrame(this.tick);
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    removeEventListener("keydown", this.keyDown);
    removeEventListener("keyup", this.keyUp);
    removeEventListener("blur", this.letGo);
    disposeTree(this.scene);
    this.renderer.dispose();
  }

  // What the game tells the world.

  reset(mode: Scene, level: Level = LEVELS[0]) {
    this.mode = mode;
    this.level = level;
    if (mode === "title") this.at.set(7, 0, 14);
    else this.at.set(START.x, 0, START.z);
    this.v.set(0, 0, 0);
    this.facing = Math.PI;
    this.tumble = this.safe = this.wind = this.shake = this.endAge = 0;
    this.left = this.shownSeconds = level.seconds;
    this.attack = null;
    this.rest = 9;
    this.anger = 1;
    this.clockRunning = this.slow = this.shouting = false;
    this.near = false;
    this.chest.visible = this.coins.visible = this.tomb.visible = false;
    this.cub.root.visible = true;
    this.lofi.reset();
    this.ice.reset();
    this.marks.clear();
    this.icicles.clear();
    this.wave.stop();
    this.scenery.reset();
    const places = scatter(this.keepsakes.length, Math.random);
    this.keepsakes.forEach((k, i) => {
      k.at = places[i]!;
      k.frozen = k.shell.visible = true;
      k.held = false;
      k.wait = 0;
      if (k.object.parent !== this.scene) this.scene.add(k.object);
      k.object.scale.setScalar(1);
      k.object.rotation.set(0, i, 0);
    });
    this.on.hold(null);
    this.on.earshot(false);
    this.on.clock(level.seconds);
  }

  setFace(face: Face) {
    this.lofi.setFace(face);
    this.anger = face === "offended" ? 1.35 : face === "touched" ? 0.55 : face === "amused" ? 0.8 : 1;
  }
  setJaw(open: number) { this.lofi.setJaw(open); }
  setThinking(on: boolean) { this.lofi.thinking = on; }

  /** Your words leave your mouth. */
  shout(strength = 1) {
    const from = this.at.clone().setY(this.at.y + 2.4);
    for (let i = 0; i < 4; i++) this.shouts.send(from, this.lofi.mouth(), strength, i * 0.17);
    sounds.shout();
  }

  setWarmth(warmth: number, rose: boolean) {
    this.ice.setWarmth(warmth, this.at);
    if (rose) {
      this.lofi.startle();
      this.bump(0.5);
    }
  }

  end(how: "melted" | "frozen") {
    this.mode = how;
    this.endAge = 0;
    this.clockRunning = this.slow = this.shouting = false;
    this.attack = null;
    this.wind = this.lofi.puff = this.lofi.raise[0] = this.lofi.raise[1] = 0;
    this.lofi.thinking = false;
    this.marks.clear();
    this.icicles.clear();
    this.wave.stop();
    this.on.attack(null);
    this.scenery.outcome = how;
    this.v.set(0, this.v.y, 0);
    this.facing = Math.PI;
    if (how === "melted") {
      this.ice.shatter();
      this.lofi.isFree = true;
      this.bump(1.4);
    } else this.ice.setWarmth(10, this.at);
  }

  jump() { this.jumpWish = 0.14; }

  /** A copy of the picture on screen right now. */
  snapshot(): HTMLCanvasElement {
    this.renderer.render(this.scene, this.camera);
    const copy = document.createElement("canvas");
    copy.width = this.canvas.width;
    copy.height = this.canvas.height;
    copy.getContext("2d")!.drawImage(this.canvas, 0, 0);
    return copy;
  }

  /** Runs the world by hand, for checks. */
  advance(seconds: number) {
    for (let t = 0; t < seconds; t += 1 / 60) this.step(1 / 60);
    this.renderer.render(this.scene, this.camera);
  }

  /** What a check needs to know about the world. */
  peek() {
    const { calls, triangles } = this.renderer.info.render;
    return {
      mode: this.mode, at: this.at.toArray(), left: this.left, near: this.near, attack: this.attack?.kind ?? null, quality: this.quality, calls, triangles,
      held: this.keepsakes.find((k) => k.held)?.id ?? null, keepsakes: this.keepsakes.map((k) => ({ id: k.id, ...k.at })),
    };
  }

  put(x: number, z: number) { this.at.set(x, 0, z); }

  // Keys. The page handles talking, this handles moving.

  private keyDown = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).closest?.("textarea, input")) return;
    const onButton = (e.target as HTMLElement).closest?.("button, a");
    if (e.code === "Space" && !onButton && this.mode === "playing") {
      e.preventDefault();
      if (!e.repeat) this.jump();
    }
    if (e.code.startsWith("Arrow") && this.mode === "playing") e.preventDefault();
    this.keys.add(e.code);
  };
  private keyUp = (e: KeyboardEvent) => this.keys.delete(e.code);
  letGo = () => { this.keys.clear(); this.input.x = this.input.y = 0; };

  private wish(): THREE.Vector2 {
    const k = (...codes: string[]) => (codes.some((c) => this.keys.has(c)) ? 1 : 0);
    const w = new THREE.Vector2(k("KeyD", "ArrowRight") - k("KeyA", "ArrowLeft") + this.input.x, k("KeyW", "ArrowUp") - k("KeyS", "ArrowDown") + this.input.y);
    if (!Number.isFinite(w.lengthSq())) return w.set(0, 0);
    return w.length() > 1 ? w.normalize() : w;
  }

  // The world.

  private tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick);
    const passed = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    if (passed <= 0 || passed > 1) return;
    this.fitQuality(passed);
    this.step(Math.min(0.05, passed));
    this.renderer.render(this.scene, this.camera);
  };

  /** Drops the resolution, then the shadows, if this machine can't keep up. */
  private fitQuality(passed: number) {
    // The first frames are always slow while the materials are prepared.
    if (this.time < 3) return;
    this.frames++;
    if (passed > 0.024) this.slowFrames++;
    if (this.frames < 50) return;
    if (this.slowFrames > 28) {
      if (this.quality > 0.62) this.quality = Math.max(0.6, this.quality - 0.2);
      else if (this.scenery.sun.castShadow) this.scenery.sun.castShadow = false;
    }
    this.frames = this.slowFrames = 0;
  }

  private bump(amount: number) { this.shake = Math.min(1.6, this.shake + amount); }

  private step(dt: number) {
    this.time += dt;
    this.slowness += ((this.slow ? 0.25 : 1) - this.slowness) * (1 - Math.exp(-dt * 10));
    const danger = dt * this.slowness;
    if (this.mode === "playing") {
      this.move(dt);
      this.collect(dt);
      this.fight(danger);
      this.runClock(danger);
    } else if (this.mode !== "title") this.finish(dt);

    this.ice.update(danger);
    this.icicles.update(danger, (spot) => {
      this.puffs.burst(spot, 7, 7, 0.5);
      sounds.thud(0.25);
      this.strike(spot, 1.7);
    });
    this.marks.update(danger);
    this.puffs.update(dt);
    this.shouts.update(dt);
    this.lofi.update(dt, this.at);
    this.cub.root.position.copy(this.at);
    this.cub.root.rotation.y = this.facing;
    this.cub.update(dt, {
      speed: Math.hypot(this.v.x, this.v.z), air: !this.onGround, rising: this.v.y, tumble: this.tumble,
      holding: this.keepsakes.some((k) => k.held), shouting: this.shouting,
    });
    for (const k of this.keepsakes) {
      if (k.held) continue;
      k.object.position.set(k.at.x, k.frozen ? 1.15 : 1.25 + Math.sin(this.time * 2.6 + k.at.x) * 0.2, k.at.z);
      if (!k.frozen) k.object.rotation.y += dt * 1.4;
    }
    this.scenery.dusk = 1 - this.left / this.level.seconds;
    this.placeCamera(dt);
    this.scenery.update(dt, this.at, this.camera.position, this.wind);
  }

  private move(dt: number) {
    this.tumble = Math.max(0, this.tumble - dt * 1.35);
    this.safe = Math.max(0, this.safe - dt);
    this.jumpWish = Math.max(0, this.jumpWish - dt);
    const w = this.tumble > 0.25 ? new THREE.Vector2() : this.wish();
    // Forward is always towards him, so there is no camera to steer.
    const ahead = new THREE.Vector3(-this.at.x, 0, -44 - this.at.z).normalize();
    const right = new THREE.Vector3(-ahead.z, 0, ahead.x);
    const goal = ahead.multiplyScalar(w.y).add(right.multiplyScalar(w.x)).multiplyScalar(RUN_SPEED);
    const grip = 1 - Math.exp(-dt * (this.onGround ? (w.lengthSq() > 0 ? 13 : 10) : 4.5));
    this.v.x += (goal.x - this.v.x) * grip;
    this.v.z += (goal.z - this.v.z) * grip;
    if (w.lengthSq() > 0.02) {
      const want = Math.atan2(goal.x, goal.z);
      this.facing += Math.atan2(Math.sin(want - this.facing), Math.cos(want - this.facing)) * (1 - Math.exp(-dt * 14));
    } else if (this.shouting) {
      const want = Math.atan2(-this.at.x, -44 - this.at.z);
      this.facing += Math.atan2(Math.sin(want - this.facing), Math.cos(want - this.facing)) * (1 - Math.exp(-dt * 10));
    }

    this.lastGround = this.onGround ? 0 : this.lastGround + dt;
    if (this.jumpWish > 0 && this.lastGround < 0.09 && this.v.y <= 0.01 && this.tumble < 0.25) {
      this.v.y = JUMP_SPEED;
      this.onGround = false;
      this.jumpWish = 0;
      this.lastGround = 1;
      sounds.hop();
      this.puffs.burst(this.at, 5, 3, 0.25);
    }
    const falling = this.v.y;
    this.v.y -= GRAVITY * dt;
    const p = keepInArena({ x: this.at.x + this.v.x * dt, z: this.at.z + (this.v.z + this.wind * 9.5) * dt });
    const clear = this.scenery.rocks.reduce((spot, rock) => (this.at.y < 1.6 ? pushOut(spot, rock, 0.75) : spot), p);
    this.at.set(clear.x, this.at.y + this.v.y * dt, clear.z);
    if (this.at.y <= 0) {
      if (!this.onGround) {
        this.cub.land(-falling * 0.022);
        this.puffs.burst(this.at, 6, 3.5, 0.28);
        sounds.step(0.7);
      }
      this.at.y = this.v.y = 0;
      this.onGround = true;
    }
    const speed = Math.hypot(this.v.x, this.v.z);
    this.stepped += speed * dt;
    if (this.onGround && this.stepped > 2.3 && speed > 3) {
      this.stepped = 0;
      this.puffs.burst(this.at, 2, 1.8, 0.2);
      sounds.step(0.3);
    }
    const near = inEarshot(this.at);
    if (near !== this.near) this.on.earshot((this.near = near));
  }

  private collect(dt: number) {
    for (const k of this.keepsakes) {
      k.wait = Math.max(0, k.wait - dt);
      if (k.held || k.wait > 0 || this.tumble > 0) continue;
      if (Math.hypot(k.at.x - this.at.x, k.at.z - this.at.z) > (k.frozen ? 2.3 : 1.9)) continue;
      if (k.frozen) {
        k.frozen = k.shell.visible = false;
        this.puffs.burst(new THREE.Vector3(k.at.x, 0.8, k.at.z), 12, 7, 0.3);
        this.bump(0.25);
        sounds.crack(0.2);
      }
      this.drop();
      k.held = true;
      this.cub.carry.add(k.object);
      k.object.position.set(0, 0, 0);
      k.object.rotation.set(0, 0, 0);
      k.object.scale.setScalar(0.92);
      sounds.pick();
      this.on.hold(k.id);
      return;
    }
  }

  /** Puts down whatever you are carrying, a step behind you. */
  private drop() {
    const k = this.keepsakes.find((x) => x.held);
    if (!k) return;
    k.held = false;
    k.wait = 1.4;
    this.scene.add(k.object);
    k.object.scale.setScalar(1);
    k.at = keepInArena({ x: this.at.x - Math.sin(this.facing) * 2.6, z: this.at.z - Math.cos(this.facing) * 2.6 });
    this.on.hold(null);
  }

  /** Something landed. If you were under it, you go flying. */
  private strike(spot: THREE.Vector3, reach: number) {
    if (this.mode !== "playing" || this.at.y > 3) return;
    if (Math.hypot(spot.x - this.at.x, spot.z - this.at.z) < reach + 0.5) this.hurt(spot);
  }

  private hurt(from: THREE.Vector3) {
    if (this.safe > 0) return;
    const away = new THREE.Vector3(this.at.x - from.x, 0, this.at.z - from.z);
    if (away.lengthSq() < 0.01) away.set(0, 0, 1);
    away.normalize();
    this.drop();
    this.v.set(away.x * 15, 9, away.z * 15);
    this.onGround = false;
    this.tumble = 1;
    this.safe = 2.2;
    this.left = Math.max(0.01, this.left - HIT_COSTS_SECONDS);
    this.bump(0.9);
    this.puffs.burst(this.at, 14, 9, 0.35);
    sounds.ouch();
    this.on.hurt();
  }

  private fight(dt: number) {
    const before = this.wave.radius;
    this.wave.update(dt);
    if (this.wave.live) {
      const d = Math.hypot(this.at.x - this.wave.at.x, this.at.z - this.wave.at.z);
      if (this.at.z > this.wave.at.z && waveHits(before, this.wave.radius, d, this.at.y)) this.hurt(this.wave.at);
    }
    if (!this.attack) {
      if (this.slow || !this.clockRunning) return;
      this.rest -= dt * this.anger * this.level.pace;
      if (this.rest > 0) return;
      const kinds = (["slam", "blow", "icicles"] as Attack[]).filter((k) => k !== this.lastKind);
      const kind = kinds[Math.floor(Math.random() * kinds.length)]!;
      this.lastKind = kind;
      this.attack = { kind, age: 0, side: this.at.x > 0 ? 1 : 0, struck: false };
      this.on.attack(kind);
      if (kind === "icicles") {
        for (let i = 0; i < this.level.icicles; i++) {
          const lead = i === 0 ? 0.5 : 0;
          const spot = keepInArena({
            x: this.at.x + this.v.x * lead + (i ? (Math.random() - 0.5) * 17 : 0),
            z: this.at.z + this.v.z * lead + (i ? (Math.random() - 0.5) * 17 : 0),
          });
          const wait = 1.15 + i * 0.22;
          this.marks.put(spot, wait, 1.9);
          this.icicles.drop(spot, wait);
        }
        sounds.chime();
      }
      if (kind === "slam") sounds.grumble();
      if (kind === "blow") sounds.breathIn();
      return;
    }

    const a = this.attack;
    a.age += dt;
    let over = false;
    if (a.kind === "slam") {
      // Up slowly, held for a beat, down fast.
      const up = a.age < 0.95 ? THREE.MathUtils.smoothstep(a.age, 0, 0.7) : Math.max(0, 1 - ((a.age - 0.95) / 0.13) ** 2);
      this.lofi.raise[a.side] = up;
      if (!a.struck && a.age > 1.08) {
        a.struck = true;
        const fist = this.lofi.fist(a.side);
        this.wave.start(fist);
        this.puffs.burst(fist, 22, 15, 1.1);
        this.bump(1);
        sounds.thud(1);
      }
      over = a.age > 1.7;
    } else if (a.kind === "blow") {
      this.lofi.puff = THREE.MathUtils.smoothstep(a.age, 0.5, 0.95) * (1 - THREE.MathUtils.smoothstep(a.age, 2.7, 3.1));
      this.wind = this.lofi.puff;
      if (!a.struck && a.age > 0.6) {
        a.struck = true;
        sounds.gust();
      }
      over = a.age > 3.2;
    } else over = a.age > 1.6 + this.level.icicles * 0.19;
    if (over) {
      this.lofi.raise[a.side] = this.lofi.puff = this.wind = 0;
      this.attack = null;
      this.rest = 3.4 + Math.random() * 2.6;
      this.on.attack(null);
    }
  }

  private runClock(dt: number) {
    if (this.clockRunning) this.left = Math.max(0, this.left - dt);
    const whole = Math.ceil(this.left);
    if (whole !== this.shownSeconds) this.on.clock((this.shownSeconds = whole));
    if (this.left <= 0 && this.clockRunning) {
      this.clockRunning = false;
      this.on.timeUp();
    }
  }

  private finish(dt: number) {
    this.endAge += dt;
    this.at.y = Math.max(0, this.at.y + this.v.y * dt);
    this.v.y = this.at.y > 0 ? this.v.y - GRAVITY * dt : 0;
    this.onGround = this.at.y === 0;
    this.tumble = Math.max(0, this.tumble - dt * 1.35);
    const t = this.endAge;
    if (this.mode === "frozen") {
      // You join the others.
      this.tomb.visible = t > 0.7;
      const s = THREE.MathUtils.smoothstep(t, 0.7, 1.15);
      this.tomb.position.set(this.at.x, 1.7, this.at.z);
      this.tomb.scale.set(2.2 * s, 2.7 * s, 2.2 * s);
      return;
    }
    if (this.onGround && t > 1.4) {
      this.v.y = 9;
      this.at.y = 0.01;
      this.cub.land(0.18);
    }
    this.chest.visible = t > 1.1;
    const spot = new THREE.Vector3(this.at.x * 0.8 + 4.6, 0, this.at.z - 7);
    const drop = Math.min(1, Math.max(0, (t - 1.1) / 0.55));
    this.chest.position.set(spot.x, (1 - drop * drop) * 26, spot.z);
    this.chest.rotation.y = -0.35;
    if (drop === 1 && !this.coins.visible) {
      this.coins.visible = true;
      this.puffs.burst(spot, 20, 11, 0.6);
      this.bump(0.7);
      sounds.thud(0.8);
      sounds.coins();
    }
    this.lid.rotation.x = -1.9 * THREE.MathUtils.smoothstep(t, 1.75, 2.1);
    const m = new THREE.Matrix4();
    for (let i = 0; i < 60; i++) {
      const age = Math.max(0, t - 1.85 - i * 0.03);
      const [a, out] = [i * 2.4, 2 + (i % 7) * 0.75];
      const y = Math.max(0.1, 2.2 + (13 + (i % 5)) * age - 15 * age * age);
      const flight = Math.min(age, 1.05);
      const landed = y === 0.1;
      m.compose(
        new THREE.Vector3(spot.x + Math.cos(a) * out * flight, age ? y : 1.4, spot.z + Math.sin(a) * out * flight),
        new THREE.Quaternion().setFromEuler(landed ? new THREE.Euler(0.1, i, 0.12) : new THREE.Euler(age * 9 + i, i, age * 7)),
        new THREE.Vector3(1, 1, 1),
      );
      this.coins.setMatrixAt(i, m);
    }
    this.coins.instanceMatrix.needsUpdate = true;
  }

  private placeCamera(dt: number) {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    const size = this.renderer.getSize(new THREE.Vector2());
    if (size.x !== w || size.y !== h || this.renderer.getPixelRatio() !== this.quality) {
      this.renderer.setPixelRatio(this.quality);
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
    }
    const tall = w / h < 0.8;
    const back = new THREE.Vector3(this.at.x, 0, this.at.z + 44).normalize();
    const goal = new THREE.Vector3();
    const look = new THREE.Vector3();
    let speed = 7;
    let close = 0;
    if (this.mode === "title") {
      const sway = this.calm ? 0 : Math.sin(this.time * 0.25) * 2.4;
      goal.set((tall ? 0 : -3) + sway, 3.4, tall ? 38 : 30);
      look.set(tall ? 0 : -9, tall ? 11 : 16, -44);
      speed = 4;
    } else if (this.mode === "playing") {
      // The closer you get, the more the camera drops, widens and looks up at him.
      close = THREE.MathUtils.smoothstep(-this.at.z, -21, 14);
      const far = (tall ? 14.5 : 12.5) + close * 2.5;
      const high = 5.6 - close * 1.2 + this.at.y * 0.35;
      goal.copy(this.at).addScaledVector(back, far).setY(high);
      const tilt = THREE.MathUtils.degToRad(tall ? -5 + close * 10 : -1 + close * 9.5);
      look.copy(goal).addScaledVector(back, -40 * Math.cos(tilt)).setY(high + 40 * Math.sin(tilt));
    } else {
      const turn = this.calm ? 0 : Math.sin(this.endAge * 0.3) * 0.12;
      const won = this.mode === "melted";
      const tilt = THREE.MathUtils.degToRad(won && !tall ? 9 : tall ? 1 : 5);
      goal.copy(this.at).addScaledVector(back, tall ? 26 : won ? 19 : 14).add(new THREE.Vector3(turn * 26, 5, 0));
      look.copy(goal).addScaledVector(back, -40 * Math.cos(tilt)).setY(5 + 40 * Math.sin(tilt));
      close = 1;
      speed = 1.8;
    }
    const ease = 1 - Math.exp(-dt * speed);
    this.camera.position.lerp(goal, dt >= 1 ? 1 : ease);
    this.look.lerp(look, dt >= 1 ? 1 : ease);
    this.camera.lookAt(this.look);
    this.shake *= Math.exp(-dt * 5);
    if (!this.calm && this.shake > 0.01) {
      const s = this.shake * this.shake * 0.022;
      this.camera.rotateX(Math.sin(this.time * 61) * s);
      this.camera.rotateY(Math.sin(this.time * 47 + 1) * s);
      this.camera.rotateZ(Math.sin(this.time * 53 + 2) * s);
    }
    const fov = (tall ? 66 : 52) + close * 8;
    const wide = this.calm ? fov : fov + Math.min(4, Math.hypot(this.v.x, this.v.z) * 0.28);
    this.camera.fov += (wide - this.camera.fov) * Math.min(1, dt * 5);
    this.camera.updateProjectionMatrix();
  }
}
