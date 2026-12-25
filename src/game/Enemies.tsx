/** Enemies.tsx —— 敌人：黑衣喽啰、姬无命（拔刀冲刺 / 扇形飞刀 / 半血上房伏击）、公孙乌龙（隔空掌风 / 红圈拆家震地波） */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { RigidBody, CapsuleCollider, useRapier, type RapierRigidBody, type RapierCollider } from '@react-three/rapier';
import * as THREE from 'three';
import { R, simDt, nid, newAnim, fx, floatText, slash, shake, addTelegraph, killTelegraph, type EnemyKind, type EnemyState, type AnimState } from './runtime';
import { damagePlayer, damageProp, spawnProjectile, tongSay } from './combat';
import { sfx } from './audio';
import { HALL, GALLERY, KITCHEN, ROOF, RIDGE_YUANBAO_X, inHallXZ } from './layout';
import { Rig } from '../characters/Rig';
import { SPECS } from '../characters/specs';
import { ModelSlot } from '../assets/ModelSlot';

const GRAV = 24;
const DEF: Record<EnemyKind, { name: string; hp: number; speed: number; radius: number; height: number; half: number }> = {
  minion: { name: '黑衣喽啰', hp: 120, speed: 4.3, radius: 0.35, height: 1.7, half: 0.5 },
  ji: { name: '姬无命', hp: 1200, speed: 5.4, radius: 0.36, height: 1.75, half: 0.52 },
  gongsun: { name: '公孙乌龙', hp: 2000, speed: 3.3, radius: 0.55, height: 2.5, half: 0.72 },
};

export function spawnEnemy(kind: EnemyKind, at: [number, number, number]) {
  const d = DEF[kind];
  const e: EnemyState = {
    id: nid(),
    kind,
    name: d.name,
    hp: d.hp,
    maxHp: d.hp,
    pos: new THREE.Vector3(...at),
    vel: new THREE.Vector3(),
    yaw: -Math.PI / 2,
    radius: d.radius,
    height: d.height,
    ai: 'enter',
    aiT: 0,
    attackIdx: 0,
    stun: 0,
    vuln: 0,
    dizzy: 0,
    philosophy: 0,
    hitFlash: 0,
    anim: newAnim(),
    body: null,
    target: new THREE.Vector3(),
    telegraph: 0,
    onRoof: false,
    roofLeapDone: false,
    alive: true,
    deadT: 0,
    dashHit: false,
    grounded: true,
  };
  R.enemies.push(e);
  R.ver.enemies++;
  return e;
}

// ---------------- 区域导航（门洞 / 楼梯路点） ----------------
type Zone = 'street' | 'hall' | 'gallery' | 'yard' | 'kitchen' | 'roof';
function zoneOf(p: THREE.Vector3): Zone {
  if (p.y > ROOF.eave - 1.0 && Math.abs(p.x) < HALL.x1 + 1.3 && Math.abs(p.z) < HALL.z1 + 1.3) return 'roof';
  if (inHallXZ(p.x, p.z)) return p.y > 2.2 && p.z < GALLERY.zFront + 0.3 ? 'gallery' : 'hall';
  if (p.x < KITCHEN.x1 && p.z > KITCHEN.z0 && p.z < KITCHEN.z1) return 'kitchen';
  if (p.x < HALL.x1 && p.z < HALL.z0) return 'yard';
  return 'street';
}
const EDGES: { a: Zone; b: Zone; pts: [number, number][] }[] = [
  { a: 'street', b: 'hall', pts: [[13.2, 0], [9.8, 0]] },
  { a: 'street', b: 'yard', pts: [[12.8, -15.75], [9.4, -15.75]] },
  { a: 'hall', b: 'yard', pts: [[-7.5, -6.4], [-7.5, -9.6]] },
  { a: 'hall', b: 'kitchen', pts: [[-9.6, -4.4], [-12.4, -4.4]] },
  { a: 'hall', b: 'gallery', pts: [[8.8, 0.6], [8.8, -4.95], [5.3, -4.95], [5.1, -6.6]] },
];
function route(from: Zone, to: Zone): { edge: number; forward: boolean } | null {
  if (from === to) return null;
  const prev = new Map<Zone, { z: Zone; edge: number; forward: boolean }>();
  const q: Zone[] = [from];
  const seen = new Set<Zone>([from]);
  while (q.length) {
    const z = q.shift()!;
    if (z === to) break;
    EDGES.forEach((e, i) => {
      const n = e.a === z ? e.b : e.b === z ? e.a : null;
      if (n && !seen.has(n)) {
        seen.add(n);
        prev.set(n, { z, edge: i, forward: e.a === z });
        q.push(n);
      }
    });
  }
  if (!prev.has(to)) return null;
  let cur: Zone = to;
  let step = prev.get(cur)!;
  while (step.z !== from) {
    cur = step.z;
    step = prev.get(cur)!;
  }
  return { edge: step.edge, forward: step.forward };
}

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();

function EnemyActor({ e }: { e: EnemyState }) {
  const body = useRef<RapierRigidBody>(null);
  const col = useRef<RapierCollider>(null);
  const vis = useRef<THREE.Group>(null);
  const bar = useRef<THREE.Group>(null);
  const barFill = useRef<THREE.Mesh>(null);
  const flash = useMemo(() => ({ v: 0 }), []);
  const camera = useThree((s) => s.camera);
  const { world, rapier } = useRapier();
  const d = DEF[e.kind];
  const kcc = useMemo(() => {
    const c = world.createCharacterController(0.06);
    c.enableAutostep(0.42, 0.2, true);
    c.enableSnapToGround(0.3);
    c.setMaxSlopeClimbAngle((52 * Math.PI) / 180);
    c.setSlideEnabled(true);
    c.setApplyImpulsesToDynamicBodies(true);
    (c as unknown as { setCharacterMass?: (m: number) => void }).setCharacterMass?.(e.kind === 'gongsun' ? 160 : 70);
    return c;
  }, [world, e.kind]);
  useEffect(() => {
    e.body = body.current;
    return () => {
      world.removeCharacterController(kcc);
      e.body = null;
    };
  }, [e, world, kcc]);

  const M = useRef({
    cd: 1.2 + Math.random(),
    nav: null as null | { edge: number; forward: boolean; idx: number; from: Zone; to: Zone },
    leapT: 0,
    leapDur: 1,
    leapArc: 3.2,
    roofT: 0,
    playerRoofT: 0,
    knifeT: 1.5,
    dashDir: new THREE.Vector3(),
    dashLeft: 0,
    lastPhase: 0,
    stuckT: 0,
    stuckAnchor: e.pos.clone(),
    unstuckCd: 0,
  });

  const setState = (ai: string, anim?: AnimState) => {
    e.ai = ai;
    e.aiT = 0;
    if (anim && e.anim.state !== anim) {
      e.anim.state = anim;
      e.anim.t = 0;
    }
  };

  useFrame((_, raw) => {
    const b = body.current;
    const c = col.current;
    if (!b || !c) return;
    const dt = simDt(raw);
    flash.v = e.hitFlash > 0 ? 1 : Math.max(0, flash.v - raw * 6);
    syncVisual();
    if (dt === 0) return;
    const m = M.current;
    e.aiT += dt;
    e.anim.t += dt;
    e.hitFlash = Math.max(0, e.hitFlash - dt);
    e.vuln = Math.max(0, e.vuln - dt);
    m.cd = Math.max(0, m.cd - dt);
    m.unstuckCd = Math.max(0, m.unstuckCd - dt);
    const pp = R.playerPos;
    const toP = tmp.set(pp.x - e.pos.x, 0, pp.z - e.pos.z);
    const dist = toP.length();
    const dirP = dist > 0.01 ? toP.clone().divideScalar(dist) : new THREE.Vector3(0, 0, 1);
    const playing = (R.stage === 'stage1' || R.stage === 'stage2') && !R.debugShot;
    const move = new THREE.Vector3();
    let face: number | null = null;

    // ---- 死亡 ----
    if (!e.alive) {
      e.deadT += dt;
      e.anim.state = 'dead';
      physics(move, false);
      return;
    }

    // ---- 跳跃（上房 / 下房 / 脱困轻功） ----
    if (e.ai === 'leap' && e.leapFrom && e.leapTo) {
      m.leapT += dt;
      const k = Math.min(1, m.leapT / m.leapDur);
      tmp2.lerpVectors(e.leapFrom, e.leapTo, k);
      tmp2.y += Math.sin(k * Math.PI) * m.leapArc;
      e.pos.copy(tmp2);
      e.yaw = Math.atan2(e.leapTo.x - e.leapFrom.x, e.leapTo.z - e.leapFrom.z);
      e.anim.state = k < 0.5 ? 'jump' : 'fall';
      if (Math.random() < 0.5) slash({ kind: 'ghost', pos: e.pos.clone(), yaw: e.yaw, dur: 0.3, color: e.kind === 'ji' ? '#5b2a7a' : '#7a1a1a', radius: 1, arc: 0, tilt: 0 });
      b.setNextKinematicTranslation({ x: e.pos.x, y: e.pos.y, z: e.pos.z });
      if (k >= 1) {
        e.onRoof = e.leapTo.y > ROOF.eave - 0.5;
        e.vel.set(0, 0, 0);
        fx('dust', e.pos, 14, 1.2);
        sfx.slam();
        if (e.onRoof && e.kind === 'ji' && !R.onRoof) setState('roofIdle', 'idle');
        else setState('recover', 'idle');
        m.cd = 0.8;
      }
      return;
    }

    // ---- 定身 / 哲学宕机 ----
    if (e.stun > 0) {
      e.stun -= dt;
      e.anim.state = 'stunned';
      e.anim.face = 'hurt';
      if (e.stun <= 0) setState('recover', 'idle');
      physics(move, true);
      return;
    }
    if (e.dizzy > 0) {
      e.dizzy -= dt;
      e.anim.state = 'dizzy';
      e.anim.face = 'dizzy';
      if (Math.random() < dt * 3) floatText(['我是谁？', '我在哪？', '……', '人生的意义？'][Math.floor(Math.random() * 4)], e.pos.clone().setY(e.pos.y + e.height + 0.4), 'bubble', 1.0);
      if (e.dizzy <= 0) setState('recover', 'idle');
      physics(move, true);
      return;
    }

    if (!playing) {
      e.anim.state = 'idle';
      physics(move, true);
      return;
    }

    // ---- 公共：上房判定 ----
    const playerZone = R.onRoof ? 'roof' : zoneOf(pp);
    if (R.onRoof) m.playerRoofT += dt;
    else m.playerRoofT = 0;

    if (e.kind === 'ji' && !e.roofLeapDone && e.hp <= e.maxHp * 0.5 && !e.ai.endsWith('Wind') && e.ai !== 'dash') {
      e.roofLeapDone = true;
      if (e.telegraph) killTelegraph(e.telegraph);
      e.telegraph = 0;
      const rx = RIDGE_YUANBAO_X.reduce((best, x) => (Math.abs(x - e.pos.x) < Math.abs(best - e.pos.x) ? x : best), 0) + 2;
      startLeap(new THREE.Vector3(THREE.MathUtils.clamp(rx, -9, 9), ROOF.ridge + 0.22, 0), 1.2);
      floatText('想抓我？上房来啊！', e.pos.clone().setY(e.pos.y + 2.4), 'shout', 2.2);
      tongSay('姬无命上房了！快从后院木梯上去！', 'stomp', true);
      return;
    }
    if (e.kind === 'gongsun' && !e.onRoof && m.playerRoofT > 6 && e.ai === 'approach') {
      startLeap(new THREE.Vector3(THREE.MathUtils.clamp(pp.x, -9, 9), ROOF.ridge + 0.22, 0), 1.3);
      floatText('上房？老夫也会轻功！', e.pos.clone().setY(e.pos.y + 3), 'shout', 2);
      return;
    }
    if (e.onRoof && !R.onRoof && e.ai !== 'roofIdle' && (e.kind === 'gongsun' || e.ai === 'approach')) {
      m.roofT += dt;
      if (e.kind === 'gongsun' ? m.roofT > 3 : m.roofT > 1.5) {
        m.roofT = 0;
        if (e.kind === 'ji') setState('roofIdle', 'idle');
        else jumpDown();
        return;
      }
    }

    // ---- 状态机 ----
    switch (e.ai) {
      case 'enter':
      case 'approach': {
        e.anim.face = 'normal';
        const tgt = navTarget(playerZone);
        const want = e.kind === 'gongsun' ? 2.2 : e.kind === 'ji' ? 1.6 : 1.3;
        let dl = 0;
        if (tgt) {
          tmp2.set(tgt.x - e.pos.x, 0, tgt.z - e.pos.z);
          dl = tmp2.length();
          if (dl > (tgt === pp ? want : 0.1)) move.copy(tmp2.divideScalar(dl)).multiplyScalar(d.speed * (e.ai === 'enter' ? 0.8 : 1));
        }
        // Boss 追击脱困兜底：持续 1.5s 位移 < 0.3m 时，朝当前目标路点做一次短距离轻功跃出
        if (e.kind !== 'minion' && tgt && move.lengthSq() > 0.25) {
          const moved = Math.hypot(e.pos.x - m.stuckAnchor.x, e.pos.z - m.stuckAnchor.z);
          if (moved >= 0.3) {
            m.stuckT = 0;
            m.stuckAnchor.copy(e.pos);
          } else {
            m.stuckT += dt;
            if (m.stuckT >= 1.5 && m.unstuckCd <= 0) {
              const step = Math.min(dl, 2.8);
              const nx = dl > 0.01 ? (tgt.x - e.pos.x) / dl : Math.sin(e.yaw);
              const nz = dl > 0.01 ? (tgt.z - e.pos.z) / dl : Math.cos(e.yaw);
              const dest = new THREE.Vector3(
                THREE.MathUtils.clamp(e.pos.x + nx * step, -16, 27),
                e.onRoof ? e.pos.y : Math.max(0.05, tgt.y),
                THREE.MathUtils.clamp(e.pos.z + nz * step, -20.5, 20.5),
              );
              m.stuckT = 0;
              m.unstuckCd = 2.6;
              m.stuckAnchor.copy(dest);
              startLeap(dest, 0.52, 1.6);
              return;
            }
          }
        } else {
          m.stuckT = 0;
          m.stuckAnchor.copy(e.pos);
        }
        if (move.lengthSq() > 0.01) face = Math.atan2(move.x, move.z);
        else face = Math.atan2(dirP.x, dirP.z);
        e.anim.state = move.lengthSq() > 0.1 ? 'run' : 'idle';
        if (e.ai === 'enter' && (dist < 14 || e.aiT > 6)) setState('approach');
        if (m.cd <= 0 && e.ai === 'approach' && sameLevel()) chooseAttack();
        break;
      }
      case 'roofIdle': {
        e.anim.state = 'idle';
        face = Math.atan2(dirP.x, dirP.z);
        m.knifeT -= dt;
        if (R.onRoof) {
          setState('approach');
          break;
        }
        if (m.knifeT <= 0) {
          m.knifeT = 2.1;
          e.anim.state = 'attack';
          e.anim.step = 2;
          e.anim.t = 0;
          for (let i = -1; i <= 1; i++) {
            const from = e.pos.clone().setY(e.pos.y + 1.3);
            const dir = new THREE.Vector3(pp.x - from.x, pp.y + 0.9 - from.y, pp.z - from.z).normalize();
            dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), i * 0.18);
            spawnProjectile({ kind: 'knife', owner: 'enemy', pos: from, vel: dir.multiplyScalar(17), life: 2.2, dmg: 7, radius: 0.25 });
          }
          sfx.swing();
        }
        if (e.aiT > 20) {
          floatText('不陪你们玩了！', e.pos.clone().setY(e.pos.y + 2.4), 'shout', 1.6);
          jumpDown();
        }
        break;
      }
      case 'hit': {
        e.anim.state = 'hit';
        if (e.aiT > 0.35) setState('approach');
        break;
      }
      case 'recover': {
        e.anim.state = 'idle';
        face = Math.atan2(dirP.x, dirP.z);
        if (e.aiT > (e.kind === 'gongsun' ? 0.8 : 0.6)) setState('approach');
        break;
      }
      // ---------- 喽啰 ----------
      case 'mWind': {
        e.anim.state = 'windup';
        e.anim.face = 'angry';
        face = Math.atan2(e.target.x, e.target.z);
        if (e.aiT > 0.45) {
          e.anim.state = 'attack';
          e.anim.step = 1;
          e.anim.t = 0;
          slash({ kind: 'slash', pos: e.pos.clone().setY(e.pos.y + 1), yaw: e.yaw, dur: 0.2, color: '#9a7ab8', radius: 1.8, arc: 1.8, tilt: 0.3 });
          sfx.swing();
          if (inFront(1.9, 1.9)) damagePlayer(8, e.pos, 5);
          endAttack(1.2 + Math.random() * 0.8);
        }
        break;
      }
      // ---------- 姬无命 ----------
      case 'slashWind': {
        e.anim.state = 'windup';
        face = Math.atan2(e.target.x, e.target.z);
        if (e.aiT > 0.4) {
          e.anim.state = 'attack';
          e.anim.step = 3;
          e.anim.t = 0;
          slash({ kind: 'slash', pos: e.pos.clone().setY(e.pos.y + 1), yaw: e.yaw, dur: 0.22, color: '#b06ae0', radius: 2.6, arc: 2.4, tilt: -0.3 });
          sfx.swing();
          if (inFront(2.7, 2.4)) damagePlayer(12, e.pos, 7);
          endAttack(1.0);
        }
        break;
      }
      case 'dashWind': {
        e.anim.state = 'windup';
        e.anim.face = 'angry';
        face = Math.atan2(m.dashDir.x, m.dashDir.z);
        if (e.aiT > 0.8) {
          killTelegraph(e.telegraph);
          e.telegraph = 0;
          setState('dash', 'dash');
          e.dashHit = false;
          sfx.swing();
          floatText('拔刀斩！', e.pos.clone().setY(e.pos.y + 2.2), 'shout', 0.9);
        }
        break;
      }
      case 'dash': {
        face = Math.atan2(m.dashDir.x, m.dashDir.z);
        move.copy(m.dashDir).multiplyScalar(22);
        m.dashLeft -= 22 * dt;
        if (Math.random() < 0.7) slash({ kind: 'ghost', pos: e.pos.clone(), yaw: e.yaw, dur: 0.3, color: '#5b2a7a', radius: 1, arc: 0, tilt: 0 });
        if (!e.dashHit && dist < 1.5 && Math.abs(pp.y - e.pos.y) < 1.6) {
          e.dashHit = true;
          damagePlayer(16, e.pos.clone().addScaledVector(m.dashDir, -1), 9);
        }
        if (m.dashLeft <= 0) {
          slash({ kind: 'slash', pos: e.pos.clone().setY(e.pos.y + 1), yaw: e.yaw, dur: 0.25, color: '#b06ae0', radius: 2.0, arc: 2.6, tilt: 0 });
          endAttack(1.0);
          e.anim.state = 'attack';
          e.anim.step = 3;
          e.anim.t = 0;
        }
        break;
      }
      case 'knifeWind': {
        e.anim.state = 'windup';
        face = Math.atan2(e.target.x, e.target.z);
        if (e.aiT > 0.7) {
          killTelegraph(e.telegraph);
          e.telegraph = 0;
          e.anim.state = 'attack';
          e.anim.step = 2;
          e.anim.t = 0;
          for (let i = -2; i <= 2; i++) {
            const yy = e.yaw + i * 0.24;
            const dir = new THREE.Vector3(Math.sin(yy), 0, Math.cos(yy));
            if (Math.abs(pp.y - e.pos.y) > 1) dir.y = THREE.MathUtils.clamp((pp.y - e.pos.y) / Math.max(dist, 1), -0.6, 0.6);
            spawnProjectile({ kind: 'knife', owner: 'enemy', pos: e.pos.clone().setY(e.pos.y + 1.2), vel: dir.normalize().multiplyScalar(16), life: 1.1, dmg: 9, radius: 0.25 });
          }
          sfx.swing();
          floatText('飞刀！', e.pos.clone().setY(e.pos.y + 2.2), 'shout', 0.8);
          endAttack(0.9);
        }
        break;
      }
      // ---------- 公孙乌龙 ----------
      case 'palmWind': {
        e.anim.state = 'windup';
        e.anim.face = 'angry';
        face = Math.atan2(e.target.x, e.target.z);
        if (e.aiT > 1.0) {
          killTelegraph(e.telegraph);
          e.telegraph = 0;
          e.anim.state = 'attack';
          e.anim.step = 3;
          e.anim.t = 0;
          const dir = new THREE.Vector3(e.target.x, 0, e.target.z).normalize();
          spawnProjectile({ kind: 'palm', owner: 'enemy', pos: e.pos.clone().setY(e.pos.y + 1.3).addScaledVector(dir, 0.8), vel: dir.multiplyScalar(14), life: 1.2, dmg: 22, radius: 0.95 });
          floatText('隔空掌！', e.pos.clone().setY(e.pos.y + 3.1), 'shout', 1.0);
          sfx.wave();
          shake(0.2);
          endAttack(1.4);
        }
        break;
      }
      case 'meleeWind': {
        e.anim.state = 'windup';
        face = Math.atan2(e.target.x, e.target.z);
        if (e.aiT > 0.6) {
          killTelegraph(e.telegraph);
          e.telegraph = 0;
          e.anim.state = 'attack';
          e.anim.step = 2;
          e.anim.t = 0;
          slash({ kind: 'wave', pos: e.pos.clone().setY(e.pos.y + 1.0), yaw: e.yaw, dur: 0.3, color: '#d0302a', radius: 3.2, arc: 1.8, tilt: 0 });
          if (inFront(3.4, 1.9)) damagePlayer(15, e.pos, 10);
          pushProps(e.pos, 3.6, 1.9, 9, 12);
          sfx.hit(true);
          shake(0.3);
          endAttack(1.2);
        }
        break;
      }
      case 'slamWind': {
        e.anim.state = 'windup';
        e.anim.face = 'angry';
        if (Math.random() < dt * 30) fx('crimson', e.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, 0.2, (Math.random() - 0.5) * 3)), 1, 1);
        if (e.aiT > 2.0) {
          killTelegraph(e.telegraph);
          e.telegraph = 0;
          e.anim.state = 'attack';
          e.anim.step = 3;
          e.anim.t = 0;
          slam();
          endAttack(1.8);
        }
        break;
      }
      default:
        setState('approach');
    }

    if (face !== null) {
      let dd = face - e.yaw;
      while (dd > Math.PI) dd -= Math.PI * 2;
      while (dd < -Math.PI) dd += Math.PI * 2;
      e.yaw += dd * (1 - Math.exp(-(e.ai === 'dash' ? 30 : 10) * dt));
    }
    // 互相分离
    for (const o of R.enemies) {
      if (o === e || !o.alive) continue;
      tmp2.set(e.pos.x - o.pos.x, 0, e.pos.z - o.pos.z);
      const dl = tmp2.length();
      const minD = e.radius + o.radius + 0.5;
      if (dl < minD && dl > 0.001) move.addScaledVector(tmp2.divideScalar(dl), (minD - dl) * 4);
    }
    physics(move, false);

    // ================== helpers ==================
    function sameLevel() {
      return Math.abs(pp.y - e.pos.y) < 2.4 || (e.kind === 'gongsun' && dist < 9);
    }
    function inFront(range: number, arc: number) {
      if (dist > range + 0.35 || Math.abs(pp.y - e.pos.y) > 1.8) return false;
      const dot = (toP.x * Math.sin(e.yaw) + toP.z * Math.cos(e.yaw)) / Math.max(dist, 0.01);
      return dist < 0.8 || dot > Math.cos(arc / 2);
    }
    function endAttack(cd: number) {
      m.cd = cd * (0.85 + Math.random() * 0.3);
      setState('recover');
    }
    function chooseAttack() {
      e.target.copy(dirP);
      if (e.kind === 'minion') {
        if (dist < 1.9) setState('mWind', 'windup');
        return;
      }
      if (e.kind === 'ji') {
        if (dist < 2.4) {
          e.telegraph = addTelegraph({ kind: 'sector', pos: e.pos.clone(), dir: Math.atan2(dirP.x, dirP.z), radius: 2.7, width: 2.4, dur: 0.4, color: '#ff3020' });
          setState('slashWind', 'windup');
          return;
        }
        if (dist > 11) return;
        e.attackIdx++;
        if (e.attackIdx % 2 === 1) {
          const len = Math.min(dist + 3, 13);
          m.dashDir.copy(dirP);
          m.dashLeft = len;
          e.telegraph = addTelegraph({ kind: 'line', pos: e.pos.clone(), dir: Math.atan2(dirP.x, dirP.z), radius: len, width: 1.6, dur: 0.8, color: '#ff3020' });
          setState('dashWind', 'windup');
          sfx.warn();
        } else {
          e.telegraph = addTelegraph({ kind: 'sector', pos: e.pos.clone(), dir: Math.atan2(dirP.x, dirP.z), radius: 12, width: 1.25, dur: 0.7, color: '#ff3020' });
          setState('knifeWind', 'windup');
          sfx.warn();
        }
        return;
      }
      // 公孙乌龙
      e.attackIdx++;
      if (e.attackIdx % 3 === 0 || (dist < 6 && Math.random() < 0.3)) {
        e.telegraph = addTelegraph({ kind: 'circle', pos: e.pos.clone(), dir: 0, radius: 7, width: 0, dur: 2.0, color: '#ff2010' });
        setState('slamWind', 'windup');
        floatText('老夫这一掌，拆你整座客栈！', e.pos.clone().setY(e.pos.y + 3.2), 'shout', 2.0);
        if (inHallXZ(e.pos.x, e.pos.z)) tongSay('他要拆房子了！快打断他！展堂——点他！', 'stomp', true);
        sfx.warn();
      } else if (dist < 3.2) {
        e.telegraph = addTelegraph({ kind: 'sector', pos: e.pos.clone(), dir: Math.atan2(dirP.x, dirP.z), radius: 3.4, width: 1.9, dur: 0.6, color: '#ff3020' });
        setState('meleeWind', 'windup');
      } else if (dist < 17) {
        e.telegraph = addTelegraph({ kind: 'line', pos: e.pos.clone(), dir: Math.atan2(dirP.x, dirP.z), radius: 16, width: 2.4, dur: 1.0, color: '#ff3020' });
        setState('palmWind', 'windup');
        sfx.warn();
      }
    }
    function slam() {
      const R0 = 7;
      slash({ kind: 'ring', pos: e.pos.clone().setY(e.pos.y + 0.1), yaw: 0, dur: 0.6, color: '#ff3a2a', radius: R0, arc: Math.PI * 2, tilt: 0 });
      fx('dust', e.pos.clone().setY(0.2), 50, 2.6);
      fx('crimson', e.pos.clone().setY(0.5), 30, 2);
      shake(0.9);
      sfx.slam();
      sfx.gong();
      floatText('拆家震地波！！', e.pos.clone().setY(e.pos.y + 3.2), 'shout', 1.6);
      const pd = Math.hypot(pp.x - e.pos.x, pp.z - e.pos.z);
      if (pd < R0 && pp.y - e.pos.y < 1.4 && pp.y - e.pos.y > -1.5) damagePlayer(28, e.pos, 14);
      pushProps(e.pos, R0 + 0.5, Math.PI * 2, 6, 40, 9);
      if (inHallXZ(e.pos.x, e.pos.z)) {
        R.integrity = Math.max(0, R.integrity - 4);
        floatText('完好度 -4%', e.pos.clone().setY(e.pos.y + 2.4), 'heal', 1.4);
        tongSay('low', 'stomp', true);
      } else if (Math.random() < 0.5) tongSay('street', 'cheer');
    }
    function pushProps(from: THREE.Vector3, range: number, arc: number, power: number, dmg: number, up = 4) {
      for (const p of R.props.values()) {
        if (!p.alive || !p.body) continue;
        const t = p.body.translation();
        const dx = t.x - from.x,
          dz = t.z - from.z;
        const dl = Math.hypot(dx, dz);
        if (dl > range || Math.abs(t.y - from.y) > 2.5) continue;
        if (arc < Math.PI * 2 && dl > 0.3 && (dx * Math.sin(e.yaw) + dz * Math.cos(e.yaw)) / dl < Math.cos(arc / 2)) continue;
        const mass = p.body.mass();
        const nx = dl > 0.01 ? dx / dl : 0,
          nz = dl > 0.01 ? dz / dl : 0;
        p.body.applyTorqueImpulse({ x: (Math.random() - 0.5) * mass * 3, y: (Math.random() - 0.5) * mass * 3, z: (Math.random() - 0.5) * mass * 3 }, true);
        damageProp(p, dmg, new THREE.Vector3(nx * power * mass, up * mass, nz * power * mass));
      }
    }
    function startLeap(to: THREE.Vector3, dur: number, arc = 3.2) {
      e.leapFrom = e.pos.clone();
      e.leapTo = to;
      m.leapT = 0;
      m.leapDur = dur;
      m.leapArc = arc;
      setState('leap', 'jump');
      sfx.jump();
    }
    function jumpDown() {
      const tx = THREE.MathUtils.clamp(pp.x + (Math.random() - 0.5) * 4, -9, 20);
      const tz = THREE.MathUtils.clamp(pp.z + (Math.random() - 0.5) * 4, -7, 7);
      startLeap(new THREE.Vector3(tx, Math.max(0, pp.y), tz), 1.1);
      e.onRoof = false;
    }
    function navTarget(pz: Zone): THREE.Vector3 | null {
      const ez = e.onRoof ? 'roof' : zoneOf(e.pos);
      if (ez === pz || pz === 'roof' || ez === 'roof') {
        m.nav = null;
        if (pz === 'roof' && ez !== 'roof') {
          // 够不着屋顶：在檐下徘徊
          return new THREE.Vector3(THREE.MathUtils.clamp(pp.x, -10, 10), 0, pp.z > 0 ? 7 : -9.6);
        }
        return pp;
      }
      if (!m.nav || m.nav.from !== ez || m.nav.to !== pz) {
        const r = route(ez, pz);
        if (!r) return pp;
        m.nav = { ...r, idx: 0, from: ez, to: pz };
      }
      const edge = EDGES[m.nav.edge];
      const pts = m.nav.forward ? edge.pts : [...edge.pts].reverse();
      while (m.nav.idx < pts.length) {
        const [x, z] = pts[m.nav.idx];
        if (Math.hypot(x - e.pos.x, z - e.pos.z) < 0.7) m.nav.idx++;
        else return new THREE.Vector3(x, 0, z);
      }
      m.nav = null;
      return pp;
    }
    function physics(mv: THREE.Vector3, frozen: boolean) {
      // 击退衰减 + 重力
      e.vel.x *= Math.exp(-5 * dt);
      e.vel.z *= Math.exp(-5 * dt);
      e.vel.y -= GRAV * dt;
      if (e.vel.y < -30) e.vel.y = -30;
      const dx = (frozen ? 0 : mv.x) + e.vel.x;
      const dz = (frozen ? 0 : mv.z) + e.vel.z;
      const cur = b!.translation();
      kcc.computeColliderMovement(c!, { x: dx * dt, y: e.vel.y * dt, z: dz * dt }, rapier.QueryFilterFlags.EXCLUDE_SENSORS);
      const r = kcc.computedMovement();
      e.pos.set(cur.x + r.x, cur.y + r.y, cur.z + r.z);
      e.grounded = kcc.computedGrounded();
      if (e.grounded && e.vel.y < 0) e.vel.y = -1;
      if (e.pos.y < -6) {
        e.pos.set(18, 0.5, 0);
        e.vel.set(0, 0, 0);
      }
      b!.setNextKinematicTranslation({ x: e.pos.x, y: e.pos.y, z: e.pos.z });
      e.anim.speed = Math.hypot(dx, dz);
    }
  }, -2);

  function syncVisual() {
    const g = vis.current;
    if (g) {
      g.position.copy(e.pos);
      g.rotation.y = e.yaw;
      g.visible = !(e.deadT > 2.2 && Math.floor(e.deadT * 12) % 2 === 0);
    }
    if (bar.current && barFill.current) {
      bar.current.position.set(e.pos.x, e.pos.y + e.height + 0.35, e.pos.z);
      bar.current.quaternion.copy(camera.quaternion);
      const k = Math.max(0, e.hp / e.maxHp);
      barFill.current.scale.x = Math.max(0.001, k);
      barFill.current.position.x = -(1 - k) * 0.45;
      bar.current.visible = e.alive && e.kind === 'minion';
    }
  }

  return (
    <>
      <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[e.pos.x, e.pos.y, e.pos.z]}>
        <CapsuleCollider ref={col} args={[d.half, d.radius]} position={[0, d.half + d.radius + 0.02, 0]} />
      </RigidBody>
      <group ref={vis}>
        <ModelSlot id={e.kind} fallback={<Rig spec={SPECS[e.kind]} anim={e.anim} kind={e.kind} flash={flash} />} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
          <circleGeometry args={[e.radius + 0.15, 20]} />
          <meshBasicMaterial color={e.kind === 'minion' ? '#000000' : e.kind === 'ji' ? '#3a1050' : '#500a0a'} transparent opacity={0.3} depthWrite={false} />
        </mesh>
      </group>
      <group ref={bar}>
        <mesh>
          <planeGeometry args={[0.94, 0.11]} />
          <meshBasicMaterial color="#1a0f0a" transparent opacity={0.75} depthTest={false} />
        </mesh>
        <mesh ref={barFill} position={[0, 0, 0.001]}>
          <planeGeometry args={[0.9, 0.07]} />
          <meshBasicMaterial color="#d23a2a" depthTest={false} />
        </mesh>
      </group>
    </>
  );
}

/** 敌人列表：R.ver.enemies 变化时重渲染；死亡 3 秒后移除 */
export function Enemies() {
  const [, setV] = useState(0);
  const seen = useRef(-1);
  useFrame(() => {
    const before = R.enemies.length;
    R.enemies = R.enemies.filter((e) => e.alive || e.deadT < 3);
    if (R.enemies.length !== before) R.ver.enemies++;
    if (seen.current !== R.ver.enemies) {
      seen.current = R.ver.enemies;
      setV(R.ver.enemies);
    }
  });
  return (
    <>
      {R.enemies.map((e) => (
        <EnemyActor key={e.id} e={e} />
      ))}
    </>
  );
}
