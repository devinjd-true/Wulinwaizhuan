/** specs.ts —— 角色服化道规格（对齐 docs/art-reference.md 第 4 节） */
import type { FaceStyle } from '../game/canvasArt';

export type HairStyle = 'bai' | 'twinBuns' | 'scholarCap' | 'ladyBun' | 'wild' | 'oldMaster' | 'hood';
export type Accessory = 'towel' | 'fan' | 'daggers' | 'wrist' | 'beard' | 'hairpins' | 'crimsonPalms' | 'saber';

export interface CharSpec {
  id: string;
  name: string;
  face: FaceStyle;
  scale: number;
  skin: string;
  robe: string; // 外衣
  robeDark: string; // 暗部 / 裤
  trim: string; // 滚边
  inner: string; // 内领
  sash: string; // 腰带
  shoes: string;
  hair: string;
  hairStyle: HairStyle;
  hem: number; // 衣摆长度（短打 0.2 / 长袍 0.5）
  sleeve: number; // 袖口宽度
  acc: Accessory[];
  aura?: string;
}

export const SPECS: Record<string, CharSpec> = {
  bai: {
    id: 'bai',
    name: '白展堂',
    face: 'bai',
    scale: 1,
    skin: '#f3d2b4',
    robe: '#8a8273', // 灰褐跑堂短打
    robeDark: '#5d574d',
    trim: '#4a463f',
    inner: '#f4f1ea',
    sash: '#2b2622',
    shoes: '#1b1714',
    hair: '#1a1411',
    hairStyle: 'bai',
    hem: 0.22,
    sleeve: 0.07,
    acc: ['towel'],
  },
  guo: {
    id: 'guo',
    name: '郭芙蓉',
    face: 'guo',
    scale: 0.97,
    skin: '#f6d6bd',
    robe: '#b0302a', // 绯红劲装
    robeDark: '#7a1f1b',
    trim: '#f0dcc0', // 浅色滚边
    inner: '#f3e6d0',
    sash: '#3a1612',
    shoes: '#2a1510',
    hair: '#181210',
    hairStyle: 'twinBuns',
    hem: 0.28,
    sleeve: 0.06,
    acc: ['wrist'],
  },
  lv: {
    id: 'lv',
    name: '吕秀才',
    face: 'lv',
    scale: 1.02,
    skin: '#f1d3b8',
    robe: '#9fb4bf', // 浅青灰蓝直裰
    robeDark: '#6f8794',
    trim: '#2f3d48',
    inner: '#f2f0ea',
    sash: '#2f3d48',
    shoes: '#1d1d22',
    hair: '#171310',
    hairStyle: 'scholarCap',
    hem: 0.52,
    sleeve: 0.11,
    acc: ['fan'],
  },
  tong: {
    id: 'tong',
    name: '佟湘玉',
    face: 'tong',
    scale: 0.98,
    skin: '#f6d8c2',
    robe: '#7b1f35', // 酒红绛紫大襟
    robeDark: '#561528',
    trim: '#e2b866',
    inner: '#f1e3cf',
    sash: '#e2b866',
    shoes: '#3a1520',
    hair: '#16110e',
    hairStyle: 'ladyBun',
    hem: 0.5,
    sleeve: 0.12,
    acc: ['hairpins'],
  },
  ji: {
    id: 'ji',
    name: '姬无命',
    face: 'ji',
    scale: 1.05,
    skin: '#e6c6ad',
    robe: '#1b1a20',
    robeDark: '#0e0d12',
    trim: '#4d2a63',
    inner: '#2d2238',
    sash: '#4d2a63',
    shoes: '#0b0a0d',
    hair: '#100d0f',
    hairStyle: 'wild',
    hem: 0.34,
    sleeve: 0.06,
    acc: ['daggers'],
    aura: '#8a3fd1',
  },
  gongsun: {
    id: 'gongsun',
    name: '公孙乌龙',
    face: 'gongsun',
    scale: 1.45,
    skin: '#ebcbb0',
    robe: '#1e1c1f', // 玄黑暗纹
    robeDark: '#121113',
    trim: '#6b1d18',
    inner: '#3a2a26',
    sash: '#6b1d18',
    shoes: '#0d0c0d',
    hair: '#ecebe6',
    hairStyle: 'oldMaster',
    hem: 0.55,
    sleeve: 0.13,
    acc: ['beard', 'crimsonPalms'],
    aura: '#c0281f',
  },
  minion: {
    id: 'minion',
    name: '黑衣喽啰',
    face: 'minion',
    scale: 0.98,
    skin: '#dcbca2',
    robe: '#222126',
    robeDark: '#141317',
    trim: '#3a3840',
    inner: '#2e2c33',
    sash: '#46434d',
    shoes: '#0d0c0e',
    hair: '#141317',
    hairStyle: 'hood',
    hem: 0.26,
    sleeve: 0.06,
    acc: ['saber'],
  },
};

export const HERO_COLORS = { bai: '#8a8273', guo: '#b0302a', lv: '#6f8794' } as const;
