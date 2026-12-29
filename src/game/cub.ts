import * as THREE from "three";
import { drawn, fur, horn, join, paintMaterial, part } from "./toon";
import { seeded } from "./valley";

const SKIN = 0x7f8fe0;
const SCARF = 0xff6a3d;

export interface CubPose { speed: number; air: boolean; rising: number; tumble: number; holding: boolean; shouting: boolean }

/** You: a yeti about as tall as one of his fingers. */
export class Cub {
  readonly root = new THREE.Group();
  readonly carry = new THREE.Group();
  private body = new THREE.Group();
  private legs: THREE.Object3D[];
  private arms: THREE.Object3D[];
  private tails: THREE.Object3D[];
  private mouth: THREE.Mesh;
  private stride = 0;
  private squash = 0;
  private time = 0;

  constructor() {
    const random = seeded(5);
    const paint = paintMaterial();
    this.root.add(this.body);
    this.body.add(new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12).scale(0.72, 0.86, 0.64).translate(0, 1.15, 0), new THREE.MeshToonMaterial({ color: 0xdde6ff })));
    this.body.add(fur({
      radii: [0.78, 0.95, 0.7], centre: [0, 1.18, 0], count: 300, size: 0.21, random, colors: [0xffffff, 0xe2eaff], ink: 0.017, droop: 1.3, shadow: true,
      skip: (x, y, z) => z > 0.4 && y > 0 && y < 0.8 && Math.abs(x) < 0.62,
    }));
    this.body.add(drawn(join([
      part(new THREE.SphereGeometry(1, 20, 14), SKIN, { size: [0.52, 0.48, 0.3], at: [0, 1.52, 0.44] }),
      ...[-0.21, 0.21].flatMap((x) => [
        part(new THREE.SphereGeometry(0.15, 12, 10), 0xffffff, { at: [x, 1.6, 0.68], size: [1, 1.15, 0.6] }),
        part(new THREE.SphereGeometry(0.08, 10, 8), 0x141a3d, { at: [x, 1.6, 0.765], size: [1, 1.15, 0.5] }),
      ]),
      part(new THREE.SphereGeometry(0.075, 8, 6), 0x3d4796, { at: [0, 1.46, 0.77] }),
    ]), paint, 0.025));
    this.mouth = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), new THREE.MeshBasicMaterial({ color: 0x5b1f3f }));
    this.mouth.position.set(0, 1.27, 0.69);
    this.body.add(this.mouth);
    this.body.add(drawn(join([-1, 1].map((s) => part(horn([[s * 0.4, 1.95, 0], [s * 0.62, 2.1, 0], [s * 0.68, 2.4, 0.05]], 0.13, 0.02), 0xf3dfa6))), paint, 0.03));
    this.body.add(drawn(part(new THREE.TorusGeometry(0.66, 0.17, 10, 22), SCARF, { at: [0, 0.98, 0.03], turn: [Math.PI / 2 - 0.1, 0, 0], size: [1.08, 1, 1] }), paint, 0.035));
    this.tails = [-0.14, 0.16].map((x, i) => {
      const tail = new THREE.Group();
      tail.position.set(x, 1, -0.68);
      tail.add(drawn(part(new THREE.BoxGeometry(0.26, 0.07, 1.05 - i * 0.2), i ? 0xe5532a : SCARF, { at: [0, 0, -0.5 + i * 0.1] }), paint, 0.03));
      this.body.add(tail);
      return tail;
    });
    const limb = (x: number, y: number, long: number) => {
      const joint = new THREE.Group();
      joint.position.set(x, y, 0);
      joint.add(drawn(join([
        part(new THREE.CapsuleGeometry(0.17, long, 5, 10), 0xffffff, { at: [0, -long / 2, 0] }),
        part(new THREE.SphereGeometry(0.21, 12, 8), SKIN, { at: [0, -long - 0.06, 0.05], size: [1, 0.8, 1.25] }),
      ]), paint, 0.03));
      this.body.add(joint);
      return joint;
    };
    this.legs = [limb(-0.32, 0.5, 0.25), limb(0.32, 0.5, 0.25)];
    this.arms = [limb(-0.74, 1.3, 0.36), limb(0.74, 1.3, 0.36)];
    this.carry.position.set(0, 2.75, 0.1);
    this.body.add(this.carry);
    this.root.scale.setScalar(1.25);
  }

  land(hard: number) { this.squash = Math.min(0.4, hard); }

  update(dt: number, s: CubPose) {
    this.time += dt;
    const run = Math.min(1, s.speed / 11);
    this.stride += dt * s.speed * 1.35;
    this.squash *= Math.exp(-dt * 11);
    const swing = Math.sin(this.stride);
    const stretch = s.air ? Math.max(-0.12, Math.min(0.16, s.rising * 0.012)) : -this.squash;
    this.body.scale.set(1 - stretch * 0.6, 1 + stretch, 1 - stretch * 0.6);
    this.body.position.y = s.air ? 0 : Math.abs(swing) * 0.16 * run + Math.sin(this.time * 2.4) * 0.015;
    // A hit sends you head over heels, once.
    this.body.rotation.x = s.tumble > 0 ? (1 - s.tumble) * -Math.PI * 2 : run * 0.2 - (s.shouting ? 0.32 : 0);
    this.body.rotation.z = swing * 0.05 * run;
    this.legs[0]!.rotation.x = s.air ? 0.7 : swing * 1.05 * run;
    this.legs[1]!.rotation.x = s.air ? -0.5 : -swing * 1.05 * run;
    const up = s.holding ? -2.75 : s.shouting ? -2.2 : s.air ? -1.5 : 0;
    const ease = 1 - Math.exp(-dt * 18);
    this.arms.forEach((arm, i) => {
      const x = up || (i ? swing : -swing) * 1.1 * run;
      const z = (i ? 1 : -1) * (s.holding ? 0.25 : s.shouting ? -0.55 : s.air ? 0.82 : 0.32);
      arm.rotation.x += (x - arm.rotation.x) * ease;
      arm.rotation.z += (z - arm.rotation.z) * ease;
    });
    this.tails.forEach((t, i) => {
      const flap = Math.sin(this.time * (7 + run * 5) + i * 1.7) * (0.12 + run * 0.16);
      t.rotation.x = -1.05 + run * 0.95 - (s.air ? s.rising * 0.03 : 0) + flap;
      t.rotation.y = (i ? -0.2 : 0.2) + flap * 0.6;
    });
    this.mouth.scale.set(1, s.shouting ? 1.25 + Math.sin(this.time * 28) * 0.25 : 0.42, 0.6);
  }
}
