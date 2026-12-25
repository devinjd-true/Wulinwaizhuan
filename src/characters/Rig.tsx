/**
 * Rig.tsx —— 3.4 头身国风精致 Q 版多关节角色（哑光织纹布料 + 柔和暖色边缘光 + 雕刻脸型/发缕/衣领 + 接地接触阴影）
 * 关节：hips / spine / neck / head / 分层发缕头饰 / 交领立领 / 飘动开衩衣摆 / 大臂-宽袖小臂-手 / 大腿-小腿-布鞋 / 专属道具
 * 本地坐标：+Z 为角色正前方。
 */
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { AnimRef } from '../game/runtime';
import { R, fx, isPaused } from '../game/runtime';
import { clothMat, skinMat, hairMat, metalMat } from '../game/materials';
import { faceTex, fanTex, blobShadowTex, bossAuraTex, type ClothPattern, type Expr } from '../game/canvasArt';
import type { CharSpec } from './specs';

type V3 = [number, number, number];

interface Joints {
  root: THREE.Group;
  body: THREE.Group;
  shadow: THREE.Mesh;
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
  faceMat: THREE.MeshStandardMaterial;
  propR: THREE.Group;
  propL: THREE.Group;
  auraRing?: THREE.Mesh;
  spec: CharSpec;
  lastExpr: Expr | '';
}

// ---------------- 复用精致曲面几何 ----------------
const geoPool = new Map<string, THREE.BufferGeometry>();
function cached(key: string, fn: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = geoPool.get(key);
  if (!g) {
    g = fn();
    geoPool.set(key, g);
  }
  return g;
}

/** 微收下颌的圆润 Q 版头型剖面（t: 0=下巴尖, 1=头顶） */
function headProfile(t: number): [number, number] {
  const y = -0.22 + t * 0.45; // 总高 ~0.45m（3.4 头身）
  // 下颌微收、面颊饱满、额头圆润
  let r: number;
  if (t < 0.28) {
    const k = t / 0.28;
    r = Math.pow(Math.sin(k * Math.PI * 0.5), 0.72) * 0.198;
  } else if (t < 0.62) {
    const k = (t - 0.28) / 0.34;
    r = 0.198 + Math.sin(k * Math.PI) * 0.022;
  } else {
    const k = (t - 0.62) / 0.38;
    r = Math.cos(k * Math.PI * 0.5) * 0.198;
  }
  return [Math.max(0.001, r), y];
}

function getHeadGeo() {
  return cached('head_sculpt', () => {
    const pts: THREE.Vector2[] = [];
    const N = 24;
    for (let i = 0; i <= N; i++) {
      const [r, y] = headProfile(i / N);
      pts.push(new THREE.Vector2(r, y));
    }
    const g = new THREE.LatheGeometry(pts, 30);
    g.scale(1.0, 1.0, 0.94);
    g.computeVertexNormals();
    return g;
  });
}

/** 与雕刻头型完全贴合的五官前曲面贴片（零悬浮、零穿模） */
function getFacePatchGeo() {
  return cached('face_patch', () => {
    const segU = 22,
      segV = 18;
    const t0 = 0.12,
      t1 = 0.74;
    const aSpan = 0.86; // 左右覆盖 ±49°
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const t = t0 + v * (t1 - t0);
      const [rBase, y] = headProfile(t);
      const r = rBase * 1.012;
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const a = (u - 0.5) * 2 * aSpan; // 0 = 正前 +Z
        pos.push(Math.sin(a) * r, y, Math.cos(a) * r * 0.94);
        uv.push(u, v);
      }
    }
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * (segU + 1) + iu;
        const b = a + 1;
        const c = a + (segU + 1);
        const d = c + 1;
        idx.push(a, b, d, a, d, c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
}

/** 贴合头型的发冠基座（发际线自然绕开前脸：前额高留出五官、两侧过耳、后脑自然下垂） */
function getHairCapGeo(frontHairline = 0.72) {
  return cached(`hair_cap_${frontHairline.toFixed(2)}`, () => {
    const segU = 32;
    const segV = 18;
    const pos: number[] = [];
    const idx: number[] = [];
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV; // 0=发际底缘, 1=头顶正中
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const a = u * Math.PI * 2; // 0 = 正前 +Z, PI = 正后 -Z
        // 前脸（cos(a)>0）发际线高至额头，向两侧与后脑平滑下垂
        const frontness = Math.max(0, Math.cos(a));
        const tMin = 0.24 + Math.pow(frontness, 1.35) * (frontHairline - 0.24);
        const t = tMin + v * (1 - tMin);
        const [rBase, y] = headProfile(t);
        const bulge = 1.07 + Math.sin(v * Math.PI) * 0.03;
        const r = rBase * bulge;
        pos.push(Math.sin(a) * r, y + 0.012, Math.cos(a) * r * 0.96 - 0.008);
      }
    }
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * (segU + 1) + iu;
        const b = a + 1;
        const c = a + (segU + 1);
        const d = c + 1;
        idx.push(a, b, d, a, d, c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
}

/** 柔顺弧形分缕发丝（宽根渐尖 + 自然弧弯，替代生硬圆锥） */
function getHairLockGeo(w = 0.06, len = 0.22, bend = 0.035) {
  return cached(`lock_${w.toFixed(3)}_${len.toFixed(3)}_${bend.toFixed(3)}`, () => {
    const segs = 10;
    const pos: number[] = [];
    const idx: number[] = [];
    // 4 点棱形截面（前中、左、后中、右）保证柔和圆润发缕立体感
    for (let i = 0; i <= segs; i++) {
      const k = i / segs;
      const y = -k * len;
      const profile = Math.sin(Math.pow(1 - k, 0.65) * Math.PI * 0.85);
      const hw = Math.max(0.002, w * 0.5 * profile);
      const hd = Math.max(0.002, w * 0.3 * profile);
      const zOff = Math.sin(k * Math.PI) * bend;
      pos.push(
        0, y, zOff + hd,
        -hw, y, zOff,
        0, y, zOff - hd * 0.7,
        hw, y, zOff,
      );
    }
    for (let i = 0; i < segs; i++) {
      const b0 = i * 4,
        b1 = (i + 1) * 4;
      for (let s = 0; s < 4; s++) {
        const sn = (s + 1) % 4;
        idx.push(b0 + s, b1 + s, b1 + sn, b0 + s, b1 + sn, b0 + sn);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
}

/** 收腰古装躯干轮廓（宽肩 → 收腰 → 胯部微放，取代直筒胶囊） */
function getTorsoGeo() {
  return cached('torso_tailored', () => {
    const prof: [number, number][] = [
      [0.01, 0.0],
      [0.145, 0.02],
      [0.14, 0.09],
      [0.132, 0.16], // 束腰收窄
      [0.155, 0.28],
      [0.168, 0.38], // 饱满肩胸
      [0.145, 0.43],
      [0.075, 0.46],
      [0.01, 0.465],
    ];
    const g = new THREE.LatheGeometry(
      prof.map(([r, y]) => new THREE.Vector2(r, y)),
      22,
    );
    g.computeVertexNormals();
    return g;
  });
}

/** 精致布鞋（前翘圆头 + 千层底轮廓） */
function getShoeGeo() {
  return cached('shoe_cn', () => {
    const g = new THREE.CapsuleGeometry(0.048, 0.11, 6, 12);
    g.rotateX(Math.PI / 2);
    g.scale(1.05, 0.74, 1.0);
    return g;
  });
}

/** 锥形精致长腿/臂段 */
function limb(rTop: number, rBot: number, len: number) {
  return cached(`limb_${rTop}_${rBot}_${len}`, () => new THREE.CylinderGeometry(rTop, rBot, len, 14));
}

function mkMesh(geo: THREE.BufferGeometry, mat: THREE.Material, pos: V3 = [0, 0, 0], rot?: V3, scale?: V3, cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos);
  if (rot) m.rotation.set(...rot);
  if (scale) m.scale.set(...scale);
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}

function pivot(parent: THREE.Object3D, pos: V3) {
  const g = new THREE.Group();
  g.position.set(...pos);
  parent.add(g);
  return g;
}

const sphere = (r: number, w = 20, h = 14) => cached(`sph_${r.toFixed(3)}_${w}_${h}`, () => new THREE.SphereGeometry(r, w, h));

function patternOf(id: string): ClothPattern {
  if (id === 'bai') return 'linen';
  if (id === 'guo' || id === 'tong') return 'silk';
  if (id === 'lv') return 'scholar';
  if (id === 'gongsun') return 'brocade';
  return 'twill';
}

export function buildRig(spec: CharSpec): Joints {
  const root = new THREE.Group();
  const body = pivot(root, [0, 0, 0]);

  const pat = patternOf(spec.id);
  const M_ROBE = clothMat(spec.robe, { pattern: pat, accent: spec.trim, rough: 0.91 });
  const M_ROBE_DARK = clothMat(spec.robeDark, { pattern: pat, rough: 0.93 });
  const M_TRIM = clothMat(spec.trim, { rough: 0.88, rim: 0.26 });
  const M_INNER = clothMat(spec.inner, { pattern: 'linen', rough: 0.93, rim: 0.2 });
  const M_SASH = clothMat(spec.sash, { rough: 0.88, rim: 0.2 });
  const M_SHOE = clothMat(spec.shoes, { rough: 0.94, rim: 0.14 });
  const M_SOLE = clothMat('#dcd4c4', { rough: 0.95, rim: 0.1 });
  const M_SKIN = skinMat(spec.skin);
  const M_HAIR = hairMat(spec.hair);
  const M_GOLD = metalMat('#dfb454', { rough: 0.28, metal: 0.82 });
  const M_BRONZE = metalMat('#9e7c44', { rough: 0.36, metal: 0.72 });
  const M_STEEL = metalMat('#cfd4de', { rough: 0.24, metal: 0.86 });

  // ---------- 接地接触阴影（彻底消除漂浮感） ----------
  const shadowMat = new THREE.MeshBasicMaterial({
    map: blobShadowTex(),
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.92), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.022;
  shadow.renderOrder = 1;
  root.add(shadow);

  const hipsY = 0.67;
  const hips = pivot(body, [0, hipsY, 0]);

  // ---------- 双腿（3.4 头身修长比例 + 绑腿 + 千层底布鞋） ----------
  const mkLeg = (side: number) => {
    const leg = pivot(hips, [side * 0.095, -0.02, 0]);
    leg.add(mkMesh(sphere(0.068, 14, 10), M_ROBE_DARK, [0, -0.02, 0]));
    leg.add(mkMesh(limb(0.066, 0.056, 0.27), M_ROBE_DARK, [0, -0.16, 0]));
    const knee = pivot(leg, [0, -0.31, 0]);
    knee.add(mkMesh(sphere(0.055, 12, 10), M_ROBE_DARK, [0, 0, 0]));
    knee.add(mkMesh(limb(0.055, 0.044, 0.26), M_ROBE_DARK, [0, -0.14, 0]));
    // 缠腿布带
    knee.add(mkMesh(limb(0.054, 0.048, 0.12), M_TRIM, [0, -0.21, 0]));
    // 布鞋 + 白色千层底
    knee.add(mkMesh(getShoeGeo(), M_SHOE, [0, -0.305, 0.035]));
    knee.add(mkMesh(getShoeGeo(), M_SOLE, [0, -0.33, 0.035], undefined, [1.02, 0.42, 1.02]));
    return { leg, knee };
  };
  const L = mkLeg(1);
  const Rr = mkLeg(-1);

  // ---------- 躯干（收腰轮廓 + 立体交领/立领 + 腰带玉佩） ----------
  const spine = pivot(hips, [0, 0.01, 0]);
  const torsoW = spec.id === 'gongsun' ? 1.15 : spec.id === 'guo' || spec.id === 'tong' ? 0.91 : 1.0;
  spine.add(mkMesh(getTorsoGeo(), M_ROBE, [0, 0, 0], undefined, [torsoW, 1, 0.78]));

  // 立体腰带 + 金属带扣 + 挂饰（玉佩/丝穗）
  spine.add(mkMesh(limb(0.146 * torsoW, 0.148 * torsoW, 0.085), M_SASH, [0, 0.12, 0], undefined, [1, 1, 0.81]));
  spine.add(mkMesh(new THREE.BoxGeometry(0.075, 0.068, 0.025), spec.id === 'tong' || spec.id === 'gongsun' ? M_GOLD : M_BRONZE, [0, 0.12, 0.122]));
  // 腰间垂带
  const sashTail = pivot(spine, [0.05 * torsoW, 0.09, 0.125]);
  sashTail.add(mkMesh(new THREE.BoxGeometry(0.042, 0.22, 0.012), M_SASH, [0, -0.11, 0]));
  sashTail.add(mkMesh(new THREE.BoxGeometry(0.046, 0.025, 0.014), M_TRIM, [0, -0.21, 0]));
  if (spec.id === 'lv' || spec.id === 'tong') {
    sashTail.add(mkMesh(sphere(0.028, 12, 10), clothMat('#67a68a', { rough: 0.42, rim: 0.35 }), [-0.07, -0.08, 0.01], undefined, [0.85, 1.15, 0.45])); // 玉佩
  }
  const swing: Joints['swing'] = [];
  swing.push({ g: sashTail, base: 0.08, amp: 0.3, lag: 0.05, axis: 'x', cur: 0 });

  // 立体交领（右衽白内领 + 外襟滚边）
  const collar = new THREE.Group();
  collar.position.set(0, 0.34, 0.108);
  spine.add(collar);
  for (const s of [-1, 1]) {
    collar.add(mkMesh(new THREE.BoxGeometry(0.042, 0.22, 0.016), M_INNER, [s * 0.028, 0.01, 0], [0, 0, s * 0.48]));
    collar.add(mkMesh(new THREE.BoxGeometry(0.036, 0.26, 0.02), M_TRIM, [s * 0.062, -0.01, 0.008], [0, 0, s * 0.48]));
  }
  // 内层立领
  spine.add(mkMesh(limb(0.064, 0.084, 0.075), M_INNER, [0, 0.45, 0]));
  spine.add(mkMesh(new THREE.TorusGeometry(0.076, 0.015, 8, 22), M_TRIM, [0, 0.455, 0], [Math.PI / 2, 0, 0]));

  if (spec.id === 'guo') {
    // 郭芙蓉绯红侠女立领盘扣 + 浅色滚边
    spine.add(mkMesh(new THREE.TorusGeometry(0.072, 0.014, 8, 20), M_TRIM, [0, 0.485, 0], [Math.PI / 2, 0, 0]));
    for (let i = 0; i < 3; i++) {
      spine.add(mkMesh(new THREE.BoxGeometry(0.055, 0.012, 0.014), M_TRIM, [0.02, 0.36 - i * 0.065, 0.128]));
    }
  }
  if (spec.id === 'tong') {
    // 佟湘玉关中绣花大襟 + 金丝云肩
    spine.add(mkMesh(new THREE.TorusGeometry(0.125, 0.024, 8, 24), M_TRIM, [0, 0.41, 0], [Math.PI / 2, 0, 0], [torsoW * 1.15, 0.9, 0.55]));
    spine.add(mkMesh(new THREE.BoxGeometry(0.03, 0.3, 0.018), M_TRIM, [0.055, 0.25, 0.122], [0, 0, -0.45]));
    for (let i = 0; i < 4; i++) {
      spine.add(mkMesh(sphere(0.015, 8, 6), M_GOLD, [-0.04 + i * 0.028, 0.16 + i * 0.06, 0.13]));
    }
  }
  if (spec.id === 'gongsun') {
    // 公孙乌龙宗师宽肩云纹披肩
    spine.add(mkMesh(limb(0.18, 0.24, 0.12), M_ROBE_DARK, [0, 0.4, 0], undefined, [torsoW * 1.05, 1, 0.85]));
    spine.add(mkMesh(new THREE.TorusGeometry(0.21, 0.018, 8, 24), M_TRIM, [0, 0.35, 0], [Math.PI / 2, 0, 0], [torsoW * 1.05, 0.85, 1]));
  }

  // ---------- 飘动开衩衣摆（8 片梯形弧片 + 滚边） ----------
  const flaps: Joints['flaps'] = [];
  const hemLen = spec.hem * 1.08;
  const flapW = spec.id === 'gongsun' ? 0.19 : 0.145;
  const flapGeo = cached(`flap_${flapW.toFixed(3)}_${hemLen.toFixed(3)}`, () => {
    const g = new THREE.BoxGeometry(flapW, hemLen, 0.02, 2, 3, 1);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = Math.max(0, Math.min(1, (hemLen / 2 - y) / hemLen)); // 0=腰, 1=下摆底
      pos.setX(i, pos.getX(i) * (0.78 + t * 0.34)); // 下摆自然微张
      pos.setZ(i, pos.getZ(i) + Math.pow(t, 1.5) * 0.025); // 柔和向外弧度
    }
    g.computeVertexNormals();
    return g;
  });
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const holder = pivot(spine, [0, 0.09, 0]);
    holder.rotation.y = ang;
    const fl = pivot(holder, [0, 0, 0.135 * torsoW]);
    const isFront = i === 0;
    const isSideSplit = i === 2 || i === 6;
    fl.add(mkMesh(flapGeo, i % 2 ? M_ROBE : M_ROBE_DARK, [0, -hemLen / 2, 0], undefined, [isSideSplit ? 0.82 : 1, 1, 1]));
    fl.add(mkMesh(new THREE.BoxGeometry(flapW * (isSideSplit ? 0.86 : 1.08), 0.032, 0.026), M_TRIM, [0, -hemLen + 0.016, 0.022]));
    if (isFront && spec.id === 'bai') {
      // 白展堂跑堂短围裙
      fl.add(mkMesh(new THREE.BoxGeometry(0.13, 0.2, 0.024), M_INNER, [0, -0.1, 0.018]));
    }
    flaps.push({ g: fl, ang });
  }

  // ---------- 双臂（自然肩弧 + 宽袖口内衬 + 护腕 + 手） ----------
  const mkArm = (side: number) => {
    const arm = pivot(spine, [side * 0.185 * torsoW, 0.39, 0]);
    arm.add(mkMesh(sphere(0.068, 14, 10), M_ROBE, [0, 0, 0]));
    arm.add(mkMesh(limb(0.058, 0.052, 0.21), M_ROBE, [0, -0.11, 0]));
    const elbow = pivot(arm, [0, -0.22, 0]);
    elbow.add(mkMesh(sphere(0.05, 12, 10), M_ROBE, [0, 0, 0]));
    // 宽袖外层 + 内衬暗口
    const cuffR = 0.052 + spec.sleeve * 0.65;
    elbow.add(mkMesh(new THREE.CylinderGeometry(0.052, cuffR, 0.2, 14, 1, false), M_ROBE, [0, -0.1, 0]));
    elbow.add(mkMesh(new THREE.TorusGeometry(cuffR, 0.012, 8, 18), M_TRIM, [0, -0.195, 0], [Math.PI / 2, 0, 0]));
    elbow.add(mkMesh(limb(0.036, 0.032, 0.06), M_INNER, [0, -0.19, 0]));
    // 精致圆润小手
    elbow.add(mkMesh(sphere(0.042, 12, 10), M_SKIN, [0, -0.235, 0.008], undefined, [0.95, 1.05, 0.9]));
    const prop = pivot(elbow, [0, -0.255, 0.015]);
    return { arm, elbow, prop };
  };
  const AL = mkArm(1);
  const AR = mkArm(-1);

  if (spec.acc.includes('wrist')) {
    const M_BRACER = clothMat('#3a1612', { rough: 0.85, rim: 0.2 });
    for (const e of [AL.elbow, AR.elbow]) {
      e.add(mkMesh(limb(0.058, 0.052, 0.11), M_BRACER, [0, -0.145, 0]));
      e.add(mkMesh(new THREE.TorusGeometry(0.056, 0.008, 6, 16), M_GOLD, [0, -0.1, 0], [Math.PI / 2, 0, 0]));
    }
  }

  // ---------- 精致雕刻头部 + 五官 + 多层分缕发饰 ----------
  const neck = pivot(spine, [0, 0.46, 0]);
  neck.add(mkMesh(limb(0.044, 0.05, 0.09), M_SKIN, [0, 0.03, 0]));
  const head = pivot(neck, [0, 0.255, 0.01]);
  head.add(mkMesh(getHeadGeo(), M_SKIN));
  // 精致小耳
  for (const s of [-1, 1]) {
    head.add(mkMesh(sphere(0.038, 12, 10), M_SKIN, [s * 0.2, -0.015, -0.01], undefined, [0.48, 1.0, 0.72]));
  }
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex(spec.face, 'normal'),
    transparent: true,
    alphaTest: 0.04,
    depthWrite: false,
    roughness: 0.88,
    metalness: 0,
    envMapIntensity: 0.25,
  });
  const faceMesh = new THREE.Mesh(getFacePatchGeo(), faceMat);
  faceMesh.renderOrder = 2;
  head.add(faceMesh);

  // 辅助：添加一缕弧形发丝
  const addLock = (parent: THREE.Object3D, pos: V3, rot: V3, w = 0.058, len = 0.2, bend = 0.03, mat: THREE.Material = M_HAIR) => {
    parent.add(mkMesh(getHairLockGeo(w, len, bend), mat, pos, rot));
  };

  // 基础贴合发冠 + 额前分缕刘海（按角色精细塑形）
  const addBaseHair = (backLength = 0.22) => {
    head.add(mkMesh(getHairCapGeo(), M_HAIR, [0, 0.008, -0.015]));
    // 两侧鬓角（自然垂落贴合面颊）
    for (const s of [-1, 1]) {
      addLock(head, [s * 0.185, 0.07, 0.09], [0.1, s * 0.25, s * 0.14], 0.062, 0.24, 0.025);
      addLock(head, [s * 0.198, 0.05, 0.01], [0.06, s * 0.55, s * 0.1], 0.068, backLength, 0.02);
    }
    // 后脑分层发片
    for (let i = -2; i <= 2; i++) {
      addLock(head, [i * 0.065, 0.05, -0.175 + Math.abs(i) * 0.022], [-0.14, i * 0.16, 0], 0.075, backLength + 0.03, -0.02);
    }
  };

  switch (spec.hairStyle) {
    case 'bai': {
      addBaseHair(0.2);
      // 额前自然分缕碎刘海（齐眉上方，不挡双眼）
      addLock(head, [-0.115, 0.185, 0.135], [-0.25, -0.25, -0.26], 0.058, 0.105, 0.024);
      addLock(head, [-0.038, 0.195, 0.155], [-0.32, -0.08, -0.14], 0.054, 0.092, 0.025);
      addLock(head, [0.048, 0.195, 0.152], [-0.32, 0.1, 0.16], 0.052, 0.088, 0.024);
      addLock(head, [0.12, 0.18, 0.13], [-0.22, 0.28, 0.28], 0.056, 0.105, 0.022);
      // 束发高髻 + 靛蓝布发带
      head.add(mkMesh(sphere(0.076, 16, 12), M_HAIR, [0, 0.255, -0.045], undefined, [1.0, 1.15, 1.0]));
      head.add(mkMesh(new THREE.TorusGeometry(0.058, 0.016, 8, 18), clothMat('#527494', { rough: 0.9 }), [0, 0.21, -0.045], [Math.PI / 2, 0, 0]));
      // 后垂束发马尾（带摆动）
      const tail = pivot(head, [0, 0.04, -0.19]);
      addLock(tail, [0, 0.02, 0], [-0.18, 0, 0], 0.088, 0.34, -0.035);
      addLock(tail, [-0.035, 0, 0.01], [-0.16, -0.2, -0.08], 0.055, 0.28, -0.025);
      addLock(tail, [0.035, 0, 0.01], [-0.16, 0.2, 0.08], 0.055, 0.28, -0.025);
      swing.push({ g: tail, base: 0.18, amp: 0.36, lag: 0.05, axis: 'x', cur: 0 });
      break;
    }
    case 'twinBuns': {
      addBaseHair(0.22);
      // 郭芙蓉俏丽分缕齐斜刘海（露出灵动眉眼）
      for (const [x, rotZ, len] of [
        [-0.12, -0.24, 0.115],
        [-0.06, -0.08, 0.095],
        [0, 0.02, 0.088],
        [0.065, 0.1, 0.095],
        [0.125, 0.24, 0.115],
      ]) {
        addLock(head, [x, 0.192, 0.15 - Math.abs(x) * 0.18], [-0.3, x * 1.4, rotZ], 0.056, len, 0.025);
      }
      // 标志性高双髻 + 绯红丝绸发带 + 飘带
      const M_RIBBON = clothMat('#c92d26', { pattern: 'silk', rough: 0.86, rim: 0.26 });
      for (const s of [-1, 1]) {
        head.add(mkMesh(sphere(0.09, 18, 14), M_HAIR, [s * 0.155, 0.22, -0.02], undefined, [1.0, 0.94, 0.95]));
        head.add(mkMesh(new THREE.TorusGeometry(0.064, 0.017, 8, 18), M_RIBBON, [s * 0.155, 0.17, -0.02], [Math.PI / 2, 0, s * 0.25]));
        head.add(mkMesh(sphere(0.022, 10, 8), M_GOLD, [s * 0.195, 0.175, 0.025])); // 发带金珠扣
        const rb = pivot(head, [s * 0.185, 0.165, -0.06]);
        rb.add(mkMesh(new THREE.BoxGeometry(0.032, 0.24, 0.008), M_RIBBON, [0, -0.12, 0]));
        swing.push({ g: rb, base: 0.24, amp: 0.45, lag: 0.07, axis: 'x', cur: 0 });
      }
      break;
    }
    case 'scholarCap': {
      addBaseHair(0.18);
      // 温润书生分缕额发
      addLock(head, [-0.125, 0.165, 0.135], [-0.24, -0.25, -0.2], 0.05, 0.095, 0.02);
      addLock(head, [0.125, 0.165, 0.135], [-0.24, 0.25, 0.2], 0.05, 0.095, 0.02);
      // 明代四方平定书生巾 + 额前玉帽正 + 后垂双巾带
      const M_CAP = clothMat('#24323d', { pattern: 'scholar', rough: 0.9, rim: 0.2 });
      const M_CAP_TRIM = clothMat('#374957', { rough: 0.88 });
      head.add(mkMesh(limb(0.195, 0.21, 0.085), M_CAP, [0, 0.17, -0.015], [-0.08, 0, 0], [1.0, 1, 1.04]));
      head.add(mkMesh(new THREE.BoxGeometry(0.35, 0.145, 0.34), M_CAP, [0, 0.25, -0.025], [-0.1, 0, 0]));
      head.add(mkMesh(new THREE.TorusGeometry(0.205, 0.014, 8, 22), M_CAP_TRIM, [0, 0.135, -0.01], [Math.PI / 2 - 0.08, 0, 0]));
      // 玉帽正
      head.add(mkMesh(new THREE.BoxGeometry(0.038, 0.048, 0.016), clothMat('#7eb89a', { rough: 0.35, rim: 0.35 }), [0, 0.16, 0.205]));
      head.add(mkMesh(new THREE.BoxGeometry(0.046, 0.056, 0.01), M_GOLD, [0, 0.16, 0.2]));
      for (const s of [-1, 1]) {
        const rb = pivot(head, [s * 0.065, 0.16, -0.2]);
        rb.add(mkMesh(new THREE.BoxGeometry(0.05, 0.32, 0.01), M_CAP, [0, -0.16, 0]));
        swing.push({ g: rb, base: 0.15, amp: 0.45, lag: 0.06, axis: 'x', cur: 0 });
      }
      break;
    }
    case 'ladyBun': {
      addBaseHair(0.2);
      // 佟湘玉中分温婉刘海（八字分向两侧，清晰展现凤眼红唇）
      for (const s of [-1, 1]) {
        addLock(head, [s * 0.085, 0.19, 0.145], [-0.26, s * 0.28, s * 0.38], 0.064, 0.11, 0.026);
        addLock(head, [s * 0.15, 0.145, 0.12], [-0.18, s * 0.38, s * 0.24], 0.054, 0.15, 0.022);
      }
      // 关中贵妇层叠高发髻
      head.add(mkMesh(sphere(0.125, 18, 14), M_HAIR, [0, 0.21, -0.1], undefined, [1.22, 0.88, 0.96]));
      head.add(mkMesh(sphere(0.088, 16, 12), M_HAIR, [0, 0.275, -0.04], undefined, [1.05, 0.92, 0.95]));
      // 金步摇 + 红宝石珠钗 + 绢花
      const M_RUBY = metalMat('#cf2c36', { rough: 0.22, metal: 0.3 });
      const M_PEARL = metalMat('#f6f0e4', { rough: 0.22, metal: 0.15 });
      for (const s of [-1, 1]) {
        head.add(mkMesh(limb(0.008, 0.005, 0.3), M_GOLD, [s * 0.08, 0.255, -0.12], [0.4, 0, s * 1.15]));
        head.add(mkMesh(sphere(0.026, 10, 8), M_RUBY, [s * 0.2, 0.315, -0.055]));
        const dangle = pivot(head, [s * 0.195, 0.295, -0.04]);
        dangle.add(mkMesh(limb(0.004, 0.004, 0.11), M_GOLD, [0, -0.055, 0]));
        dangle.add(mkMesh(sphere(0.017, 10, 8), M_PEARL, [0, -0.115, 0]));
        swing.push({ g: dangle, base: 0, amp: 0.38, lag: 0.05, axis: 'z', cur: 0 });
      }
      head.add(mkMesh(sphere(0.038, 12, 10), clothMat('#d93b5e', { pattern: 'silk', rough: 0.85 }), [-0.145, 0.23, 0.02], undefined, [1.1, 0.8, 0.7]));
      break;
    }
    case 'wild': {
      addBaseHair(0.32);
      // 姬无命冷峻乱发：额前锋利碎缕分向两侧 + 披肩散开长发（露出凶狠紫眸）
      addLock(head, [-0.115, 0.19, 0.145], [-0.26, -0.24, -0.24], 0.056, 0.12, 0.028);
      addLock(head, [-0.015, 0.198, 0.162], [-0.34, 0.05, 0.1], 0.042, 0.115, 0.03);
      addLock(head, [0.105, 0.188, 0.142], [-0.24, 0.28, 0.26], 0.056, 0.125, 0.028);
      for (let i = 0; i < 8; i++) {
        const a = Math.PI * (0.58 + (i / 7) * 0.84) + Math.PI / 2;
        const strand = pivot(head, [Math.cos(a) * 0.185, 0.08, Math.sin(a) * 0.185 - 0.01]);
        strand.rotation.y = -a + Math.PI / 2;
        addLock(strand, [0, 0.02, 0], [-0.22, 0, 0], 0.072, 0.38 + (i % 3) * 0.07, -0.03);
        swing.push({ g: strand, base: 0.12, amp: 0.38, lag: 0.05 + i * 0.004, axis: 'x', cur: 0 });
      }
      break;
    }
    case 'oldMaster': {
      head.add(mkMesh(getHairCapGeo(0.76), M_HAIR, [0, 0.008, -0.015]));
      for (const s of [-1, 1]) {
        addLock(head, [s * 0.185, 0.09, 0.06], [0.06, s * 0.32, s * 0.16], 0.064, 0.28, 0.022);
      }
      // 公孙乌龙白发宗师：额前向后背梳 + 鎏金发冠 + 披肩白发
      head.add(mkMesh(sphere(0.085, 16, 12), M_HAIR, [0, 0.25, -0.035]));
      head.add(mkMesh(limb(0.058, 0.074, 0.078), M_GOLD, [0, 0.295, -0.035]));
      head.add(mkMesh(limb(0.008, 0.008, 0.22), M_GOLD, [0, 0.295, -0.035], [0, 0, Math.PI / 2])); // 玉簪横贯
      const back = pivot(head, [0, 0.02, -0.18]);
      for (let i = -2; i <= 2; i++) {
        addLock(back, [i * 0.068, 0.02, 0], [-0.12, i * 0.12, 0], 0.082, 0.42 - Math.abs(i) * 0.03, -0.025);
      }
      swing.push({ g: back, base: 0.06, amp: 0.16, lag: 0.07, axis: 'x', cur: 0 });
      break;
    }
    case 'hood': {
      const M_HOOD = clothMat(spec.robe, { pattern: 'twill', rough: 0.93 });
      head.add(mkMesh(getHairCapGeo(0.68), M_HOOD, [0, 0.012, -0.012], undefined, [1.03, 1.04, 1.04]));
      head.add(mkMesh(new THREE.TorusGeometry(0.205, 0.018, 8, 22), clothMat('#4d2220', { rough: 0.9 }), [0, 0.11, 0], [Math.PI / 2, 0, 0]));
      break;
    }
  }

  // ---------- 专属服化道与精致兵器 ----------
  if (spec.acc.includes('beard')) {
    const beard = pivot(head, [0, -0.145, 0.16]);
    addLock(beard, [0, 0.01, 0.015], [0.06, 0, 0], 0.12, 0.42, 0.03);
    addLock(beard, [-0.05, 0.02, 0.005], [0.05, -0.2, -0.08], 0.075, 0.34, 0.02);
    addLock(beard, [0.05, 0.02, 0.005], [0.05, 0.2, 0.08], 0.075, 0.34, 0.02);
    swing.push({ g: beard, base: -0.08, amp: 0.22, lag: 0.07, axis: 'x', cur: 0 });
    for (const s of [-1, 1]) {
      addLock(head, [s * 0.035, -0.095, 0.195], [0.2, s * 0.4, s * 1.15], 0.042, 0.19, 0.02);
    }
  }
  if (spec.acc.includes('towel')) {
    // 白展堂肩搭立体白毛巾：贴合右肩弧度 + 前后自然垂褶 + 靛蓝织带棉布纹
    const M_TOWEL = clothMat('#f4f0e4', { pattern: 'towel', rough: 0.95, rim: 0.22 });
    // 肩头拱形覆布
    spine.add(mkMesh(new THREE.TorusGeometry(0.068, 0.022, 8, 16, Math.PI), M_TOWEL, [0.14, 0.405, 0], [0, Math.PI / 2, 0], [1.45, 1.0, 2.4]));
    for (const dir of [1, -1]) {
      let parent: THREE.Object3D = pivot(spine, [0.14, 0.405, dir * 0.085]);
      for (let k = 0; k < 3; k++) {
        const seg = pivot(parent, [0, k === 0 ? 0 : -0.1, 0]);
        seg.add(mkMesh(new THREE.BoxGeometry(0.115, 0.108, 0.02), M_TOWEL, [0, -0.052, 0]));
        swing.push({ g: seg, base: dir * (k === 0 ? 0.18 : 0.04), amp: 0.26, lag: 0.05 + k * 0.03, axis: 'x', cur: 0 });
        parent = seg;
      }
    }
  }
  if (spec.acc.includes('fan')) {
    // 吕秀才展开的题字折扇（9 根深竹扇骨 + 宣纸扇面 + 铜铆钉）
    const fanGroup = new THREE.Group();
    fanGroup.position.set(0, 0.01, 0.04);
    fanGroup.rotation.set(-Math.PI / 2 + 0.15, 0, 0);
    const fanPaper = new THREE.Mesh(
      new THREE.RingGeometry(0.085, 0.255, 22, 1, 0, Math.PI),
      new THREE.MeshStandardMaterial({ map: fanTex(), side: THREE.DoubleSide, roughness: 0.9, metalness: 0 }),
    );
    fanPaper.castShadow = true;
    fanGroup.add(fanPaper);
    const M_BAMBOO = clothMat('#4e321b', { rough: 0.72, rim: 0.15 });
    for (let i = 0; i <= 8; i++) {
      const ang = (i / 8) * Math.PI;
      const isEdge = i === 0 || i === 8;
      const rib = mkMesh(
        new THREE.BoxGeometry(isEdge ? 0.014 : 0.007, 0.26, isEdge ? 0.01 : 0.005),
        M_BAMBOO,
        [Math.cos(ang) * 0.13, Math.sin(ang) * 0.13, 0.004],
        [0, 0, ang - Math.PI / 2],
      );
      fanGroup.add(rib);
    }
    fanGroup.add(mkMesh(sphere(0.014, 8, 6), M_GOLD, [0, 0, 0]));
    AR.prop.add(fanGroup);
  }
  if (spec.acc.includes('daggers')) {
    // 姬无命双持精致刺客短刃（锥形血槽刀身 + 紫铜护手 + 缠绳刀柄）
    const bladeGeo = cached('assassin_dagger', () => {
      const s = new THREE.Shape();
      s.moveTo(0, 0);
      s.lineTo(0.022, 0.06);
      s.lineTo(0.015, 0.3);
      s.lineTo(0, 0.39);
      s.lineTo(-0.018, 0.29);
      s.lineTo(-0.022, 0.05);
      s.closePath();
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 });
      g.rotateX(Math.PI / 2);
      g.rotateZ(Math.PI / 2);
      return g;
    });
    const M_BLADE = metalMat('#cfd4e0', { rough: 0.22, metal: 0.88, emissive: '#582e82', ei: 0.35 });
    for (const p of [AL.prop, AR.prop]) {
      p.add(mkMesh(limb(0.015, 0.017, 0.11), clothMat('#2d1c36', { rough: 0.9 }), [0, 0, -0.02], [Math.PI / 2, 0, 0]));
      p.add(mkMesh(new THREE.BoxGeometry(0.018, 0.075, 0.018), M_BRONZE, [0, 0, 0.04]));
      p.add(mkMesh(bladeGeo, M_BLADE, [0, 0, 0.045]));
    }
  }
  if (spec.acc.includes('saber')) {
    // 喽啰腰刀（弧形厚背佩刀 + 铜格 + 红缨）
    const saberGeo = cached('cn_saber', () => {
      const s = new THREE.Shape();
      s.moveTo(0, 0);
      s.lineTo(0.024, 0.04);
      s.quadraticCurveTo(0.032, 0.35, 0.045, 0.54);
      s.lineTo(0.01, 0.62);
      s.quadraticCurveTo(-0.012, 0.42, -0.016, 0.04);
      s.closePath();
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 1 });
      g.rotateX(Math.PI / 2);
      g.rotateZ(Math.PI / 2);
      return g;
    });
    AR.prop.add(mkMesh(limb(0.016, 0.016, 0.12), clothMat('#3a261a', { rough: 0.9 }), [0, 0, -0.03], [Math.PI / 2, 0, 0]));
    AR.prop.add(mkMesh(limb(0.042, 0.042, 0.014), M_BRONZE, [0, 0, 0.035], [Math.PI / 2, 0, 0]));
    AR.prop.add(mkMesh(saberGeo, M_STEEL, [0, 0, 0.04]));
  }
  if (spec.acc.includes('crimsonPalms')) {
    for (const p of [AL.prop, AR.prop]) {
      const glow = new THREE.Mesh(
        sphere(0.075, 12, 10),
        new THREE.MeshBasicMaterial({ color: '#ff522e', transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      glow.position.y = 0.01;
      p.add(glow);
    }
  }

  // ---------- Boss 脚底旋转气环（彻底替换生硬的矩形紫块圆柱） ----------
  let auraRing: THREE.Mesh | undefined;
  if (spec.aura) {
    const ringSize = spec.id === 'gongsun' ? 1.9 : 1.65;
    auraRing = new THREE.Mesh(
      new THREE.PlaneGeometry(ringSize, ringSize),
      new THREE.MeshBasicMaterial({
        map: bossAuraTex(spec.aura),
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    auraRing.rotation.x = -Math.PI / 2;
    auraRing.position.y = 0.045;
    auraRing.renderOrder = 2;
    root.add(auraRing);
  }

  return {
    root,
    body,
    shadow,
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
    auraRing,
    spec,
    lastExpr: '',
  };
}

// ---------------- 程序化动画 ----------------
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
  let hipsY = 0.67,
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
    aLz = 0.16,
    aLy = 0,
    eL = -0.22;
  let aRx = 0.05,
    aRz = -0.16,
    aRy = 0,
    eR = -0.22;
  let lLx = 0,
    lLz = 0.025,
    kL = 0.04;
  let lRx = 0,
    lRz = -0.025,
    kR = 0.04;
  const breath = Math.sin(time * 2.2);

  switch (a.state) {
    case 'idle': {
      spX = 0.02 + breath * 0.022;
      hdX = -breath * 0.025;
      hipsY = 0.67 + breath * 0.006;
      if (heroKind === 'lv') {
        aRx = -0.88;
        eR = -1.15;
        aRz = -0.08;
        aRy = Math.sin(time * 4) * 0.28;
      }
      if (heroKind === 'ji') {
        aLx = -0.32;
        aRx = -0.32;
        eL = eR = -0.88;
        spX = 0.14;
      }
      if (heroKind === 'gongsun') {
        aLx = 0.1;
        aRx = 0.1;
        aLz = 0.32;
        aRz = -0.32;
        eL = eR = -0.38;
        hdX = -0.05;
      }
      break;
    }
    case 'run': {
      const ph = time * (7 + sp * 0.9);
      const s = Math.sin(ph);
      const c = Math.cos(ph);
      const amp = Math.min(1, sp / 6);
      lLx = s * 0.92 * amp;
      lRx = -s * 0.92 * amp;
      kL = (0.22 + Math.max(0, -c) * 1.25) * amp;
      kR = (0.22 + Math.max(0, c) * 1.25) * amp;
      aLx = -s * 0.8 * amp;
      aRx = s * 0.8 * amp;
      eL = eR = -1.05;
      spX = 0.18 * amp;
      spY = s * 0.11 * amp;
      hipsY = 0.67 + Math.abs(c) * 0.05 * amp;
      hdX = -0.1 * amp;
      k = 22;
      if (heroKind === 'bai' && sp > 6.5) {
        aLx = aRx = 0.85;
        eL = eR = -0.55;
        spX = 0.32;
      }
      break;
    }
    case 'jump':
    case 'fall': {
      const up = a.state === 'jump';
      lLx = up ? -0.85 : -0.28;
      kL = up ? 1.15 : 0.38;
      lRx = up ? 0.22 : 0.24;
      kR = up ? 0.55 : 0.28;
      aLz = up ? 1.05 : 0.75;
      aRz = up ? -1.05 : -0.75;
      aLx = aRx = -0.28;
      spX = up ? 0.14 : -0.04;
      if (up && a.step === 2) {
        hipsX = -Math.min(1, t / 0.45) * Math.PI * 2;
        kL = kR = 1.15;
        lLx = lRx = -0.85;
      }
      break;
    }
    case 'roll': {
      // 利落武侠前滚翻 / 燕子抄水：姿态舒展可读，不缩成方块团
      const p = Math.min(1, t / 0.42);
      hipsX = p * Math.PI * 2;
      bodyY = -0.14 * Math.sin(p * Math.PI);
      lLx = -0.85;
      lRx = -0.55;
      kL = 1.15;
      kR = 0.9;
      aLx = -0.75;
      aRx = 0.55;
      aLz = 0.35;
      aRz = -0.35;
      eL = -0.9;
      eR = -0.6;
      spX = 0.38;
      hdX = 0.22;
      k = 36;
      break;
    }
    case 'attack': {
      k = 30;
      const st = a.step;
      if (heroKind === 'lv') {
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
        const p = Math.min(1, t / 0.3);
        hipsY_r = p * Math.PI * 2;
        lRx = -1.45;
        kR = 0.12;
        lLx = 0.2;
        kL = 0.48;
        aLz = 1.25;
        aRz = -1.25;
        hipsY = 0.78;
      }
      break;
    }
    case 'plunge': {
      aLx = aRx = -2.85;
      eL = eR = -0.2;
      lLx = lRx = 0.1;
      kL = kR = 0.55;
      spX = 0.38;
      k = 30;
      break;
    }
    case 'hit': {
      spX = -0.42;
      hdX = -0.32;
      aLx = aRx = -0.55;
      aLz = 0.75;
      aRz = -0.75;
      lLx = -0.28;
      kL = 0.38;
      k = 30;
      break;
    }
    case 'ult': {
      k = 24;
      if (heroKind === 'bai') {
        aRx = -1.6;
        eR = 0;
        aLx = 0.3;
        eL = -1.55;
        aLz = 0.55;
        lLx = -0.85;
        kL = 0.85;
        lRx = 0.68;
        spX = 0.32;
        hipsY = 0.55;
      } else if (heroKind === 'guo') {
        const p = Math.min(1, t / 0.35);
        aLx = aRx = -1.55 * p;
        aLz = 0.25;
        aRz = -0.25;
        eL = eR = -0.05;
        lLx = -0.68;
        kL = 0.78;
        lRx = 0.58;
        spX = 0.25;
        hipsY = 0.55;
      } else if (heroKind === 'lv') {
        aRx = -2.85;
        eR = -0.1;
        aLx = -1.0;
        eL = -1.65;
        hipsY_r = t * 6;
        hipsY = 0.7 + Math.sin(t * 8) * 0.03;
      } else {
        aLx = aRx = -2.5;
        aLz = 0.5;
        aRz = -0.5;
      }
      break;
    }
    case 'climb': {
      const ph = time * 8;
      aLx = -2.55 + Math.sin(ph) * 0.4;
      aRx = -2.55 - Math.sin(ph) * 0.4;
      eL = eR = -0.55;
      lLx = -0.75 + Math.sin(ph) * 0.45;
      lRx = -0.75 - Math.sin(ph) * 0.45;
      kL = kR = 1.1;
      break;
    }
    case 'stunned': {
      J.root.position.x = Math.sin(time * 60) * 0.01;
      return;
    }
    case 'dizzy': {
      aLx = aRx = -2.55;
      aLz = 0.68;
      aRz = -0.68;
      eL = eR = -2.0;
      hdX = 0.2 + Math.sin(time * 6) * 0.14;
      hdZ = Math.cos(time * 6) * 0.18;
      spZ = Math.sin(time * 3) * 0.12;
      kL = kR = 0.38;
      hipsY = 0.62;
      break;
    }
    case 'windup': {
      spX = -0.24;
      spY = 0.48;
      aRx = -2.35;
      aRz = -0.55;
      aLx = -0.95;
      aLz = 0.55;
      lLx = -0.55;
      kL = 0.65;
      lRx = 0.48;
      kR = 0.38;
      hipsY = 0.58;
      if (heroKind === 'gongsun') {
        aLx = aRx = -2.75;
        aLz = 0.4;
        aRz = -0.4;
        eL = eR = -0.38;
        spX = -0.28;
        spY = 0;
      }
      break;
    }
    case 'dash': {
      spX = 0.55;
      aLx = aRx = 1.15;
      eL = eR = -0.2;
      lLx = -0.78;
      kL = 0.78;
      lRx = 0.85;
      kR = 0.45;
      hipsY = 0.55;
      k = 30;
      break;
    }
    case 'dead': {
      hipsX = -Math.PI / 2;
      bodyY = -0.44;
      aLz = 1.35;
      aRz = -1.35;
      k = 6;
      break;
    }
    case 'cheer': {
      aRz = -2.65 + Math.sin(time * 14) * 0.35;
      eR = -0.28;
      aLz = 0.28;
      hdZ = Math.sin(time * 7) * 0.08;
      hipsY = 0.67 + Math.abs(Math.sin(time * 7)) * 0.04;
      break;
    }
    case 'facepalm': {
      aRx = -2.05;
      aRz = 0.32;
      eR = -2.2;
      hdX = 0.32;
      spX = 0.18;
      aLx = 0.2;
      break;
    }
    case 'stomp': {
      const s = Math.sin(time * 18);
      lLx = s > 0 ? -0.68 : 0;
      kL = s > 0 ? 0.95 : 0.1;
      aLz = 0.48;
      aRz = -0.48;
      aLx = aRx = 0.28;
      eL = eR = -0.2;
      hdX = 0.1;
      hdZ = Math.sin(time * 9) * 0.12;
      break;
    }
  }

  J.root.position.x = 0;
  J.hips.position.y = damp(J.hips.position.y, hipsY, k, dt);
  J.body.position.y = damp(J.body.position.y, bodyY, k, dt);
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

  // 接地接触阴影随跳跃/倒地自适应缩放
  const air = a.state === 'jump' || a.state === 'fall' || a.state === 'plunge' ? 0.65 : a.state === 'dead' ? 1.25 : 1.0;
  J.shadow.scale.setScalar(damp(J.shadow.scale.x, air, 10, dt));

  // 衣摆自然摆动
  const moving = Math.min(1, sp / 7);
  for (const f of J.flaps) {
    const front = Math.cos(f.ang);
    const side = Math.sin(f.ang);
    let target = 0.08 + moving * (front < 0 ? 0.52 * -front : 0.05) + Math.sin(time * 9 + f.ang * 2) * 0.045 * (0.3 + moving);
    if (front > 0.3) target = Math.max(target, -Math.min(J.legL.rotation.x, J.legR.rotation.x) * 0.65 * front);
    if (Math.abs(side) > 0.5) target += 0.04;
    if (a.state === 'roll' || a.state === 'jump' || a.state === 'fall' || a.state === 'plunge') target += 0.3;
    if (a.state === 'attack' && a.step === 3) target += 0.55;
    f.g.rotation.x = damp(f.g.rotation.x, target, 14, dt);
  }
  // 毛巾 / 发辫 / 飘带二阶摆动
  for (const s of J.swing) {
    const target = s.base + moving * s.amp + Math.sin(time * (6 + moving * 6) + s.lag * 40) * (0.045 + moving * 0.14);
    s.cur = damp(s.cur, target, 1 / (s.lag + 0.02), dt);
    if (s.axis === 'x') s.g.rotation.x = s.cur;
    else s.g.rotation.z = s.cur;
  }
  // Boss 脚底旋转气环
  if (J.auraRing) {
    const m = J.auraRing.material as THREE.MeshBasicMaterial;
    const boost = a.state === 'windup' ? 0.25 : 0;
    m.opacity = 0.55 + Math.sin(time * 4.5) * 0.15 + boost;
    J.auraRing.rotation.z -= dt * (a.state === 'windup' ? 2.8 : 1.1);
    const pulse = 1 + Math.sin(time * 3.5) * 0.05 + boost * 0.4;
    J.auraRing.scale.setScalar(pulse);
  }
  // 表情切换
  if (a.face !== J.lastExpr) {
    J.faceMat.map = faceTex(J.spec.face, a.face);
    J.faceMat.needsUpdate = true;
    J.lastExpr = a.face;
  }
}

const wp = new THREE.Vector3();

/** 声明式包装：<Rig spec anim kind /> */
export function Rig({ spec, anim, kind, flash }: { spec: CharSpec; anim: AnimRef; kind: string; flash?: { v: number } }) {
  const J = useMemo(() => buildRig(spec), [spec]);
  const tRef = useRef(Math.random() * 10);
  const moteT = useRef(0);
  useFrame((_, dtRaw) => {
    if (isPaused()) return;
    const dt = R.hitstop > 0 ? 0 : Math.min(dtRaw, 0.05);
    tRef.current += dt;
    poseRig(J, anim, dt, tRef.current, kind);
    const s = spec.scale * (flash && flash.v > 0 ? 1 + flash.v * 0.1 : 1);
    J.root.scale.setScalar(s);
    // Boss 脚底上升柔光粒子（替代廉价半透明紫块）
    if (spec.aura && anim.state !== 'dead') {
      moteT.current -= dt;
      if (moteT.current <= 0) {
        moteT.current = anim.state === 'windup' ? 0.08 : 0.22;
        J.root.getWorldPosition(wp);
        const a = Math.random() * Math.PI * 2;
        const r = 0.35 + Math.random() * 0.35;
        wp.x += Math.cos(a) * r;
        wp.y += 0.15 + Math.random() * 0.35;
        wp.z += Math.sin(a) * r;
        fx(spec.id === 'gongsun' ? 'crimson' : 'purple', wp, 1, 0.35);
      }
    }
  });
  return <primitive object={J.root} />;
}
