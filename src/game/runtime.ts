/**
 * runtime.ts —— 非 React 的可变游戏世界状态（每帧读写，避免 React 重渲染）
 * HUD 通过 store.ts 以 10Hz 节流同步。
 */
import * as THREE from 'three';
import type { RapierRigidBody } from '@react-three/rapier';

export type HeroId = 'bai' | 'guo' | 'lv';
export type EnemyKind = 'minion' | 'ji' | 'gongsun';

export type AnimState =
  | 'idle'
  | 'run'
  | 'jump'
  | 'fall'
  | 'roll'
  | 'attack'
  | 'plunge'
  | 'hit'
  | 'ult'
  | 'climb'
  | 'stunned'
  | 'dizzy'
  | 'windup'
  | 'dash'
  | 'dead'
  | 'cheer'
  | 'facepalm'
  | 'stomp';

/** 角色动画驱动参数（Rig 每帧读取） */
export interface AnimRef {
  state: AnimState;
  t: number; // 当前状态已持续时间
  step: number; // 连招段数 1..3
  speed: number; // 水平速度
  face: 'normal' | 'angry' | 'hurt' | 'dizzy' | 'happy';
}

export const newAnim = (): AnimRef => ({ state: 'idle', t: 0, step: 0, speed: 0, face: 'normal' });

export interface HeroState {
  id: HeroId;
  hp: number;
  maxHp: number;
  cd: number; // E 冷却剩余
  cdMax: number;
}

export interface EnemyState {
  id: number;
  kind: EnemyKind;
  name: string;
  hp: number;
  maxHp: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  radius: number;
  height: number;
  ai: string;
  aiT: number;
  attackIdx: number;
  stun: number; // 定身剩余
  vuln: number; // 易伤剩余（双倍）
  dizzy: number; // 哲学宕机眩晕
  philosophy: number; // 哲学宕机条 0..100
  hitFlash: number;
  anim: AnimRef;
  body: RapierRigidBody | null;
  target: THREE.Vector3; // 技能锁定方向/位置
  telegraph: number; // 关联的预警 id
  leapFrom?: THREE.Vector3;
  leapTo?: THREE.Vector3;
  onRoof: boolean;
  roofLeapDone: boolean;
  alive: boolean;
  deadT: number;
  dashHit: boolean;
  grounded: boolean;
}

export type PropKind = 'table' | 'bench' | 'jar' | 'crate';

export interface PropState {
  id: string;
  kind: PropKind;
  hp: number;
  maxHp: number;
  value: number; // 碎了扣多少完好度
  body: RapierRigidBody | null;
  alive: boolean;
  hitCd: number;
  /** >0 表示刚被招式/掌风击飞：只有被击飞的家具才会因撞击碎裂（避免帧率抖动误判） */
  flungT: number;
  inHall: boolean;
}

export type FxKind = 'splinter' | 'spark' | 'coinspark' | 'dust' | 'wine' | 'purple' | 'crimson' | 'gold' | 'leaf';

export interface Telegraph {
  id: number;
  kind: 'circle' | 'line' | 'sector';
  pos: THREE.Vector3;
  dir: number; // yaw
  radius: number; // circle 半径 / line 长度 / sector 半径
  width: number; // line 宽度 / sector 角度
  t: number;
  dur: number;
  color: string;
  alive: boolean;
}

export interface Projectile {
  id: number;
  kind: 'knife' | 'palm' | 'glyph' | 'drumstick';
  owner: 'player' | 'enemy';
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  dmg: number;
  radius: number;
  glyph?: string;
  hitSet: Set<number>;
  alive: boolean;
  spin: number;
}

export interface Pickup {
  id: number;
  kind: 'copper' | 'silver' | 'yuanbao' | 'drumstick';
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  t: number;
  alive: boolean;
  fixed: boolean;
}

export interface Puddle {
  id: number;
  pos: THREE.Vector3;
  radius: number;
  life: number;
}

export interface FloatText {
  id: number;
  text: string;
  pos: THREE.Vector3;
  t: number;
  dur: number;
  kind: 'dmg' | 'crit' | 'bubble' | 'heal' | 'coin' | 'shout';
  follow?: () => THREE.Vector3 | null;
}

export interface SlashFx {
  id: number;
  pos: THREE.Vector3;
  yaw: number;
  t: number;
  dur: number;
  color: string;
  radius: number;
  arc: number;
  tilt: number;
  kind: 'slash' | 'ring' | 'wave' | 'fan' | 'ghost' | 'pillar';
}

export type Stage = 'title' | 'stage1' | 'interlude' | 'stage2' | 'victory' | 'defeat';

let _id = 1;
export const nid = () => _id++;

export const R = {
  // ---- 全局 ----
  stage: 'title' as Stage,
  time: 0,
  stageTime: 0,
  hitstop: 0,
  shake: 0,
  slowmo: 0,
  paused: true,
  userPaused: false,
  tabHidden: false,
  /** 切回标签页后的短暂保护期（秒），屏蔽首帧物理速度突变 */
  resumeGuard: 0,
  debugShot: null as string | null,

  // ---- 玩家 ----
  heroes: {
    bai: { id: 'bai', hp: 100, maxHp: 100, cd: 0, cdMax: 8 },
    guo: { id: 'guo', hp: 120, maxHp: 120, cd: 0, cdMax: 10 },
    lv: { id: 'lv', hp: 90, maxHp: 90, cd: 0, cdMax: 12 },
  } as Record<HeroId, HeroState>,
  active: 'bai' as HeroId,
  playerPos: new THREE.Vector3(2, 0, 4),
  playerVel: new THREE.Vector3(),
  playerYaw: Math.PI,
  playerGrounded: true,
  playerInvuln: 0,
  playerAnim: newAnim(),
  playerBody: null as RapierRigidBody | null,
  inHall: true,
  onRoof: false,
  speedBuff: 0,

  // ---- 相机 ----
  camYaw: Math.PI * 0.08,
  camPitch: THREE.MathUtils.degToRad(22),
  camMode: 'chase' as 'chase' | 'iso',
  camPos: new THREE.Vector3(),
  pointerLocked: false,

  // ---- 世界实体 ----
  enemies: [] as EnemyState[],
  props: new Map<string, PropState>(),
  telegraphs: [] as Telegraph[],
  projectiles: [] as Projectile[],
  pickups: [] as Pickup[],
  puddles: [] as Puddle[],
  floats: [] as FloatText[],
  slashes: [] as SlashFx[],
  camBlockers: new Set<number>(),

  // ---- 计分 ----
  integrity: 100,
  coins: 0,
  propsBroken: 0,
  damageDealt: 0,
  damageTaken: 0,
  maxCombo: 0,
  combo: 0,
  comboT: 0,
  drumstickT: 8,

  // ---- 事件（Effects 组件消费） ----
  fxQueue: [] as { kind: FxKind; pos: THREE.Vector3; n: number; power: number }[],
  tongMood: { state: 'idle' as AnimState, t: 0 },
  ver: { enemies: 0, props: 0, run: 0 },
};

export function resetRuntime() {
  R.stage = 'title';
  R.time = 0;
  R.stageTime = 0;
  R.hitstop = 0;
  R.shake = 0;
  R.heroes.bai.hp = R.heroes.bai.maxHp;
  R.heroes.guo.hp = R.heroes.guo.maxHp;
  R.heroes.lv.hp = R.heroes.lv.maxHp;
  for (const h of Object.values(R.heroes)) h.cd = 0;
  R.active = 'bai';
  R.playerPos.set(2, 0.05, 4.5);
  R.playerVel.set(0, 0, 0);
  R.playerYaw = Math.PI;
  Object.assign(R.playerAnim, newAnim());
  R.playerInvuln = 0;
  R.slowmo = 0;
  R.comboT = 0;
  R.fxQueue = [];
  R.tongMood.state = 'idle';
  R.tongMood.t = 0;
  R.onRoof = false;
  R.inHall = true;
  R.enemies = [];
  R.telegraphs = [];
  R.projectiles = [];
  R.pickups = [];
  R.puddles = [];
  R.floats = [];
  R.slashes = [];
  R.integrity = 100;
  R.coins = 0;
  R.propsBroken = 0;
  R.damageDealt = 0;
  R.damageTaken = 0;
  R.maxCombo = 0;
  R.combo = 0;
  R.drumstickT = 8;
  R.speedBuff = 0;
}

// ---------------- 便捷事件函数 ----------------
export function fx(kind: FxKind, pos: THREE.Vector3, n = 10, power = 1) {
  R.fxQueue.push({ kind, pos: pos.clone(), n, power });
}

export function floatText(text: string, pos: THREE.Vector3, kind: FloatText['kind'] = 'dmg', dur = 0.9, follow?: FloatText['follow']) {
  R.floats.push({ id: nid(), text, pos: pos.clone(), t: 0, dur, kind, follow });
  if (R.floats.length > 40) R.floats.shift();
}

export function slash(s: Omit<SlashFx, 'id' | 't'>) {
  R.slashes.push({ ...s, id: nid(), t: 0 });
  if (R.slashes.length > 40) R.slashes.shift();
}

export function addTelegraph(t: Omit<Telegraph, 'id' | 't' | 'alive'>): number {
  const id = nid();
  R.telegraphs.push({ ...t, id, t: 0, alive: true });
  return id;
}

export function killTelegraph(id: number) {
  const t = R.telegraphs.find((x) => x.id === id);
  if (t) t.alive = false;
}

export function shake(amount: number) {
  R.shake = Math.max(R.shake, amount);
}

export function hitstop(sec = 0.04) {
  R.hitstop = Math.max(R.hitstop, sec);
}

/** 模拟是否处于冻结状态（后台切标签页或玩家主动暂停） */
export const isPaused = () => R.tabHidden || R.userPaused;

/** 模拟用 dt：暂停或顿帧时为 0，慢动作时缩放 */
export function simDt(raw: number) {
  if (isPaused() || R.hitstop > 0) return 0;
  return Math.min(raw, 0.05) * (R.slowmo > 0 ? 0.35 : 1);
}

export const heroOrder: HeroId[] = ['bai', 'guo', 'lv'];
