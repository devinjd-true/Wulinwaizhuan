/** materials.ts —— PBR 贴图加载（失败自动 Canvas 兜底）、世界空间 UV 盒子、三渲二 Toon 材质 */
import * as THREE from 'three';

const BASE = import.meta.env.BASE_URL;
export type Slot = 'stone' | 'wood' | 'roof' | 'plaster';

/** 每个贴图槽一张贴图覆盖的米数（纹素密度） */
const DENSITY: Record<Slot, number> = { stone: 2.4, wood: 1.6, roof: 2.2, plaster: 3.0 };
const FALLBACK_COLOR: Record<Slot, string> = { stone: '#77797a', wood: '#6b5644', roof: '#5d666b', plaster: '#e6dccb' };

const loader = new THREE.TextureLoader();
const texCache = new Map<string, THREE.Texture>();

function fallbackCanvas(slot: Slot, map: 'diff' | 'nor' | 'rough') {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  if (map === 'nor') g.fillStyle = '#8080ff';
  else if (map === 'rough') g.fillStyle = '#c8c8c8';
  else g.fillStyle = FALLBACK_COLOR[slot];
  g.fillRect(0, 0, 128, 128);
  if (map === 'diff') {
    for (let i = 0; i < 400; i++) {
      g.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`;
      g.fillRect(Math.random() * 128, Math.random() * 128, 3, 3);
    }
  }
  return c;
}

/** 屋面：运行时去饱和并着青灰色（Poly Haven roof_09 原图偏陶红） */
function tintToSlate(img: HTMLImageElement) {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext('2d')!;
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height);
  const p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const l = (p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11) / 255;
    const v = Math.pow(l, 0.95) * 1.05;
    p[i] = Math.min(255, v * 150);
    p[i + 1] = Math.min(255, v * 163);
    p[i + 2] = Math.min(255, v * 172);
  }
  g.putImageData(d, 0, 0);
  return c;
}

/** 墙灰：压缩明暗对比，让 white_rough_plaster 更接近剧中刷白旧灰墙（去掉大块霉斑感） */
function softenPlaster(img: HTMLImageElement) {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext('2d')!;
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height);
  const p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const l = (p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11) / 255;
    const v = 0.7 + 0.3 * l;
    p[i] = Math.min(255, v * 246);
    p[i + 1] = Math.min(255, v * 238);
    p[i + 2] = Math.min(255, v * 224);
  }
  g.putImageData(d, 0, 0);
  return c;
}

export function tex(slot: Slot, map: 'diff' | 'nor' | 'rough'): THREE.Texture {
  const key = `${slot}_${map}`;
  const hit = texCache.get(key);
  if (hit) return hit;
  const url = `${BASE}assets/textures/${slot}_${map}.jpg`;
  const t = loader.load(
    url,
    (loaded) => {
      if (slot === 'roof' && map === 'diff') {
        loaded.image = tintToSlate(loaded.image as HTMLImageElement);
        loaded.needsUpdate = true;
      }
      if (slot === 'plaster' && map === 'diff') {
        loaded.image = softenPlaster(loaded.image as HTMLImageElement);
        loaded.needsUpdate = true;
      }
    },
    undefined,
    () => {
      t.image = fallbackCanvas(slot, map);
      t.needsUpdate = true;
    },
  );
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const r = 1 / DENSITY[slot];
  t.repeat.set(r, r);
  t.anisotropy = 8;
  if (map === 'diff') t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}

const matCache = new Map<string, THREE.Material>();

export interface PbrOpts {
  tint?: string;
  rough?: number;
  normal?: number;
  emissive?: string;
  emissiveIntensity?: number;
  transparent?: boolean;
  side?: THREE.Side;
}

export function pbr(slot: Slot, o: PbrOpts = {}): THREE.MeshStandardMaterial {
  const key = `${slot}|${JSON.stringify(o)}`;
  const hit = matCache.get(key) as THREE.MeshStandardMaterial | undefined;
  if (hit) return hit;
  const m = new THREE.MeshStandardMaterial({
    map: tex(slot, 'diff'),
    normalMap: tex(slot, 'nor'),
    roughnessMap: tex(slot, 'rough'),
    color: new THREE.Color(o.tint ?? '#ffffff'),
    roughness: o.rough ?? 1,
    metalness: 0,
    transparent: o.transparent ?? false,
    side: o.side ?? THREE.FrontSide,
  });
  m.normalScale.setScalar(o.normal ?? 1);
  if (o.emissive) {
    m.emissive = new THREE.Color(o.emissive);
    m.emissiveIntensity = o.emissiveIntensity ?? 1;
  }
  matCache.set(key, m);
  return m;
}

/** 屋顶专用：每个实例独立材质（需要逐帧改透明度做 Roof Cutaway） */
export function roofMaterial(tint = '#c9d0d4') {
  const m = new THREE.MeshStandardMaterial({
    map: tex('roof', 'diff'),
    normalMap: tex('roof', 'nor'),
    roughnessMap: tex('roof', 'rough'),
    color: new THREE.Color(tint),
    roughness: 1,
    transparent: true,
    opacity: 1,
  });
  return m;
}

export function flat(color: string, o: { rough?: number; metal?: number; emissive?: string; ei?: number; transparent?: boolean; opacity?: number; side?: THREE.Side } = {}) {
  const key = `flat|${color}|${JSON.stringify(o)}`;
  const hit = matCache.get(key) as THREE.MeshStandardMaterial | undefined;
  if (hit) return hit;
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness: o.rough ?? 0.85,
    metalness: o.metal ?? 0,
    ...(o.emissive ? { emissive: new THREE.Color(o.emissive) } : {}),
    emissiveIntensity: o.ei ?? 1,
    transparent: o.transparent ?? false,
    opacity: o.opacity ?? 1,
    side: o.side ?? THREE.FrontSide,
  });
  matCache.set(key, m);
  return m;
}

const geoCache = new Map<string, THREE.BufferGeometry>();

/** 世界空间 UV 的盒子：UV 以“米”为单位，贴图 repeat 统一控制纹素密度，大墙不拉伸 */
export function wbox(w: number, h: number, d: number): THREE.BoxGeometry {
  const key = `${w.toFixed(3)}_${h.toFixed(3)}_${d.toFixed(3)}`;
  const hit = geoCache.get(key) as THREE.BoxGeometry | undefined;
  if (hit) return hit;
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  // 面顺序：+x, -x, +y, -y, +z, -z，每面 4 顶点
  const dims: [number, number][] = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  for (let f = 0; f < 6; f++) {
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      uv.setXY(i, uv.getX(i) * dims[f][0], uv.getY(i) * dims[f][1]);
    }
  }
  uv.needsUpdate = true;
  geoCache.set(key, g);
  return g;
}

// ---------------- 国风哑光角色材质（去塑料化 + 柔和暖色边缘光） ----------------
import { clothTex, type ClothPattern } from './canvasArt';

const charMatCache = new Map<string, THREE.MeshStandardMaterial>();

function addWarmRim(m: THREE.MeshStandardMaterial, rimStrength: number, rimHex = '#ffd7a0') {
  if (rimStrength <= 0) return;
  const c = new THREE.Color(rimHex).multiplyScalar(rimStrength);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uRim = { value: c };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRim;')
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        vec3 vdirR = normalize(vViewPosition);
        float rimF = 1.0 - clamp(dot(normal, vdirR), 0.0, 1.0);
        gl_FragColor.rgb += uRim * pow(rimF, 2.8);`,
      );
  };
  m.customProgramCacheKey = () => `charRim_${rimHex}_${rimStrength.toFixed(2)}`;
}

/** 哑光古风布料（roughness 0.88~0.95，metalness 0，叠加织纹与柔和边缘光） */
export function clothMat(
  color: string,
  o: { pattern?: ClothPattern; accent?: string; rough?: number; rim?: number; side?: THREE.Side; emissive?: string; ei?: number } = {},
) {
  const key = `cloth|${color}|${o.pattern ?? ''}|${o.accent ?? ''}|${o.rough ?? 0.92}|${o.rim ?? 0.24}|${o.side ?? ''}|${o.emissive ?? ''}|${o.ei ?? ''}`;
  const hit = charMatCache.get(key);
  if (hit) return hit;
  const map = o.pattern ? clothTex(color, o.pattern, o.accent) : undefined;
  const m = new THREE.MeshStandardMaterial({
    color: map ? '#ffffff' : color,
    ...(map ? { map } : {}),
    roughness: o.rough ?? 0.92,
    metalness: 0,
    envMapIntensity: 0.35,
    side: o.side ?? THREE.FrontSide,
    ...(o.emissive ? { emissive: new THREE.Color(o.emissive), emissiveIntensity: o.ei ?? 0.5 } : {}),
  });
  addWarmRim(m, o.rim ?? 0.24);
  charMatCache.set(key, m);
  return m;
}

/** 柔和哑光肤色材质（无塑料油光，带轻微暖肤边缘光） */
export function skinMat(color: string) {
  const key = `skin|${color}`;
  const hit = charMatCache.get(key);
  if (hit) return hit;
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.86,
    metalness: 0,
    envMapIntensity: 0.3,
  });
  addWarmRim(m, 0.22, '#ffcfb0');
  charMatCache.set(key, m);
  return m;
}

/** 哑光丝质发丝材质（避免反光头盔感） */
export function hairMat(color: string) {
  const key = `hair|${color}`;
  const hit = charMatCache.get(key);
  if (hit) return hit;
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.82,
    metalness: 0.03,
    envMapIntensity: 0.38,
  });
  addWarmRim(m, 0.18, '#ffdcb0');
  charMatCache.set(key, m);
  return m;
}

/** 金属扣 / 发簪 / 兵器专用微反光材质 */
export function metalMat(color: string, o: { rough?: number; metal?: number; emissive?: string; ei?: number } = {}) {
  const key = `metal|${color}|${o.rough ?? 0.3}|${o.metal ?? 0.78}|${o.emissive ?? ''}|${o.ei ?? ''}`;
  const hit = charMatCache.get(key);
  if (hit) return hit;
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness: o.rough ?? 0.3,
    metalness: o.metal ?? 0.78,
    envMapIntensity: 0.9,
    ...(o.emissive ? { emissive: new THREE.Color(o.emissive), emissiveIntensity: o.ei ?? 0.4 } : {}),
  });
  charMatCache.set(key, m);
  return m;
}

/** 兼容旧调用：默认转发到哑光布料质感（无塑料高光） */
export function toon(color: string, o: { map?: THREE.Texture; transparent?: boolean; emissive?: string; ei?: number; rim?: number; side?: THREE.Side } = {}) {
  const key = `toon|${color}|${o.map?.uuid ?? ''}|${o.transparent ? 1 : 0}|${o.emissive ?? ''}|${o.ei ?? ''}|${o.rim ?? 0.22}|${o.side ?? ''}`;
  const hit = charMatCache.get(key);
  if (hit) return hit;
  const m = new THREE.MeshStandardMaterial({
    color,
    ...(o.map ? { map: o.map } : {}),
    roughness: 0.9,
    metalness: 0,
    envMapIntensity: 0.35,
    transparent: o.transparent ?? false,
    side: o.side ?? THREE.FrontSide,
    ...(o.emissive ? { emissive: new THREE.Color(o.emissive), emissiveIntensity: o.ei ?? 1 } : {}),
  });
  addWarmRim(m, o.rim ?? 0.22);
  charMatCache.set(key, m);
  return m;
}

export const outlineMat = new THREE.MeshBasicMaterial({ color: '#1a120c', side: THREE.BackSide });
