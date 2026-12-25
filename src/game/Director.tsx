/** Director.tsx —— 关卡流程（第一回姬无命 → 第二回公孙乌龙 → 结算）、全局计时、鸡腿投放、佟湘玉 NPC、HUD 同步、截图机位 */
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { R, resetRuntime, newAnim, nid, floatText, isPaused, type AnimRef, type Stage } from './runtime';
import { updateProjectiles, updatePickups, updatePuddles, updateTelegraphs, spawnProjectile, tongSay } from './combat';
import { spawnEnemy } from './Enemies';
import { useHud, type ResultInfo } from './store';
import { sfx, startBgm, setPausedDuck } from './audio';
import { isLocked, clearAllInput } from './input';
import { ENEMY_SPAWN, KITCHEN_DOOR_POS, RIDGE_YUANBAO_X, ROOF, TONG_POS, inHallXZ } from './layout';
import { Rig } from '../characters/Rig';
import { SPECS } from '../characters/specs';
import { ModelSlot } from '../assets/ModelSlot';

let stageMark = 0;
let resultT = 0;

/** 切换/设置游戏暂停（冻结物理、AI、冷却、计时并调低 BGM） */
export function setGamePaused(paused: boolean) {
  R.userPaused = paused;
  if (paused) {
    clearAllInput();
    setPausedDuck(true);
    if (document.pointerLockElement) document.exitPointerLock?.();
  } else {
    R.resumeGuard = Math.max(R.resumeGuard, 0.25);
    setPausedDuck(false);
  }
  useHud.getState().set({ paused });
}

function placeTreasure() {
  for (const x of RIDGE_YUANBAO_X) R.pickups.push({ id: nid(), kind: 'yuanbao', pos: new THREE.Vector3(x, ROOF.ridge + 0.45, 0), vel: new THREE.Vector3(), t: 1, alive: true, fixed: true });
  // 二楼回廊、后院散落的铜钱
  for (let i = 0; i < 10; i++) R.pickups.push({ id: nid(), kind: 'copper', pos: new THREE.Vector3(-9 + i * 1.9, 3.35, -6.8), vel: new THREE.Vector3(), t: 1, alive: true, fixed: true });
  for (let i = 0; i < 6; i++) R.pickups.push({ id: nid(), kind: 'silver', pos: new THREE.Vector3(-3 + i * 1.2, 0.2, -16.5), vel: new THREE.Vector3(), t: 1, alive: true, fixed: true });
}

/** 开始 / 重新开始 */
export function startGame(opts: { enemies?: boolean } = {}) {
  setGamePaused(false);
  resetRuntime();
  R.stage = 'stage1';
  stageMark = 0;
  resultT = 0;
  placeTreasure();
  const hud = useHud.getState();
  hud.set({ started: true, paused: false, result: null, run: hud.run + 1, danmaku: [], stage: 'stage1' });
  if (opts.enemies !== false) {
    const [x, y, z] = ENEMY_SPAWN;
    spawnEnemy('ji', [x, y + 0.1, z]);
    spawnEnemy('minion', [x - 1, y + 0.1, z - 2.6]);
    spawnEnemy('minion', [x - 1, y + 0.1, z + 2.6]);
    hud.showBanner('第一回 · 姬无命夜闯同福客栈', '带着两个黑衣喽啰，从七侠镇大街杀过来了！');
    sfx.gong();
    startBgm();
    setTimeout(() => tongSay('额滴神啊！姬无命来了！都给我护好桌椅板凳！', 'stomp', true), 900);
  }
}

function setStage(s: Stage) {
  R.stage = s;
  R.stageTime = 0;
}

function finish(win: boolean) {
  setStage(win ? 'victory' : 'defeat');
  const integ = Math.round(R.integrity);
  let grade: ResultInfo['grade'] = 'C';
  let title = '关门大吉';
  if (win) {
    if (integ >= 80) {
      grade = 'S';
      title = '关中大侠';
    } else if (integ >= 55) {
      grade = 'A';
      title = '七侠镇好汉';
    } else {
      grade = 'B';
      title = '拆迁办编外人员';
    }
  }
  const res: ResultInfo = {
    win,
    grade,
    title,
    integrity: integ,
    coins: R.coins,
    time: Math.round(R.time),
    propsBroken: R.propsBroken,
    damageDealt: Math.round(R.damageDealt),
    damageTaken: Math.round(R.damageTaken),
    maxCombo: R.maxCombo,
  };
  if (win) {
    sfx.victory();
    tongSay(grade === 'S' ? '桌椅都在！展堂，今晚加菜！' : '赢是赢了……这赔的钱谁出？', 'cheer', true);
  } else {
    sfx.defeat();
    tongSay('low', 'facepalm', true);
  }
  setTimeout(() => useHud.getState().set({ result: res }), win ? 1800 : 1200);
}

export function Director() {
  const hudT = useRef(0);
  useFrame((_, raw) => {
    if (isPaused()) return;
    const rdt = Math.min(raw, 0.05);
    R.resumeGuard = Math.max(0, R.resumeGuard - rdt);
    R.time += rdt;
    R.hitstop = Math.max(0, R.hitstop - rdt);
    R.slowmo = Math.max(0, R.slowmo - rdt);
    R.shake = Math.max(0, R.shake - rdt * 2.2);
    const dt = R.hitstop > 0 ? 0 : rdt * (R.slowmo > 0 ? 0.35 : 1);
    R.stageTime += dt;
    R.comboT -= dt;
    if (R.comboT <= 0) R.combo = 0;
    R.tongMood.t += rdt;
    if (R.tongMood.state !== 'idle' && R.tongMood.t > 2.2) R.tongMood.state = 'idle';

    updateProjectiles(dt);
    updatePickups(dt);
    updatePuddles(dt);
    updateTelegraphs(dt);

    const playing = R.stage === 'stage1' || R.stage === 'stage2' || R.stage === 'interlude';
    if (playing && !R.debugShot) {
      // 李大嘴的鸡腿：定时从厨房门口飞出来
      R.drumstickT -= dt;
      if (R.drumstickT <= 0) {
        R.drumstickT = 15;
        const from = new THREE.Vector3(...KITCHEN_DOOR_POS).add(new THREE.Vector3(0.6, 0.6, 0));
        const tgt = new THREE.Vector3(THREE.MathUtils.clamp(R.playerPos.x, -9, 9), 0.2, THREE.MathUtils.clamp(R.playerPos.z, -4.8, 7));
        if (!inHallXZ(R.playerPos.x, R.playerPos.z) || R.playerPos.y > 2) tgt.set(-4 + Math.random() * 4, 0.2, -1 + Math.random() * 6);
        tgt.x += (Math.random() - 0.5) * 2;
        tgt.z += (Math.random() - 0.5) * 2;
        const T = 1.1;
        const vel = new THREE.Vector3((tgt.x - from.x) / T, (tgt.y - from.y + 0.5 * 14 * T * T) / T, (tgt.z - from.z) / T);
        spawnProjectile({ kind: 'drumstick', owner: 'player', pos: from, vel, life: 3, dmg: 0, radius: 0.2 });
        floatText('大嘴：鸡腿来咯——', from.clone().setY(2.4), 'bubble', 1.6);
        if (Math.random() < 0.5) tongSay('drum');
      }

      const aliveEnemies = R.enemies.filter((e) => e.alive);
      if (R.stage === 'stage1' && R.stageTime > 1 && aliveEnemies.length === 0) {
        setStage('interlude');
        stageMark = 0;
        tongSay('姬无命跑了？……不对，躺了！', 'cheer', true);
      } else if (R.stage === 'interlude') {
        if (stageMark === 0 && R.stageTime > 1.8) {
          stageMark = 1;
          useHud.getState().showBanner('第二回 · 公孙乌龙拆家', '“老夫一掌下去，房子都得塌！”——把他引到门外大街打！');
          sfx.gong();
          sfx.drum();
        }
        if (R.stageTime > 4.2) {
          const [x, y, z] = ENEMY_SPAWN;
          spawnEnemy('gongsun', [x + 1, y + 0.1, z]);
          setStage('stage2');
          tongSay('公孙乌龙来了！千万别让他在大堂里出掌！', 'stomp', true);
        }
      } else if (R.stage === 'stage2' && R.stageTime > 1 && aliveEnemies.length === 0) {
        resultT += rdt;
        if (resultT > 2.2) finish(true);
      }
      const allDown = Object.values(R.heroes).every((h) => h.hp <= 0);
      if (R.stage !== 'victory' && (allDown || R.integrity <= 0)) finish(false);
    }

    // ---- HUD 同步（10Hz） ----
    hudT.current -= rdt;
    if (hudT.current <= 0) {
      hudT.current = 0.1;
      const boss = R.enemies.find((e) => e.kind !== 'minion' && (e.alive || e.deadT < 2.5));
      useHud.setState({
        stage: R.stage,
        integrity: Math.round(R.integrity),
        coins: R.coins,
        active: R.active,
        heroes: {
          bai: { ...R.heroes.bai },
          guo: { ...R.heroes.guo },
          lv: { ...R.heroes.lv },
        },
        boss: boss ? { name: boss.name, hp: Math.max(0, boss.hp), maxHp: boss.maxHp, philosophy: boss.philosophy, stunned: boss.stun > 0 || boss.dizzy > 0 } : null,
        minions: R.enemies.filter((e) => e.kind === 'minion' && e.alive).length,
        combo: R.combo,
        camMode: R.camMode,
        locked: isLocked(),
      });
    }
  }, -3);
  return null;
}

/** 佟湘玉：柜台后常驻，随战况挥手 / 捂脸 / 跺脚 */
export function TongNPC() {
  const anim = useMemo<AnimRef>(() => newAnim(), []);
  const g = useRef<THREE.Group>(null);
  useFrame(() => {
    if (isPaused()) return;
    const m = R.tongMood;
    const st = m.state === 'idle' ? 'idle' : m.state;
    if (anim.state !== st) {
      anim.state = st;
      anim.t = 0;
    }
    anim.face = st === 'stomp' ? 'angry' : st === 'facepalm' ? 'hurt' : st === 'cheer' ? 'happy' : 'normal';
    if (g.current) {
      // 看向玩家（限制角度，始终面朝大堂）
      const dx = R.playerPos.x - TONG_POS[0];
      const dz = R.playerPos.z - TONG_POS[2];
      const want = THREE.MathUtils.clamp(Math.atan2(dx, dz), 0.5, 2.6);
      g.current.rotation.y += (want - g.current.rotation.y) * 0.06;
    }
  });
  return (
    <group ref={g} position={TONG_POS} rotation={[0, Math.PI / 2, 0]}>
      <ModelSlot id="tong" fallback={<Rig spec={SPECS.tong} anim={anim} kind="tong" />} />
    </group>
  );
}

/** 截图机位：角色全家福 & 近景特写（?shot=heroes|closeup|bosses） */
export function Showcase() {
  const list = useMemo(() => {
    if (R.debugShot === 'bosses') {
      return (['minion', 'ji', 'gongsun'] as const).map((k, i) => {
        const a = newAnim();
        a.face = k === 'minion' ? 'normal' : 'angry';
        return { k, a, z: -4.1 + i * 1.55 };
      });
    }
    return (['minion', 'ji', 'bai', 'guo', 'lv', 'tong', 'gongsun'] as const).map((k, i) => {
      const a = newAnim();
      if (k === 'guo') a.face = 'happy';
      if (k === 'ji' || k === 'gongsun') a.face = 'angry';
      return { k, a, z: -4.4 + i * 1.47 };
    });
  }, []);
  if (R.debugShot !== 'heroes' && R.debugShot !== 'closeup' && R.debugShot !== 'bosses') return null;
  return (
    <>
      {list.map(({ k, a, z }) => (
        <group key={k} position={[14.2, 0.12, z]} rotation={[0, Math.PI / 2, 0]}>
          <Rig spec={SPECS[k]} anim={a} kind={k} />
        </group>
      ))}
    </>
  );
}
