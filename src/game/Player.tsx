/** Player.tsx —— 玩家：Rapier 角色控制器移动、二段跳、翻滚无敌帧、三段连招、下劈、三位英雄绝招、爬梯、切人 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RigidBody, CapsuleCollider, useRapier, type RapierRigidBody, type RapierCollider } from '@react-three/rapier';
import * as THREE from 'three';
import { R, simDt, fx, floatText, slash, shake, hitstop, heroOrder, type HeroId, type AnimState, type EnemyState } from './runtime';
import { isDown, consume } from './input';
import { sfx } from './audio';
import { areaHit, damageEnemy, spawnProjectile, switchHero, tongSay } from './combat';
import { LADDER, inHallXZ, HALL, ROOF } from './layout';
import { Rig } from '../characters/Rig';
import { SPECS, HERO_COLORS } from '../characters/specs';
import { ModelSlot } from '../assets/ModelSlot';

const GRAVITY = 24;
const SPEED: Record<HeroId, number> = { bai: 7.2, guo: 6.2, lv: 5.7 };
const ATK_DUR = [0.32, 0.34, 0.5];
const GLYPHS = '子曰学而时习之不亦说乎仁义礼智信温良恭俭让知之为知之';
const SLASH_COLOR: Record<HeroId, string> = { bai: '#fff3d6', guo: '#ffc35a', lv: '#ffe08a' };

const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const fwd = new THREE.Vector3();

function angleLerp(a: number, b: number, t: number) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

/** 软锁定：前方锥形内最近的敌人 */
export function nearestEnemy(from: THREE.Vector3, maxDist: number, yaw?: number, cone = Math.PI): EnemyState | null {
  let best: EnemyState | null = null;
  let bestScore = Infinity;
  for (const e of R.enemies) {
    if (!e.alive) continue;
    const dx = e.pos.x - from.x;
    const dz = e.pos.z - from.z;
    const d = Math.hypot(dx, dz);
    if (d > maxDist) continue;
    if (yaw !== undefined && d > 0.5) {
      const dot = (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d;
      if (dot < Math.cos(cone / 2)) continue;
    }
    const score = d - (e.kind !== 'minion' ? 2.5 : 0) + Math.abs(e.pos.y - from.y) * 0.8;
    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

export function Player() {
  const body = useRef<RapierRigidBody>(null);
  const col = useRef<RapierCollider>(null);
  const vis = useRef<THREE.Group>(null);
  const heroGroups = useRef<Record<HeroId, THREE.Group | null>>({ bai: null, guo: null, lv: null });
  const { world, rapier } = useRapier();
  const flash = useMemo(() => ({ v: 0 }), []);

  const kcc = useMemo(() => {
    const c = world.createCharacterController(0.06);
    c.setUp({ x: 0, y: 1, z: 0 });
    c.enableAutostep(0.42, 0.2, true);
    c.enableSnapToGround(0.3);
    c.setMaxSlopeClimbAngle((52 * Math.PI) / 180);
    c.setMinSlopeSlideAngle((62 * Math.PI) / 180);
    c.setSlideEnabled(true);
    c.setApplyImpulsesToDynamicBodies(true);
    (c as unknown as { setCharacterMass?: (m: number) => void }).setCharacterMass?.(70);
    return c;
  }, [world]);
  useEffect(() => () => world.removeCharacterController(kcc), [world, kcc]);

  const S = useRef({
    vy: 0,
    knock: new THREE.Vector3(),
    jumps: 0,
    coyote: 0,
    rollT: 0,
    rollCd: 0,
    rollDir: new THREE.Vector3(),
    ghostT: 0,
    atkT: 0,
    atkStep: 0,
    atkQueued: false,
    atkHit: false,
    comboWindow: 0,
    plunge: false,
    ultT: 0,
    ultHero: 'bai' as HeroId,
    ultFired: false,
    ultTarget: null as EnemyState | null,
    ultFrom: new THREE.Vector3(),
    ultTo: new THREE.Vector3(),
    glyphT: 0,
    climbing: false,
    hitT: 0,
    airT: 0,
    lastActive: 'bai' as HeroId,
    stepT: 0,
    lastDmg: 0,
    dash: new THREE.Vector3(),
  });

  const setAnim = (st: AnimState) => {
    const a = R.playerAnim;
    if (a.state !== st) {
      a.state = st;
      a.t = 0;
    }
  };

  useFrame((_, raw) => {
    const b = body.current;
    const c = col.current;
    if (!b || !c) return;
    const s = S.current;
    const dt = simDt(raw);
    const a = R.playerAnim;
    const hero = R.active;
    const H = R.heroes[hero];
    flash.v = Math.max(0, flash.v - raw * 4);

    // ---- 可见英雄 ----
    for (const id of heroOrder) {
      const g = heroGroups.current[id];
      if (g) g.visible = id === hero && R.debugShot !== 'heroes';
    }
    if (s.lastActive !== hero) {
      s.lastActive = hero;
      s.atkT = 0;
      s.atkStep = 0;
      s.ultT = 0;
      s.rollT = 0;
      flash.v = 1;
      if (!R.debugShot) slash({ kind: 'pillar', pos: R.playerPos.clone(), yaw: 0, dur: 0.5, color: HERO_COLORS[hero], radius: 0.9, arc: 0, tilt: 0 });
    }

    if (dt === 0) {
      syncVisual();
      return;
    }
    a.t += dt;

    const playing = R.stage === 'stage1' || R.stage === 'stage2' || R.stage === 'interlude';
    const canAct = playing && !R.debugShot;

    // ---- 输入 ----
    let ix = 0,
      iz = 0;
    if (canAct) {
      if (isDown('KeyW') || isDown('ArrowUp')) iz += 1;
      if (isDown('KeyS') || isDown('ArrowDown')) iz -= 1;
      if (isDown('KeyD') || isDown('ArrowRight')) ix += 1;
      if (isDown('KeyA') || isDown('ArrowLeft')) ix -= 1;
    }
    const cy = R.camYaw;
    fwd.set(-Math.sin(cy), 0, -Math.cos(cy));
    const right = v2.set(Math.cos(cy), 0, -Math.sin(cy));
    const move = new THREE.Vector3().addScaledVector(fwd, iz).addScaledVector(right, ix);
    const hasMove = move.lengthSq() > 0.01;
    if (hasMove) move.normalize();

    const wantJump = canAct && consume('Space');
    const wantRoll = canAct && (consume('ShiftLeft') || consume('ShiftRight') || consume('Mouse2'));
    const wantAtk = canAct && (consume('Mouse0') || consume('KeyJ'));
    const wantUlt = canAct && (consume('KeyE') || consume('KeyK'));
    if (canAct) {
      for (let i = 0; i < 3; i++) {
        if (consume(`Digit${i + 1}`) || consume(`Numpad${i + 1}`)) {
          if (switchHero(heroOrder[i])) {
            if (Math.random() < 0.3) tongSay('switch');
          } else if (R.heroes[heroOrder[i]].hp <= 0) floatText('已经趴下了……', R.playerPos.clone().setY(R.playerPos.y + 2.2), 'bubble', 1);
        }
      }
    }

    // ---- 计时器 ----
    s.rollCd = Math.max(0, s.rollCd - dt);
    s.comboWindow = Math.max(0, s.comboWindow - dt);
    s.hitT = Math.max(0, s.hitT - dt);
    if (s.lastDmg !== R.damageTaken) {
      s.lastDmg = R.damageTaken;
      s.hitT = 0.32;
      s.atkT = 0;
      s.atkStep = 0;
      flash.v = 0.6;
    }
    if (R.playerInvuln > 0) R.playerInvuln = Math.max(0, R.playerInvuln - dt);
    for (const id of heroOrder) {
      const h = R.heroes[id];
      h.cd = Math.max(0, h.cd - dt);
      if (id !== hero && h.hp > 0 && playing) h.hp = Math.min(h.maxHp, h.hp + 2 * dt); // 后台缓慢回血
    }

    const pos = R.playerPos;
    const grounded = R.playerGrounded;
    let speed = SPEED[hero] * (R.speedBuff ? 1.5 : 1);
    if (R.speedBuff && Math.random() < dt * 10) fx('wine', pos.clone().setY(0.1), 1, 0.4);

    // ---- 爬梯 ----
    const inLadder = Math.abs(pos.x - LADDER.x) < 0.75 && pos.z > -10.9 && pos.z < -8.7 && pos.y < LADDER.top + 0.2;
    if (!s.climbing && inLadder && canAct && pos.y < LADDER.top - 0.5 && ((hasMove && move.z > 0.3) || (wantJump && pos.z < -9.6))) {
      s.climbing = true;
      s.atkT = 0;
      s.ultT = 0;
      s.rollT = 0;
    }
    if (s.climbing) {
      const dirUp = (isDown('KeyW') || isDown('ArrowUp') ? 1 : 0) - (isDown('KeyS') || isDown('ArrowDown') ? 1 : 0);
      const ny = THREE.MathUtils.clamp(pos.y + dirUp * 4.5 * dt, 0, LADDER.top + 0.1);
      const t = ny / LADDER.top;
      pos.set(LADDER.x, ny, -10.25 + 1.05 * t - 0.35);
      R.playerYaw = 0;
      setAnim('climb');
      a.speed = Math.abs(dirUp) * 3;
      s.vy = 0;
      s.jumps = 0;
      if (ny >= LADDER.top) {
        // 翻上屋顶
        s.climbing = false;
        pos.set(LADDER.x, LADDER.top + 0.2, -8.55);
        s.vy = 3;
        floatText('上房揭瓦！', pos.clone().setY(pos.y + 2), 'bubble', 1.2);
        sfx.jump();
      } else if ((dirUp < 0 && ny <= 0.01) || wantRoll) {
        s.climbing = false;
      }
      b.setNextKinematicTranslation({ x: pos.x, y: pos.y, z: pos.z });
      flags(pos);
      syncVisual();
      return;
    }

    // ---- 翻滚 ----
    if (wantRoll && s.rollT <= 0 && s.rollCd <= 0 && s.ultT <= 0) {
      s.rollT = 0.42;
      s.rollCd = 0.55;
      s.rollDir.copy(hasMove ? move : v1.set(Math.sin(R.playerYaw), 0, Math.cos(R.playerYaw)));
      R.playerInvuln = Math.max(R.playerInvuln, 0.35);
      R.playerYaw = Math.atan2(s.rollDir.x, s.rollDir.z);
      s.atkT = 0;
      s.atkStep = 0;
      s.atkQueued = false;
      sfx.roll();
      fx('dust', pos.clone().setY(0.1), 8, 0.8);
    }

    // ---- 普攻 / 下劈 ----
    if (wantAtk && s.rollT <= 0 && s.ultT <= 0 && s.hitT <= 0) {
      if (!grounded && s.airT > 0.12 && !s.plunge && hero !== 'lv') {
        s.plunge = true;
        s.vy = -22;
        s.atkT = 0;
        setAnim('plunge');
      } else if (s.atkT <= 0) {
        startAttack(s.comboWindow > 0 && s.atkStep < 3 ? s.atkStep + 1 : 1);
      } else if (s.atkT > ATK_DUR[s.atkStep - 1] * 0.4) {
        s.atkQueued = true;
      }
    }

    function startAttack(step: number) {
      s.atkStep = step;
      s.atkT = ATK_DUR[step - 1];
      s.atkHit = false;
      s.atkQueued = false;
      // 软锁定转向
      const tgt = nearestEnemy(pos, hero === 'lv' ? 22 : 4.5, hasMove ? Math.atan2(move.x, move.z) : R.playerYaw, Math.PI * 0.9);
      if (tgt) R.playerYaw = Math.atan2(tgt.pos.x - pos.x, tgt.pos.z - pos.z);
      else if (hasMove) R.playerYaw = Math.atan2(move.x, move.z);
      a.step = step;
      a.state = 'attack';
      a.t = 0;
      sfx.swing();
    }

    if (s.atkT > 0) {
      const dur = ATK_DUR[s.atkStep - 1];
      const prev = s.atkT;
      s.atkT -= dt;
      const hitAt = dur * 0.58;
      if (!s.atkHit && prev >= hitAt && s.atkT < hitAt) {
        s.atkHit = true;
        doAttackHit(s.atkStep);
      }
      if (s.atkT <= 0) {
        if (s.atkQueued && s.atkStep < 3) startAttack(s.atkStep + 1);
        else {
          s.comboWindow = s.atkStep < 3 ? 0.45 : 0;
          if (s.atkStep >= 3) s.atkStep = 0;
          s.atkT = 0;
        }
      }
    }

    function doAttackHit(step: number) {
      const yaw = R.playerYaw;
      const f = v1.set(Math.sin(yaw), 0, Math.cos(yaw));
      if (hero === 'lv') {
        // 吕秀才：折扇甩出文字弹
        const n = step === 3 ? 3 : 1;
        const tgt = nearestEnemy(pos, 24, yaw, Math.PI * 0.6);
        for (let i = 0; i < n; i++) {
          const spread = (i - (n - 1) / 2) * 0.22;
          const dir = new THREE.Vector3();
          if (tgt && n === 1) dir.set(tgt.pos.x - pos.x, tgt.pos.y + tgt.height * 0.55 - (pos.y + 1.1), tgt.pos.z - pos.z).normalize();
          else {
            const yy = yaw + spread;
            dir.set(Math.sin(yy), 0, Math.cos(yy));
            if (tgt) dir.y = THREE.MathUtils.clamp((tgt.pos.y + tgt.height * 0.55 - (pos.y + 1.1)) / Math.max(1, Math.hypot(tgt.pos.x - pos.x, tgt.pos.z - pos.z)), -0.8, 0.8);
            dir.normalize();
          }
          spawnProjectile({
            kind: 'glyph',
            owner: 'player',
            pos: pos.clone().add(new THREE.Vector3(f.x * 0.6, 1.15, f.z * 0.6)),
            vel: dir.multiplyScalar(19),
            life: 1.4,
            dmg: step === 3 ? 20 : 18,
            radius: 0.35,
            glyph: GLYPHS[Math.floor(Math.random() * GLYPHS.length)],
          });
        }
        slash({ kind: 'slash', pos: pos.clone().setY(pos.y + 1.1), yaw, dur: 0.22, color: SLASH_COLOR.lv, radius: 1.2, arc: 1.6, tilt: step % 2 ? 0.4 : -0.4 });
        // 近身折扇拍
        areaHit({ origin: pos, yaw, range: 1.5, arc: 1.8, dmg: 10, knock: 2, propImpulse: 2, propDmg: 3 });
        return;
      }
      const isGuo = hero === 'guo';
      const range = [2.2, 2.4, isGuo ? 3.4 : 3.0][step - 1];
      const arc = step === 3 ? (isGuo ? 2.4 : 2.8) : 2.2;
      const dmg = [30, 35, 55][step - 1] * (isGuo ? 1.1 : 1);
      areaHit({
        origin: pos.clone().addScaledVector(f, -0.2),
        yaw,
        range,
        arc,
        dmg,
        knock: step === 3 ? 9 : 3,
        lift: step === 3 ? 4 : 0.5,
        propImpulse: step === 3 ? (isGuo ? 9 : 7) : 3,
        propDmg: step === 3 ? 16 : 7,
        heavy: step === 3,
      });
      slash({
        kind: isGuo && step === 3 ? 'wave' : 'slash',
        pos: pos.clone().setY(pos.y + (step === 3 ? 0.7 : 1.05)),
        yaw,
        dur: step === 3 ? 0.34 : 0.22,
        color: SLASH_COLOR[hero],
        radius: range,
        arc,
        tilt: step === 1 ? 0.45 : step === 2 ? -0.45 : 0,
      });
      if (step === 3) {
        shake(0.18);
        fx('dust', pos.clone().addScaledVector(f, 1.5).setY(0.1), 10, 1);
      }
    }

    // ---- 绝招 ----
    if (wantUlt && s.ultT <= 0 && s.rollT <= 0) {
      if (H.cd > 0) floatText(`绝招冷却 ${H.cd.toFixed(1)}s`, pos.clone().setY(pos.y + 2.1), 'bubble', 0.8);
      else startUlt();
    }

    function startUlt() {
      H.cd = H.cdMax;
      s.ultHero = hero;
      s.ultFired = false;
      s.atkT = 0;
      s.atkStep = 0;
      a.state = 'ult';
      a.t = 0;
      R.playerInvuln = Math.max(R.playerInvuln, 0.6);
      if (hero === 'bai') {
        const tgt = nearestEnemy(pos, 13);
        s.ultTarget = tgt;
        s.ultFrom.copy(pos);
        if (tgt) {
          v1.set(pos.x - tgt.pos.x, 0, pos.z - tgt.pos.z);
          if (v1.lengthSq() < 0.01) v1.set(0, 0, 1);
          v1.normalize().multiplyScalar(tgt.radius + 0.8);
          s.ultTo.set(tgt.pos.x + v1.x, tgt.pos.y, tgt.pos.z + v1.z);
          R.playerYaw = Math.atan2(tgt.pos.x - pos.x, tgt.pos.z - pos.z);
        } else {
          s.ultTo.copy(pos).add(v1.set(Math.sin(R.playerYaw) * 6, 0, Math.cos(R.playerYaw) * 6));
        }
        s.ultT = 0.62;
        floatText('葵花点穴手！', pos.clone().setY(pos.y + 2.3), 'shout', 1.4, () => R.playerPos.clone().setY(R.playerPos.y + 2.3));
        tongSay('bai', 'cheer');
      } else if (hero === 'guo') {
        s.ultT = 0.75;
        floatText('排山倒海！！', pos.clone().setY(pos.y + 2.3), 'shout', 1.5, () => R.playerPos.clone().setY(R.playerPos.y + 2.3));
        const tgt = nearestEnemy(pos, 14);
        if (tgt) R.playerYaw = Math.atan2(tgt.pos.x - pos.x, tgt.pos.z - pos.z);
      } else {
        s.ultT = 2.6;
        s.glyphT = 0;
        floatText('子曾经曰过——', pos.clone().setY(pos.y + 2.3), 'shout', 1.6, () => R.playerPos.clone().setY(R.playerPos.y + 2.3));
        slash({ kind: 'ring', pos: pos.clone().setY(pos.y + 0.08), yaw: 0, dur: 2.6, color: '#ffd76a', radius: 2.4, arc: Math.PI * 2, tilt: 0 });
        sfx.chant();
        tongSay('lv');
      }
    }

    let ultMoveLock = false;
    if (s.ultT > 0) {
      const prev = s.ultT;
      s.ultT -= dt;
      a.state = 'ult';
      if (s.ultHero === 'bai') {
        ultMoveLock = true;
        // 0.62 → 0.37 冲刺，0.37 点穴
        const k = THREE.MathUtils.clamp((0.62 - s.ultT) / 0.25, 0, 1);
        if (k < 1) {
          v1.lerpVectors(s.ultFrom, s.ultTo, 1 - Math.pow(1 - k, 2));
          const step = v1.clone().sub(pos);
          step.y = 0;
          if (Math.random() < 0.6) slash({ kind: 'ghost', pos: pos.clone(), yaw: R.playerYaw, dur: 0.28, color: '#cfc6b4', radius: 1, arc: 0, tilt: 0 });
          s.dash.copy(step).divideScalar(dt);
        }
        if (!s.ultFired && s.ultT < 0.37) {
          s.ultFired = true;
          const victims = R.enemies.filter((e) => e.alive && e.pos.distanceTo(pos) < (s.ultTarget === e ? 4 : 3));
          for (const e of victims) {
            e.stun = 2.5;
            e.vuln = 2.5;
            if (e.telegraph) {
              const t = R.telegraphs.find((x) => x.id === e.telegraph);
              if (t) {
                t.alive = false;
                floatText('打断！', e.pos.clone().setY(e.pos.y + e.height + 1.0), 'crit', 1.2);
              }
              e.telegraph = 0;
            }
            e.ai = 'stunned';
            e.aiT = 0;
            e.anim.state = 'stunned';
            e.anim.t = 0;
            e.anim.face = 'hurt';
            damageEnemy(e, 40, undefined, { heavy: true });
            floatText('定！', e.pos.clone().setY(e.pos.y + e.height + 0.5), 'shout', 1.6, () => (e.alive ? e.pos.clone().setY(e.pos.y + e.height + 0.5) : null));
            slash({ kind: 'pillar', pos: e.pos.clone(), yaw: 0, dur: 0.7, color: '#ffe9a8', radius: 0.9 * (e.kind === 'gongsun' ? 1.4 : 1), arc: 0, tilt: 0 });
          }
          sfx.dian();
          hitstop(0.12);
          shake(0.25);
          if (!victims.length) floatText('点了个寂寞……', pos.clone().setY(pos.y + 2), 'bubble', 1.2);
        }
      } else if (s.ultHero === 'guo') {
        ultMoveLock = true;
        if (!s.ultFired && s.ultT < 0.45) {
          s.ultFired = true;
          const yaw = R.playerYaw;
          areaHit({ origin: pos.clone(), yaw, range: 9.5, arc: 2.1, dmg: 120, knock: 14, lift: 6, propImpulse: 15, propDmg: 10, heavy: true, yRange: 3.5 });
          slash({ kind: 'fan', pos: pos.clone().setY(pos.y + 0.5), yaw, dur: 0.65, color: '#ffcf5a', radius: 9.5, arc: 2.1, tilt: 0 });
          fx('gold', pos.clone().add(v1.set(Math.sin(yaw) * 3, 1, Math.cos(yaw) * 3)), 40, 2.2);
          fx('dust', pos.clone().add(v1.set(Math.sin(yaw) * 4, 0.2, Math.cos(yaw) * 4)), 30, 2);
          sfx.wave();
          shake(0.6);
          hitstop(0.08);
          if (R.inHall) tongSay('guo', 'facepalm');
        }
      } else {
        // 吕秀才：旋转古文阵持续发射
        s.glyphT -= dt;
        if (s.glyphT <= 0 && s.ultT > 0.1) {
          s.glyphT = 0.11;
          const tgt = nearestEnemy(pos, 26);
          const ang = R.time * 5;
          const origin = pos.clone().add(new THREE.Vector3(Math.cos(ang) * 1.6, 1.4 + Math.sin(R.time * 9) * 0.3, Math.sin(ang) * 1.6));
          const dir = tgt ? new THREE.Vector3(tgt.pos.x - origin.x, tgt.pos.y + tgt.height * 0.6 - origin.y, tgt.pos.z - origin.z).normalize() : new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang));
          spawnProjectile({ kind: 'glyph', owner: 'player', pos: origin, vel: dir.multiplyScalar(17), life: 1.8, dmg: 22, radius: 0.4, glyph: GLYPHS[Math.floor(Math.random() * GLYPHS.length)] });
          if (Math.random() < 0.3) sfx.coin();
        }
        speed *= 0.35;
      }
      if (prev > 0 && s.ultT <= 0) a.state = 'idle';
    }

    // ---- 水平速度 ----
    const desired = new THREE.Vector3();
    if (s.rollT > 0) {
      s.rollT -= dt;
      desired.copy(s.rollDir).multiplyScalar(11.5);
      setAnim('roll');
      s.ghostT -= dt;
      if (s.ghostT <= 0) {
        s.ghostT = 0.06;
        slash({ kind: 'ghost', pos: pos.clone(), yaw: R.playerYaw, dur: 0.3, color: HERO_COLORS[hero], radius: 1, arc: 0, tilt: 0 });
      }
    } else if (!ultMoveLock) {
      let k = 1;
      if (s.atkT > 0) k = hero === 'lv' ? 0.45 : 0.18;
      if (s.hitT > 0) k = 0.2;
      if (s.plunge) k = 0.2;
      desired.copy(move).multiplyScalar(speed * k);
      if (hasMove && s.atkT <= 0 && s.hitT <= 0) R.playerYaw = angleLerp(R.playerYaw, Math.atan2(move.x, move.z), 1 - Math.exp(-16 * dt));
    }
    desired.add(s.knock).add(s.dash);
    s.dash.set(0, 0, 0);
    s.knock.multiplyScalar(Math.exp(-6 * dt));
    // 受击击退：combat.damagePlayer 写入 R.playerVel
    if (R.playerVel.lengthSq() > 0.01) {
      s.knock.x += R.playerVel.x;
      s.knock.z += R.playerVel.z;
      if (R.playerVel.y > 0) s.vy = Math.max(s.vy, R.playerVel.y);
      R.playerVel.set(0, 0, 0);
    }

    // ---- 跳跃 ----
    s.coyote = grounded ? 0.12 : Math.max(0, s.coyote - dt);
    if (wantJump && s.ultT <= 0) {
      if (s.coyote > 0 && s.jumps === 0) {
        s.vy = 8.6;
        s.jumps = 1;
        s.coyote = 0;
        sfx.jump();
        fx('dust', pos.clone().setY(pos.y + 0.05), 6, 0.6);
      } else if (hero === 'bai' && s.jumps < 2) {
        s.vy = 12.8;
        s.jumps = 2;
        sfx.jump();
        slash({ kind: 'ring', pos: pos.clone().setY(pos.y + 0.1), yaw: 0, dur: 0.35, color: '#f4efe2', radius: 1.2, arc: Math.PI * 2, tilt: 0 });
        floatText('轻功·二段跳', pos.clone().setY(pos.y + 2), 'bubble', 0.7);
        a.state = 'jump';
        a.t = 0;
      } else if (s.jumps === 0) {
        // 离地后补一次普通跳（下台阶时仍可起跳）
        s.vy = 8.0;
        s.jumps = 2;
        sfx.jump();
      }
    }

    // ---- 重力 ----
    s.vy -= GRAVITY * dt;
    if (s.vy < -30) s.vy = -30;
    desired.y = s.vy;

    const wasAir = !grounded;
    const prevVy = s.vy;
    moveBy(desired.multiplyScalar(dt));

    // 落地
    if (R.playerGrounded) {
      if (wasAir && s.airT > 0.25) {
        fx('dust', pos.clone().setY(pos.y + 0.05), s.plunge ? 26 : 8, s.plunge ? 1.6 : 0.7);
        if (prevVy < -14 && !s.plunge) shake(0.12);
      }
      if (s.plunge) {
        s.plunge = false;
        areaHit({ origin: pos.clone(), yaw: R.playerYaw, range: 2.9, arc: Math.PI * 2, dmg: 45, knock: 6, lift: 5, propImpulse: 5, propDmg: 12, heavy: true });
        slash({ kind: 'ring', pos: pos.clone().setY(pos.y + 0.1), yaw: 0, dur: 0.4, color: SLASH_COLOR[hero], radius: 3, arc: Math.PI * 2, tilt: 0 });
        shake(0.35);
        sfx.slam();
        setAnim('idle');
      }
      if (s.vy < 0) s.vy = -1;
      s.jumps = 0;
      s.airT = 0;
    } else {
      s.airT += dt;
    }

    // ---- 动画状态 ----
    const hs = Math.hypot(desired.x, desired.z) / Math.max(dt, 1e-4);
    a.speed = hs;
    a.step = s.atkStep;
    if (s.ultT > 0) setAnim('ult');
    else if (s.rollT > 0) setAnim('roll');
    else if (s.plunge) setAnim('plunge');
    else if (s.atkT > 0) a.state = 'attack';
    else if (s.hitT > 0) setAnim('hit');
    else if (!R.playerGrounded && s.airT > 0.08) setAnim(s.vy > 0 ? 'jump' : 'fall');
    else if (hs > 0.6) setAnim('run');
    else if (R.stage === 'victory') setAnim('cheer');
    else setAnim('idle');
    if (a.state !== 'hit' && a.face === 'hurt' && s.hitT <= 0) a.face = s.ultT > 0 || s.atkStep === 3 ? 'angry' : 'normal';
    if (s.ultT > 0) a.face = 'angry';

    // 跑步扬尘
    if (a.state === 'run' && R.playerGrounded) {
      s.stepT -= dt;
      if (s.stepT <= 0) {
        s.stepT = 0.28;
        fx('dust', pos.clone().setY(pos.y + 0.05), 2, 0.35);
      }
    }

    // 掉出世界
    if (pos.y < -6) {
      pos.set(2, 0.2, 4.5);
      s.vy = 0;
      b.setNextKinematicTranslation({ x: pos.x, y: pos.y, z: pos.z });
    }
    flags(pos);
    syncVisual();

    // ------------------------------------------------
    function moveBy(delta: THREE.Vector3) {
      const cur = b!.translation();
      const d = { x: delta.x, y: delta.y, z: delta.z };
      kcc.computeColliderMovement(c!, d, rapier.QueryFilterFlags.EXCLUDE_SENSORS);
      const mv = kcc.computedMovement();
      const nx = cur.x + mv.x,
        ny = cur.y + mv.y,
        nz = cur.z + mv.z;
      b!.setNextKinematicTranslation({ x: nx, y: ny, z: nz });
      pos.set(nx, ny, nz);
      R.playerGrounded = kcc.computedGrounded();
      if (d.y > 0.001 && mv.y < d.y * 0.5) s.vy = Math.min(s.vy, 0); // 撞头
    }
  }, -2);

  function flags(pos: THREE.Vector3) {
    R.onRoof = pos.y > ROOF.eave - 0.9 && Math.abs(pos.x) < HALL.x1 + 1.3 && Math.abs(pos.z) < HALL.z1 + ROOF.overhang + 0.2;
    R.inHall = inHallXZ(pos.x, pos.z) && pos.y < ROOF.eave - 0.5;
  }

  function syncVisual() {
    const g = vis.current;
    if (!g) return;
    g.position.copy(R.playerPos);
    g.rotation.y = R.playerYaw;
    // 无敌帧闪烁
    const blink = R.playerInvuln > 0 && R.playerAnim.state !== 'roll' && R.playerAnim.state !== 'ult' && Math.floor(R.time * 20) % 2 === 0;
    g.visible = !blink;
  }

  const p0 = R.playerPos;
  return (
    <>
      <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[p0.x, p0.y, p0.z]} enabledRotations={[false, false, false]}>
        <CapsuleCollider ref={col} args={[0.5, 0.35]} position={[0, 0.86, 0]} />
      </RigidBody>
      <group ref={vis}>
        {heroOrder.map((id) => (
          <group key={id} ref={(g) => (heroGroups.current[id] = g)} visible={id === 'bai'}>
            <ModelSlot id={id} fallback={<Rig spec={SPECS[id]} anim={R.playerAnim} kind={id} flash={flash} />} />
          </group>
        ))}
        {/* 脚下柔和接触阴影圈 */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} renderOrder={1}>
          <circleGeometry args={[0.42, 20]} />
          <meshBasicMaterial color="#000000" transparent opacity={0.22} depthWrite={false} />
        </mesh>
      </group>
    </>
  );
}
