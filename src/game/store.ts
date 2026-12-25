/** store.ts —— HUD 用的 React 状态（由 HUDSync 以 10Hz 从 runtime 推送） */
import { create } from 'zustand';
import type { HeroId, Stage } from './runtime';

export interface Danmaku {
  id: number;
  who: string;
  text: string;
  at: number;
}

export interface BossInfo {
  name: string;
  hp: number;
  maxHp: number;
  philosophy: number;
  stunned: boolean;
}

export interface ResultInfo {
  win: boolean;
  grade: 'S' | 'A' | 'B' | 'C';
  title: string;
  integrity: number;
  coins: number;
  time: number;
  propsBroken: number;
  damageDealt: number;
  damageTaken: number;
  maxCombo: number;
}

interface HudState {
  stage: Stage;
  started: boolean;
  integrity: number;
  coins: number;
  active: HeroId;
  heroes: Record<HeroId, { hp: number; maxHp: number; cd: number; cdMax: number }>;
  boss: BossInfo | null;
  minions: number;
  combo: number;
  danmaku: Danmaku[];
  result: ResultInfo | null;
  camMode: 'chase' | 'iso';
  locked: boolean;
  muted: boolean;
  banner: { text: string; sub?: string; at: number } | null;
  /** Rapier WASM 物理世界是否已初始化完成 */
  physicsReady: boolean;
  /** 浏览器标签页是否处于后台隐藏状态 */
  tabHidden: boolean;
  /** 玩家主动暂停（P / Esc / 暂停按钮） */
  paused: boolean;
  /** 是否开启实时阴影 */
  shadows: boolean;
  /** 是否开启高画质（Bloom/Vignette/抗锯齿后期） */
  highQuality: boolean;
  /** 每次重开 +1，用于重新挂载家具 / 敌人 */
  run: number;
  set: (p: Partial<HudState>) => void;
  say: (who: string, text: string) => void;
  showBanner: (text: string, sub?: string) => void;
}

let dmId = 1;

export const useHud = create<HudState>((set, get) => ({
  stage: 'title',
  started: false,
  integrity: 100,
  coins: 0,
  active: 'bai',
  heroes: {
    bai: { hp: 100, maxHp: 100, cd: 0, cdMax: 8 },
    guo: { hp: 120, maxHp: 120, cd: 0, cdMax: 10 },
    lv: { hp: 90, maxHp: 90, cd: 0, cdMax: 12 },
  },
  boss: null,
  minions: 0,
  combo: 0,
  danmaku: [],
  result: null,
  camMode: 'chase',
  locked: false,
  muted: false,
  banner: null,
  physicsReady: false,
  tabHidden: false,
  paused: false,
  shadows: true,
  highQuality: true,
  run: 0,
  set: (p) => set(p),
  say: (who, text) => {
    const list = [...get().danmaku, { id: dmId++, who, text, at: performance.now() }].slice(-5);
    set({ danmaku: list });
  },
  showBanner: (text, sub) => set({ banner: { text, sub, at: performance.now() } }),
}));

export const say = (who: string, text: string) => useHud.getState().say(who, text);
