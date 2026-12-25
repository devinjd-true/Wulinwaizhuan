/**
 * Rig.tsx —— 2.9 头身国风多关节程序化角色（三渲二 Toon + 反向外壳描边 + Canvas 五官表情）
 * 关节：hips / spine / chest / neck / head / 发髻头饰 / 衣领 / 8 片飘动衣摆 / 大臂-小臂-手 / 大腿-小腿-脚 / 专属道具
 * 本地坐标：+Z 为角色正前方。
 */
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { AnimRef } from '../game/runtime';
import { R } from '../game/runtime';
import { toon, outlineMat } from '../game/materials';
import { faceTex, fanTex, type Expr } from '../game/canvasArt';
import type { CharSpec } from './specs';

type V3 = [number, number, number];

interface Joints {
  root: THREE.Group;
  body: THREE.Group; // 整体偏移（翻滚/倒地）
  hips: THREE.Group;
  spine: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  elbowL: THREE.Group;
  elbowR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  kneeL: THREE.Group;
  kneeR: THREE.Group;
  flaps: { g: THREE.Group; ang: number }[];
  swing: { g: THREE.Group; base: number; amp: number; lag: number; axis: 'x' | 'z'; cur: number }[];
  faceMat: THREE.MeshLambertMaterial;
  propR: THREE.Group;
  propL: THREE.Group;
  aura?: THREE.Mesh;
  spec: CharSpec;
  lastExpr: Expr | '';
}

const capsuleCache = new Map<string, THREE.CapsuleGeometry>();
function capsule(r: number, len: number) {
  const k = `${r}_${len}`;
  let g = capsuleCache.get(k);
  if (!g) {
    g = new THREE.CapsuleGeometry(r, len, 4, 12);
    capsuleCache.set(k, g);
  }
  return g;
}

/** 网格 + 反向外壳描边 */
function part(geo: THREE.BufferGeometry, mat: THREE.Material, pos: V3 = [0, 0, 0], outline = 1.06, rot?: V3, scale?: V3) {
  const g = new THREE.Group();
  g.position.set(...pos);
  if (rot) g.rotation.set(...rot);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  if (scale) m.scale.set(...scale);
  g.add(m);
  if (outline > 0) {
    const o = new THREE.Mesh(geo, outlineMat);
    const s = scale ?? [1, 1, 1];
    o.scale.set(s[0] * outline, s[1] * outline, s[2] * outline);
    g.add(o);
  }
  return g;
}

function pivot(parent: THREE.Object3D, pos: V3) {
  const g = new THREE.Group();
  g.position.set(...pos);
  parent.add(g);
  return g;
}

const sphere = (r: number, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h);

export function buildRig(spec: CharSpec): Joints {
  const root = new THREE.Group();
  const body = pivot(root, [0, 0, 0]);
  const S = (c: string, rim?: number) => toon(c, { rim });

  const hipsY = 0.62;
  const hips = pivot(body, [0, hipsY, 0]);

  // ---------- 腿 ----------
  const mkLeg = (side: number) => {
    const leg = pivot(hips, [side * 0.1, -0.02, 0]);
    leg.add(part(capsule(0.072, 0.2), S(spec.robeDark), [0, -0.15, 0]));
    const knee = pivot(leg, [0, -0.3, 0]);
    knee.add(part(capsule(0.06, 0.18), S(spec.robeDark), [0, -0.12, 0]));
    // 绑腿 + 布鞋
    knee.add(part(new THREE.CylinderGeometry(0.066, 0.062, 0.1, 12), S(spec.trim), [0, -0.2, 0], 1.04));
    knee.add(part(new THREE.BoxGeometry(0.11, 0.07, 0.2), S(spec.shoes), [0, -0.27, 0.035], 1.06));
    return { leg, knee };
  };
  const L = mkLeg(1);
  const Rr = mkLeg(-1);

  // ---------- 躯干 ----------
  const spine = pivot(hips, [0, 0.02, 0]);
  const torsoW = spec.id === 'gongsun' ? 1.12 : spec.id === 'guo' || spec.id === 'tong' ? 0.92 : 1;
  spine.add(part(capsule(0.165, 0.2), S(spec.robe), [0, 0.2, 0], 1.05, undefined, [torsoW, 1, 0.82]));
  // 腰带
  spine.add(part(new THREE.CylinderGeometry(0.168 * torsoW + 0.01, 0.17 * torsoW + 0.01, 0.075, 18), S(spec.sash), [0, 0.07, 0], 1.04, undefined, [1, 1, 0.84]));
  // 交领：白色内领 + 外衣滚边（V 字）
  const collar = new THREE.Group();
  collar.position.set(0, 0.33, 0.115);
  spine.add(collar);
  for (const s of [-1, 1]) {
    collar.add(part(new THREE.BoxGeometry(0.05, 0.22, 0.02), S(spec.inner), [s * 0.035, 0.0, 0.0], 1.0, [0, 0, s * 0.55]));
    collar.add(part(new THREE.BoxGeometry(0.04, 0.26, 0.022), S(spec.trim), [s * 0.07, -0.01, 0.004], 1.0, [0, 0, s * 0.55]));
  }
  spine.add(part(new THREE.CylinderGeometry(0.075, 0.1, 0.07, 14), S(spec.inner), [0, 0.43, 0], 1.04)); // 立领
  if (spec.id === 'guo') {
    // 郭芙蓉浅色滚边立领 + 胸前滚边
    spine.add(part(new THREE.TorusGeometry(0.09, 0.018, 8, 20), S(spec.trim), [0, 0.44, 0], 0, [Math.PI / 2, 0, 0]));
  }
  if (spec.id === 'tong') {
    // 佟湘玉大襟斜襟金线绣花
    spine.add(part(new THREE.BoxGeometry(0.035, 0.3, 0.02), S(spec.trim), [0.05, 0.22, 0.135], 0, [0, 0, -0.5]));
    for (let i = 0; i < 4; i++) spine.add(part(sphere(0.018, 8, 6), toon('#f2c45a', { emissive: '#a06a10', ei: 0.3 }), [-0.06 + i * 0.03, 0.1 + i * 0.07, 0.14], 0));
  }

  // ---------- 衣摆（8 片，独立摆动） ----------
  const flaps: Joints['flaps'] = [];
  const hemLen = spec.hem;
  const flapW = spec.id === 'gongsun' ? 0.2 : 0.15;
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const holder = pivot(spine, [0, 0.04, 0]);
    holder.rotation.y = ang;
    const fl = pivot(holder, [0, 0, 0.16 * torsoW]);
    const isFront = i === 0;
    const m = part(new THREE.BoxGeometry(flapW, hemLen, 0.025), S(i % 2 ? spec.robe : spec.robeDark === spec.robe ? spec.robe : spec.robe), [0, -hemLen / 2, 0], 1.05);
    fl.add(m);
    // 下摆滚边
    fl.add(part(new THREE.BoxGeometry(flapW, 0.035, 0.03), S(spec.trim), [0, -hemLen + 0.015, 0], 0));
    if (isFront && spec.id === 'bai') fl.add(part(new THREE.BoxGeometry(0.12, 0.16, 0.03), S('#e9e3d6'), [0, -0.08, 0.01], 0)); // 跑堂围裙
    flaps.push({ g: fl, ang });
  }

  // ---------- 手臂 ----------
  const mkArm = (side: number) => {
    const arm = pivot(spine, [side * 0.2 * torsoW, 0.36, 0]);
    arm.add(part(sphere(0.072), S(spec.robe), [0, 0, 0], 1.05));
    arm.add(part(capsule(0.058, 0.14), S(spec.robe), [0, -0.12, 0]));
    const elbow = pivot(arm, [0, -0.23, 0]);
    // 袖口外扩（长袍宽袖）
    elbow.add(part(new THREE.CylinderGeometry(0.06, 0.06 + spec.sleeve * 0.7, 0.17, 12, 1, true), S(spec.robe), [0, -0.08, 0], 1.04));
    elbow.add(part(new THREE.CylinderGeometry(0.062 + spec.sleeve * 0.7, 0.064 + spec.sleeve * 0.72, 0.025, 12), S(spec.trim), [0, -0.17, 0], 0));
    elbow.add(part(sphere(0.048), S(spec.skin), [0, -0.21, 0], 1.08));
    const prop = pivot(elbow, [0, -0.23, 0.0]);
    return { arm, elbow, prop };
  };
  const AL = mkArm(1);
  const AR = mkArm(-1);

  if (spec.acc.includes('wrist')) {
    for (const e of [AL.elbow, AR.elbow]) e.add(part(new THREE.CylinderGeometry(0.066, 0.066, 0.09, 12), S('#3a1612'), [0, -0.13, 0], 1.04));
  }

  // ---------- 头 ----------
  const neck = pivot(spine, [0, 0.44, 0]);
  neck.add(part(new THREE.CylinderGeometry(0.05, 0.055, 0.08, 10), S(spec.skin), [0, 0.02, 0], 0));
  const head = pivot(neck, [0, 0.27, 0.01]);
  const HR = 0.28;
  head.add(part(sphere(HR, 28, 20), S(spec.skin, 0.25), [0, 0, 0], 1.035, undefined, [1, 0.97, 0.96]));
  for (const s of [-1, 1]) head.add(part(sphere(0.05, 10, 8), S(spec.skin), [s * HR * 0.97, -0.02, 0], 0, undefined, [0.5, 1, 0.8]));
  const faceMat = new THREE.MeshLambertMaterial({ map: faceTex(spec.face, 'normal'), transparent: true, alphaTest: 0.04, depthWrite: false });
  const faceGeo = new THREE.SphereGeometry(HR * 1.006, 32, 20, Math.PI / 2 - 0.95, 1.9, 0.7, 1.55);
  const faceMesh = new THREE.Mesh(faceGeo, faceMat);
  faceMesh.scale.set(1, 0.97, 0.96);
  faceMesh.renderOrder = 2;
  head.add(faceMesh);

  const swing: Joints['swing'] = [];
  const H = (c = spec.hair) => toon(c, { rim: 0.2 });
  // 发套（后脑 + 头顶）
  const hairCap = (sx = 1.06, sy = 1.04, sz = 1.06, oy = 0.03, oz = -0.03) =>
    head.add(part(new THREE.SphereGeometry(HR, 26, 18, 0, Math.PI * 2, 0, Math.PI * 0.62), H(), [0, oy, oz], 1.03, undefined, [sx, sy, sz]));

  switch (spec.hairStyle) {
    case 'bai': {
      hairCap();
      // 额前碎发
      for (const s of [-1, 1]) head.add(part(new THREE.ConeGeometry(0.06, 0.24, 6), H(), [s * 0.17, 0.02, 0.17], 1.04, [0.2, 0, s * 0.25]));
      head.add(part(new THREE.ConeGeometry(0.07, 0.16, 6), H(), [0.05, 0.16, 0.22], 1.04, [1.9, 0, -0.4]));
      // 头顶小发髻 + 浅蓝发带
      head.add(part(sphere(0.085), H(), [0, 0.3, -0.05], 1.05));
      head.add(part(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 12), S('#7fa3c4'), [0, 0.24, -0.05], 0));
      // 后束长发（摆动）
      const tail = pivot(head, [0, 0.05, -0.25]);
      tail.add(part(capsule(0.065, 0.32), H(), [0, -0.2, -0.02], 1.04));
      swing.push({ g: tail, base: 0.25, amp: 0.35, lag: 0.06, axis: 'x', cur: 0 });
      break;
    }
    case 'twinBuns': {
      hairCap();
      for (const s of [-1, 1]) {
        head.add(part(sphere(0.105), H(), [s * 0.17, 0.25, -0.02], 1.05));
        head.add(part(new THREE.TorusGeometry(0.07, 0.022, 8, 16), S('#c8332b'), [s * 0.17, 0.2, -0.02], 0, [Math.PI / 2, 0, 0]));
        // 红发带飘带
        const rb = pivot(head, [s * 0.2, 0.22, -0.08]);
        rb.add(part(new THREE.BoxGeometry(0.035, 0.2, 0.01), S('#c8332b'), [0, -0.1, 0], 0));
        swing.push({ g: rb, base: 0.3, amp: 0.45, lag: 0.08, axis: 'x', cur: 0 });
        head.add(part(new THREE.ConeGeometry(0.055, 0.26, 6), H(), [s * 0.2, -0.02, 0.15], 1.04, [0.15, 0, s * 0.18]));
      }
      head.add(part(new THREE.BoxGeometry(0.36, 0.07, 0.08), H(), [0, 0.17, 0.2], 1.03, [0.5, 0, 0]));
      break;
    }
    case 'scholarCap': {
      hairCap(1.05, 1.0, 1.05, 0.02);
      // 书生巾：方巾 + 后垂两条巾带
      head.add(part(new THREE.BoxGeometry(0.42, 0.2, 0.4), S('#22303a'), [0, 0.25, -0.02], 1.04, [-0.12, 0, 0]));
      head.add(part(new THREE.BoxGeometry(0.44, 0.04, 0.42), S('#2f3d48'), [0, 0.16, -0.01], 0, [-0.12, 0, 0]));
      for (const s of [-1, 1]) {
        const rb = pivot(head, [s * 0.08, 0.2, -0.22]);
        rb.add(part(new THREE.BoxGeometry(0.06, 0.34, 0.012), S('#22303a'), [0, -0.17, 0], 0));
        swing.push({ g: rb, base: 0.18, amp: 0.5, lag: 0.07, axis: 'x', cur: 0 });
      }
      for (const s of [-1, 1]) head.add(part(new THREE.ConeGeometry(0.05, 0.2, 6), H(), [s * 0.2, 0.0, 0.12], 1.03, [0.1, 0, s * 0.2]));
      break;
    }
    case 'ladyBun': {
      hairCap(1.08, 1.06, 1.08);
      head.add(part(sphere(0.15), H(), [0, 0.24, -0.14], 1.04, undefined, [1.2, 0.9, 1]));
      head.add(part(sphere(0.1), H(), [0.13, 0.3, -0.06], 1.04));
      // 发簪珠钗
      const gold = toon('#e8c25a', { emissive: '#8a5a10', ei: 0.35 });
      for (const s of [-1, 1]) {
        head.add(part(new THREE.CylinderGeometry(0.01, 0.01, 0.34, 6), gold, [s * 0.1, 0.3, -0.16], 0, [0.5, 0, s * 1.1]));
        head.add(part(sphere(0.03, 10, 8), toon('#d23c3c'), [s * 0.25, 0.39, -0.08], 0));
        const dangle = pivot(head, [s * 0.24, 0.36, -0.05]);
        dangle.add(part(new THREE.CylinderGeometry(0.004, 0.004, 0.12, 4), gold, [0, -0.06, 0], 0));
        dangle.add(part(sphere(0.02, 8, 6), toon('#f4efe6'), [0, -0.13, 0], 0));
        swing.push({ g: dangle, base: 0, amp: 0.4, lag: 0.05, axis: 'z', cur: 0 });
      }
      head.add(part(sphere(0.045, 10, 8), toon('#e04a6a'), [-0.18, 0.28, 0.02], 0)); // 绢花
      for (const s of [-1, 1]) head.add(part(new THREE.ConeGeometry(0.045, 0.18, 6), H(), [s * 0.2, 0.02, 0.14], 1.03, [0.15, 0, s * 0.2]));
      break;
    }
    case 'wild': {
      hairCap(1.1, 1.08, 1.1, 0.04);
      // 披散乱发：多束发丝随动作甩动
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * (0.55 + (i / 8) * 0.9) + Math.PI / 2;
        const strand = pivot(head, [Math.cos(a) * 0.22, 0.1, Math.sin(a) * 0.22 - 0.02]);
        strand.rotation.y = -a + Math.PI / 2;
        strand.add(part(new THREE.ConeGeometry(0.07, 0.5 + (i % 3) * 0.08, 5), H(), [0, -0.22, 0], 1.03, [Math.PI, 0, 0]));
        swing.push({ g: strand, base: 0.15, amp: 0.4, lag: 0.05 + i * 0.004, axis: 'x', cur: 0 });
      }
      for (const s of [-1, 1]) head.add(part(new THREE.ConeGeometry(0.06, 0.32, 5), H(), [s * 0.12, 0.05, 0.22], 1.03, [0.35, 0, s * 0.3]));
      break;
    }
    case 'oldMaster': {
      hairCap(1.06, 1.04, 1.06);
      head.add(part(sphere(0.1), H(), [0, 0.3, -0.04], 1.05));
      head.add(part(new THREE.CylinderGeometry(0.06, 0.08, 0.08, 12), toon('#c99a3a', { emissive: '#5a3a08', ei: 0.3 }), [0, 0.36, -0.04], 0));
      // 后披白发
      const back = pivot(head, [0, 0.0, -0.22]);
      back.add(part(new THREE.BoxGeometry(0.4, 0.42, 0.06), H(), [0, -0.2, 0], 1.03));
      swing.push({ g: back, base: 0.08, amp: 0.15, lag: 0.08, axis: 'x', cur: 0 });
      break;
    }
    case 'hood': {
      head.add(part(new THREE.SphereGeometry(HR, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.68), S(spec.robe), [0, 0.02, -0.02], 1.03, undefined, [1.1, 1.08, 1.12]));
      head.add(part(new THREE.CylinderGeometry(0.29, 0.3, 0.06, 16), S('#3a1d1d'), [0, 0.1, 0], 0, undefined, [1.08, 1, 1.08]));
      break;
    }
  }

  // ---------- 道具 ----------
  if (spec.acc.includes('beard')) {
    const beard = pivot(head, [0, -0.17, 0.2]);
    beard.add(part(new THREE.ConeGeometry(0.13, 0.5, 8), H(), [0, -0.2, 0.02], 1.03, [Math.PI, 0, 0]));
    swing.push({ g: beard, base: -0.1, amp: 0.25, lag: 0.07, axis: 'x', cur: 0 });
    for (const s of [-1, 1]) head.add(part(new THREE.ConeGeometry(0.03, 0.22, 6), H(), [s * 0.1, -0.1, 0.25], 0, [0, 0, s * 1.9]));
  }
  if (spec.acc.includes('towel')) {
    // 肩搭白毛巾：前后各一条三节链，随跑动摆动
    for (const dir of [1, -1]) {
      let parent: THREE.Object3D = pivot(spine, [0.15, 0.44, dir * 0.06]);
      for (let k = 0; k < 3; k++) {
        const seg = pivot(parent, [0, k === 0 ? 0 : -0.1, 0]);
        seg.add(part(new THREE.BoxGeometry(0.12, 0.11, 0.018), toon('#fbfaf5', { rim: 0.2 }), [0, -0.05, 0], 1.05));
        swing.push({ g: seg, base: dir * (k === 0 ? 0.25 : 0.05), amp: 0.28, lag: 0.05 + k * 0.03, axis: 'x', cur: 0 });
        parent = seg;
      }
    }
  }
  if (spec.acc.includes('fan')) {
    const fan = new THREE.Mesh(new THREE.CircleGeometry(0.24, 24, 0, Math.PI), new THREE.MeshLambertMaterial({ map: fanTex(), side: THREE.DoubleSide }));
    fan.castShadow = true;
    fan.position.set(0, 0.02, 0.05);
    fan.rotation.set(-Math.PI / 2, 0, 0);
    AR.prop.add(fan);
    AR.prop.add(part(new THREE.BoxGeometry(0.02, 0.02, 0.05), S('#5a3a20'), [0, 0, 0.02], 0));
  }
  if (spec.acc.includes('daggers')) {
    for (const p of [AL.prop, AR.prop]) {
      p.add(part(new THREE.BoxGeometry(0.03, 0.06, 0.08), S('#3a2438'), [0, 0, 0.02], 1.05));
      p.add(part(new THREE.BoxGeometry(0.015, 0.05, 0.36), toon('#c9ced8', { emissive: '#5a3a80', ei: 0.4 }), [0, 0, 0.22], 1.05));
    }
  }
  if (spec.acc.includes('saber')) {
    AR.prop.add(part(new THREE.BoxGeometry(0.02, 0.07, 0.6), toon('#b9bec8'), [0, 0, 0.3], 1.04));
  }
  let aura: THREE.Mesh | undefined;
  if (spec.acc.includes('crimsonPalms')) {
    for (const p of [AL.prop, AR.prop]) {
      const glow = new THREE.Mesh(sphere(0.09, 12, 8), new THREE.MeshBasicMaterial({ color: '#ff4a2a', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.position.y = 0.02;
      p.add(glow);
    }
  }
  if (spec.aura) {
    aura = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.65, 1.9, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: spec.aura, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    aura.position.y = 0.95;
    root.add(aura);
  }

  return {
    root,
    body,
    hips,
    spine,
    neck,
    head,
    armL: AL.arm,
    armR: AR.arm,
    elbowL: AL.elbow,
    elbowR: AR.elbow,
    legL: L.leg,
    legR: Rr.leg,
    kneeL: L.knee,
    kneeR: Rr.knee,
    flaps,
    swing,
    faceMat,
    propR: AR.prop,
    propL: AL.prop,
    aura,
    spec,
    lastExpr: '',
  };
}

// ---------------- 程序化动画 ----------------
const tmpE = new THREE.Euler();
function damp(cur: number, target: number, k: number, dt: number) {
  return cur + (target - cur) * (1 - Math.exp(-k * dt));
}
function setRot(o: THREE.Object3D, x: number, y: number, z: number, k: number, dt: number) {
  o.rotation.x = damp(o.rotation.x, x, k, dt);
  o.rotation.y = damp(o.rotation.y, y, k, dt);
  o.rotation.z = damp(o.rotation.z, z, k, dt);
}

export function poseRig(J: Joints, a: AnimRef, dt: number, time: number, heroKind: string) {
  if (dt <= 0) return;
  const t = a.t;
  const sp = a.speed;
  let k = 16;
  // 目标姿态（默认待机）
  let hipsY = 0.62,
    hipsX = 0,
    hipsY_r = 0,
    hipsZ = 0,
    bodyY = 0;
  let spX = 0,
    spY = 0,
    spZ = 0;
  let hdX = 0,
    hdY = 0,
    hdZ = 0;
  let aLx = 0.05,
    aLz = 0.18,
    aLy = 0,
    eL = -0.25;
  let aRx = 0.05,
    aRz = -0.18,
    aRy = 0,
    eR = -0.25;
  let lLx = 0,
    lLz = 0.03,
    kL = 0.05;
  let lRx = 0,
    lRz = -0.03,
    kR = 0.05;
  const breath = Math.sin(time * 2.2);

  switch (a.state) {
    case 'idle': {
      spX = 0.02 + breath * 0.025;
      hdX = -breath * 0.03;
      hipsY = 0.62 + breath * 0.006;
      if (heroKind === 'lv') {
        aRx = -0.9;
        eR = -1.2;
        aRz = -0.1; // 摇扇
        aRy = Math.sin(time * 4) * 0.3;
      }
      if (heroKind === 'ji') {
        aLx = -0.3;
        aRx = -0.3;
        eL = eR = -0.9;
        spX = 0.15;
      }
      if (heroKind === 'gongsun') {
        aLx = 0.1;
        aRx = 0.1;
        aLz = 0.35;
        aRz = -0.35;
        eL = eR = -0.4;
        hdX = -0.05;
      }
      break;
    }
    case 'run': {
      const ph = time * (7 + sp * 0.9);
      const s = Math.sin(ph);
      const c = Math.cos(ph);
      const amp = Math.min(1, sp / 6);
      lLx = s * 0.95 * amp;
      lRx = -s * 0.95 * amp;
      kL = (0.25 + Math.max(0, -c) * 1.3) * amp;
      kR = (0.25 + Math.max(0, c) * 1.3) * amp;
      aLx = -s * 0.85 * amp;
      aRx = s * 0.85 * amp;
      eL = eR = -1.1;
      spX = 0.18 * amp;
      spY = s * 0.12 * amp;
      hipsY = 0.62 + Math.abs(c) * 0.05 * amp;
      hdX = -0.1 * amp;
      k = 22;
      if (heroKind === 'bai' && sp > 6.5) {
        // 白展堂轻功跑：双手背后
        aLx = aRx = 0.9;
        eL = eR = -0.6;
        spX = 0.35;
      }
      break;
    }
    case 'jump':
    case 'fall': {
      const up = a.state === 'jump';
      lLx = up ? -0.9 : -0.3;
      kL = up ? 1.3 : 0.4;
      lRx = up ? 0.2 : 0.25;
      kR = up ? 0.6 : 0.3;
      aLz = up ? 1.1 : 0.8;
      aRz = up ? -1.1 : -0.8;
      aLx = aRx = -0.3;
      spX = up ? 0.15 : -0.05;
      if (up && a.step === 2) {
        // 二段跳空翻
        hipsX = -Math.min(1, t / 0.45) * Math.PI * 2;
        kL = kR = 1.6;
        lLx = lRx = -1.2;
      }
      break;
    }
    case 'roll': {
      const p = Math.min(1, t / 0.42);
      hipsX = p * Math.PI * 2;
      bodyY = -0.25 * Math.sin(p * Math.PI);
      lLx = lRx = -1.6;
      kL = kR = 2.0;
      aLx = aRx = -1.2;
      eL = eR = -1.6;
      spX = 0.7;
      hdX = 0.4;
      k = 40;
      break;
    }
    case 'attack': {
      k = 30;
      const st = a.step;
      if (heroKind === 'lv') {
        // 吕秀才：折扇指点发射文字弹
        const p = Math.min(1, t / 0.18);
        aRx = -1.5 * p - 0.2;
        eR = -0.2;
        aRy = st === 2 ? 0.6 : st === 3 ? -0.5 : 0;
        aLx = -0.6;
        eL = -1.6;
        spY = st === 2 ? 0.3 : -0.2;
        lLx = -0.4;
        lRx = 0.3;
        kR = 0.3;
      } else if (st === 1) {
        // 一段：右手斜劈 / 刀光
        const p = Math.min(1, t / 0.16);
        aRx = -2.6 + p * 3.0;
        aRz = -0.4 + p * 0.5;
        eR = -0.3;
        spY = 0.5 - p * 1.0;
        spX = 0.15 + p * 0.15;
        aLx = 0.4;
        lLx = -0.5;
        kL = 0.4;
        lRx = 0.4;
        kR = 0.2;
      } else if (st === 2) {
        // 二段：左掌推出
        const p = Math.min(1, t / 0.14);
        aLx = -1.55 * p;
        aLz = 0.1;
        eL = -0.1;
        aRx = 0.6;
        eR = -1.0;
        spY = -0.6 + p * 0.9;
        lRx = -0.6;
        kR = 0.4;
        lLx = 0.5;
      } else {
        // 三段：旋身飞踢
        const p = Math.min(1, t / 0.3);
        hipsY_r = p * Math.PI * 2;
        lRx = -1.5;
        kR = 0.1;
        lLx = 0.2;
        kL = 0.5;
        aLz = 1.3;
        aRz = -1.3;
        hipsY = 0.75;
      }
      break;
    }
    case 'plunge': {
      aLx = aRx = -2.9;
      eL = eR = -0.2;
      lLx = lRx = 0.1;
      kL = kR = 0.6;
      spX = 0.4;
      k = 30;
      break;
    }
    case 'hit': {
      spX = -0.45;
      hdX = -0.35;
      aLx = aRx = -0.6;
      aLz = 0.8;
      aRz = -0.8;
      lLx = -0.3;
      kL = 0.4;
      k = 30;
      break;
    }
    case 'ult': {
      k = 24;
      if (heroKind === 'bai') {
        // 葵花点穴手：剑指前戳
        aRx = -1.6;
        eR = 0;
        aLx = 0.3;
        eL = -1.6;
        aLz = 0.6;
        lLx = -0.9;
        kL = 0.9;
        lRx = 0.7;
        spX = 0.35;
        hipsY = 0.5;
      } else if (heroKind === 'guo') {
        // 排山倒海：双掌平推
        const p = Math.min(1, t / 0.35);
        aLx = aRx = -1.55 * p;
        aLz = 0.25;
        aRz = -0.25;
        eL = eR = -0.05;
        lLx = -0.7;
        kL = 0.8;
        lRx = 0.6;
        spX = 0.25;
        hipsY = 0.5;
      } else if (heroKind === 'lv') {
        // 子曾经曰过：举扇过顶、身形旋转
        aRx = -2.9;
        eR = -0.1;
        aLx = -1.0;
        eL = -1.7;
        hipsY_r = t * 6;
        hipsY = 0.66 + Math.sin(t * 8) * 0.03;
      } else {
        aLx = aRx = -2.5;
        aLz = 0.5;
        aRz = -0.5;
      }
      break;
    }
    case 'climb': {
      const ph = time * 8;
      aLx = -2.6 + Math.sin(ph) * 0.4;
      aRx = -2.6 - Math.sin(ph) * 0.4;
      eL = eR = -0.6;
      lLx = -0.8 + Math.sin(ph) * 0.5;
      lRx = -0.8 - Math.sin(ph) * 0.5;
      kL = kR = 1.2;
      break;
    }
    case 'stunned': {
      // 定身：保持当前姿态，轻微抖动
      J.root.position.x = Math.sin(time * 60) * 0.01;
      return;
    }
    case 'dizzy': {
      // 哲学宕机：抱头
      aLx = aRx = -2.6;
      aLz = 0.7;
      aRz = -0.7;
      eL = eR = -2.1;
      hdX = 0.2 + Math.sin(time * 6) * 0.15;
      hdZ = Math.cos(time * 6) * 0.2;
      spZ = Math.sin(time * 3) * 0.12;
      kL = kR = 0.4;
      hipsY = 0.58;
      break;
    }
    case 'windup': {
      spX = -0.25;
      spY = 0.5;
      aRx = -2.4;
      aRz = -0.6;
      aLx = -1.0;
      aLz = 0.6;
      lLx = -0.6;
      kL = 0.7;
      lRx = 0.5;
      kR = 0.4;
      hipsY = 0.55;
      if (heroKind === 'gongsun') {
        aLx = aRx = -2.8;
        aLz = 0.4;
        aRz = -0.4;
        eL = eR = -0.4;
        spX = -0.3;
        spY = 0;
      }
      break;
    }
    case 'dash': {
      spX = 0.6;
      aLx = aRx = 1.2;
      eL = eR = -0.2;
      lLx = -0.8;
      kL = 0.8;
      lRx = 0.9;
      kR = 0.5;
      hipsY = 0.5;
      k = 30;
      break;
    }
    case 'dead': {
      hipsX = -Math.PI / 2;
      bodyY = -0.4;
      aLz = 1.4;
      aRz = -1.4;
      k = 6;
      break;
    }
    case 'cheer': {
      aRz = -2.7 + Math.sin(time * 14) * 0.35;
      eR = -0.3;
      aLz = 0.3;
      hdZ = Math.sin(time * 7) * 0.08;
      hipsY = 0.62 + Math.abs(Math.sin(time * 7)) * 0.04;
      break;
    }
    case 'facepalm': {
      aRx = -2.1;
      aRz = 0.35;
      eR = -2.3;
      hdX = 0.35;
      spX = 0.2;
      aLx = 0.2;
      break;
    }
    case 'stomp': {
      const s = Math.sin(time * 18);
      lLx = s > 0 ? -0.7 : 0;
      kL = s > 0 ? 1.0 : 0.1;
      aLz = 0.5;
      aRz = -0.5;
      aLx = aRx = 0.3;
      eL = eR = -0.2;
      hdX = 0.1;
      hdZ = Math.sin(time * 9) * 0.12;
      break;
    }
  }

  J.root.position.x = 0;
  J.hips.position.y = damp(J.hips.position.y, hipsY, k, dt);
  J.body.position.y = damp(J.body.position.y, bodyY, k, dt);
  // 翻滚 / 空翻 / 旋踢直接赋值（避免绕远路插值）
  if (a.state === 'roll' || (a.state === 'jump' && a.step === 2)) J.hips.rotation.x = hipsX;
  else J.hips.rotation.x = damp(J.hips.rotation.x % (Math.PI * 2), hipsX, k, dt);
  if ((a.state === 'attack' && a.step === 3 && heroKind !== 'lv') || (a.state === 'ult' && heroKind === 'lv')) J.hips.rotation.y = hipsY_r;
  else J.hips.rotation.y = damp(J.hips.rotation.y % (Math.PI * 2), 0, k, dt);
  J.hips.rotation.z = damp(J.hips.rotation.z, hipsZ, k, dt);
  setRot(J.spine, spX, spY, spZ, k, dt);
  setRot(J.head, hdX, hdY, hdZ, k, dt);
  setRot(J.armL, aLx, aLy, aLz, k, dt);
  setRot(J.armR, aRx, aRy, aRz, k, dt);
  setRot(J.elbowL, eL, 0, 0, k, dt);
  setRot(J.elbowR, eR, 0, 0, k, dt);
  setRot(J.legL, lLx, 0, lLz, k, dt);
  setRot(J.legR, lRx, 0, lRz, k, dt);
  setRot(J.kneeL, kL, 0, 0, k, dt);
  setRot(J.kneeR, kR, 0, 0, k, dt);

  // 衣摆：外扩 + 速度拖拽 + 抬腿顶起
  const moving = Math.min(1, sp / 7);
  for (const f of J.flaps) {
    const front = Math.cos(f.ang); // 1=正前
    const side = Math.sin(f.ang);
    let target = 0.1 + moving * (front < 0 ? 0.55 * -front : 0.05) + Math.sin(time * 9 + f.ang * 2) * 0.05 * (0.3 + moving);
    if (front > 0.3) target = Math.max(target, -Math.min(J.legL.rotation.x, J.legR.rotation.x) * 0.7 * front);
    if (Math.abs(side) > 0.5) target += 0.05;
    if (a.state === 'roll' || a.state === 'jump' || a.state === 'fall' || a.state === 'plunge') target += 0.35;
    if (a.state === 'attack' && a.step === 3) target += 0.6;
    f.g.rotation.x = damp(f.g.rotation.x, target, 14, dt);
  }
  // 毛巾 / 发辫 / 飘带二阶摆动
  for (const s of J.swing) {
    const target = s.base + moving * s.amp + Math.sin(time * (6 + moving * 6) + s.lag * 40) * (0.05 + moving * 0.15);
    s.cur = damp(s.cur, target, 1 / (s.lag + 0.02), dt);
    if (s.axis === 'x') s.g.rotation.x = s.cur;
    else s.g.rotation.z = s.cur;
  }
  if (J.aura) {
    const m = J.aura.material as THREE.MeshBasicMaterial;
    m.opacity = 0.08 + Math.sin(time * 5) * 0.04 + (a.state === 'windup' ? 0.18 : 0);
    J.aura.rotation.y += dt * 1.5;
  }
  // 表情切换
  if (a.face !== J.lastExpr) {
    J.faceMat.map = faceTex(J.spec.face, a.face);
    J.faceMat.needsUpdate = true;
    J.lastExpr = a.face;
  }
  void tmpE;
}

/** 声明式包装：<Rig spec anim kind /> */
export function Rig({ spec, anim, kind, flash }: { spec: CharSpec; anim: AnimRef; kind: string; flash?: { v: number } }) {
  const J = useMemo(() => buildRig(spec), [spec]);
  const tRef = useRef(Math.random() * 10);
  useFrame((_, dtRaw) => {
    const dt = R.hitstop > 0 ? 0 : Math.min(dtRaw, 0.05);
    tRef.current += dt;
    poseRig(J, anim, dt, tRef.current, kind);
    const s = spec.scale * (flash && flash.v > 0 ? 1 + flash.v * 0.12 : 1);
    J.root.scale.setScalar(s);
  });
  return <primitive object={J.root} />;
}
