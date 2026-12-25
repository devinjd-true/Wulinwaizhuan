/**
 * Inn.tsx —— 同福客栈主体：一楼大堂 / 二楼回廊厢房 / 转角木楼梯 / L 型柜台酒架 / 门脸牌匾 / 青灰筒瓦屋顶 / 厨房
 * Roof Cutaway：玩家在室内时屋顶平滑淡出（仍投射阴影，保留“屋檐下的暖暗”），上屋顶立即恢复实体。
 */
import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { RigidBody, CuboidCollider } from '@react-three/rapier';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pbr, flat, roofMaterial, wbox } from '../game/materials';
import { R } from '../game/runtime';
import {
  HALL,
  GALLERY,
  ROOF,
  DOOR_EAST,
  DOOR_YARD,
  DOOR_KITCHEN,
  STAIR1,
  STAIR2,
  LANDING,
  COUNTER,
  KITCHEN,
} from '../game/layout';
import { Block, Deco, Sign, Railing, Lantern, JarVisual, VaseVisual } from './parts';
import {
  plaqueTex,
  coupletTex,
  menuTagTex,
  priceBoardTex,
  doufangTex,
  paintingTex,
  latticeTex,
  roomPlateTex,
  noticeTex,
  wineFlagTex,
  blobShadowTex,
  cornerShadowTex,
} from '../game/canvasArt';

type V3 = [number, number, number];

export function useInnMats() {
  return useMemo(
    () => ({
      plaster: pbr('plaster', { tint: '#f4ece0' }),
      plasterLow: pbr('plaster', { tint: '#d9cdb8' }),
      woodDark: pbr('wood', { tint: '#8a7866' }),
      woodFrame: pbr('wood', { tint: '#6e5d4e' }),
      woodTable: pbr('wood', { tint: '#e2d4c0' }),
      woodRed: pbr('wood', { tint: '#c86a50' }),
      woodPanel: pbr('wood', { tint: '#9c8670' }),
      floor: pbr('stone', { tint: '#bdbdb6' }),
      brick: pbr('stone', { tint: '#8f9391' }),
      stoneBase: pbr('stone', { tint: '#a9aaa4' }),
    }),
    [],
  );
}

// ---------------- Cutaway 包装 ----------------
export function Cutaway({ box, mode, children }: { box: [number, number, number, number, number]; mode: 'roof' | 'south'; children: ReactNode }) {
  const g = useRef<THREE.Group>(null);
  const mats = useRef<THREE.Material[]>([]);
  const op = useRef(1);
  const camera = useThree((s) => s.camera);
  useLayoutEffect(() => {
    const list: THREE.Material[] = [];
    const cloned = new Map<THREE.Material, THREE.Material>();
    g.current?.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const src = m.material as THREE.Material;
      let c = cloned.get(src);
      if (!c) {
        c = src.clone();
        c.transparent = true;
        cloned.set(src, c);
        list.push(c);
      }
      m.material = c;
    });
    mats.current = list;
  }, []);
  useFrame((_, dt) => {
    const [x0, x1, z0, z1, yTop] = box;
    const p = R.playerPos;
    const inside = p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1 && p.y < yTop - 0.4;
    const c = camera.position;
    const camInside = c.x > x0 - 0.3 && c.x < x1 + 0.3 && c.z > z0 - 0.3 && c.z < z1 + 0.3 && c.y < yTop + 0.3;
    let target = 1;
    if (mode === 'roof') target = inside || camInside ? 0 : 1;
    else target = inside && c.z > z1 - 0.6 ? 0 : 1; // 镜头在南墙外：整面墙隐藏（多层半透明叠加会形成灰雾）
    if (R.debugShot === 'hall' || R.debugShot === 'pause') target = 0;
    // 上屋顶：立即恢复实体
    const k = target > op.current ? 14 : 7;
    op.current += (target - op.current) * (1 - Math.exp(-k * dt));
    if (R.onRoof && mode === 'roof') op.current = 1;
    const o = op.current;
    for (const m of mats.current) {
      m.opacity = o;
      m.depthWrite = o > 0.6;
    }
    if (g.current) g.current.visible = o > 0.01 || mode === 'roof';
  });
  return <group ref={g}>{children}</group>;
}

// ---------------- 木框架（白墙深木框） ----------------
function WallTrim({ axis, at, from, to, inward, mat, low, h = HALL.h, skip = [] }: { axis: 'x' | 'z'; at: number; from: number; to: number; inward: number; mat: THREE.Material; low: THREE.Material; h?: number; skip?: [number, number][] }) {
  const els: ReactNode[] = [];
  const len = to - from;
  const off = at + inward * 0.17;
  const mk = (key: string, c: number, y: number, l: number, hh: number, t = 0.06, m = mat) => {
    const inSkip = skip.some(([a, b]) => c > a - 0.1 && c < b + 0.1);
    if (inSkip && hh < 1) return;
    const pos: V3 = axis === 'z' ? [c, y, off] : [off, y, c];
    const size: V3 = axis === 'z' ? [l, hh, t] : [t, hh, l];
    els.push(<Deco key={key} pos={pos} size={size} mat={m} />);
  };
  // 竖向木柱
  const n = Math.max(2, Math.round(len / 3.6));
  for (let i = 0; i <= n; i++) {
    const c = from + (i * len) / n;
    if (skip.some(([a, b]) => c > a - 0.2 && c < b + 0.2)) continue;
    mk(`v${i}`, c, h / 2, 0.24, h, 0.08);
  }
  // 横梁
  const segs: [number, number][] = [];
  let s = from;
  for (const [a, b] of [...skip].sort((p, q) => p[0] - q[0])) {
    if (a > s) segs.push([s, a]);
    s = Math.max(s, b);
  }
  if (s < to) segs.push([s, to]);
  segs.forEach(([a, b], i) => {
    mk(`w${i}`, (a + b) / 2, 0.45, b - a, 0.9, 0.05, low); // 墙裙
    mk(`wt${i}`, (a + b) / 2, 0.92, b - a, 0.08, 0.07);
  });
  mk('beamMid', (from + to) / 2, 3.15, len, 0.2, 0.08);
  mk('beamTop', (from + to) / 2, h - 0.15, len, 0.3, 0.1);
  return <>{els}</>;
}

/** 糊纸木格窗（立体凸出外框 + 窗台 + 暖光纸面 + 实体木棂条） */
function LatticeWindow({ pos, rotY, w, h, mat }: { pos: V3; rotY: number; w: number; h: number; mat: THREE.Material }) {
  return (
    <group position={pos} rotation={[0, rotY, 0]}>
      {/* 暖黄透光糊纸（位于 0.30m 墙面外侧，避免被墙体遮挡） */}
      <Sign pos={[0, 0, 0.162]} w={w - 0.04} h={h - 0.04} map={latticeTex()} glow={0.45} />
      <Sign pos={[0, 0, -0.162]} rot={[0, Math.PI, 0]} w={w - 0.04} h={h - 0.04} map={latticeTex()} glow={0.35} />
      {/* 实体 3D 木棂十字格条（凸出纸面，消除贴纸感） */}
      {[-1, 1].map((side) => (
        <group key={side} position={[0, 0, side * 0.188]}>
          <Deco pos={[0, 0, 0]} size={[w - 0.04, 0.045, 0.048]} mat={mat} />
          <Deco pos={[-w * 0.25, 0, 0]} size={[0.045, h - 0.04, 0.048]} mat={mat} />
          <Deco pos={[0, 0, 0]} size={[0.045, h - 0.04, 0.048]} mat={mat} />
          <Deco pos={[w * 0.25, 0, 0]} size={[0.045, h - 0.04, 0.048]} mat={mat} />
        </group>
      ))}
      {/* 凸出深木外框 + 宽大窗台 */}
      <Deco pos={[0, h / 2 + 0.075, 0]} size={[w + 0.3, 0.14, 0.5]} mat={mat} />
      <Deco pos={[0, -h / 2 - 0.075, 0]} size={[w + 0.38, 0.14, 0.58]} mat={mat} />
      <Deco pos={[-w / 2 - 0.075, 0, 0]} size={[0.14, h + 0.04, 0.48]} mat={mat} />
      <Deco pos={[w / 2 + 0.075, 0, 0]} size={[0.14, h + 0.04, 0.48]} mat={mat} />
    </group>
  );
}

/** 门帘（蓝布，两片微微摆动） */
function Curtain({ pos, rotY, w, h }: { pos: V3; rotY: number; w: number; h: number }) {
  const a = useRef<THREE.Mesh>(null);
  const b = useRef<THREE.Mesh>(null);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2f5d8a', roughness: 0.95, side: THREE.DoubleSide }), []);
  useFrame(({ clock }) => {
    if (R.userPaused || R.tabHidden) return;
    const t = clock.elapsedTime;
    const near = R.playerPos.distanceTo(new THREE.Vector3(...pos)) < 1.4 ? 0.5 : 0;
    if (a.current) a.current.rotation.x = Math.sin(t * 1.7) * 0.04 + near;
    if (b.current) b.current.rotation.x = Math.sin(t * 1.5 + 1) * 0.04 + near;
  });
  return (
    <group position={pos} rotation={[0, rotY, 0]}>
      <Deco pos={[0, h + 0.05, 0]} size={[w + 0.2, 0.06, 0.06]} mat={flat('#3a2a1e')} />
      {[-1, 1].map((s) => (
        <group key={s} position={[(s * w) / 4, h, 0]}>
          <mesh ref={s < 0 ? a : b} position={[0, -h * 0.36, 0]} material={mat} castShadow>
            <planeGeometry args={[w / 2 - 0.02, h * 0.72]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// ---------------- 楼梯（立柱架空木构 + 下方酒坛/木箱/扫帚杂物） ----------------
function Stairs({ m }: { m: ReturnType<typeof useInnMats> }) {
  const s1len = Math.hypot(STAIR1.zStart - STAIR1.zEnd, STAIR1.y1 - STAIR1.y0);
  const s1ang = Math.atan2(STAIR1.y1 - STAIR1.y0, STAIR1.zStart - STAIR1.zEnd);
  const s2len = Math.hypot(STAIR2.xStart - STAIR2.xEnd, STAIR2.y1 - STAIR2.y0);
  const s2ang = Math.atan2(STAIR2.y1 - STAIR2.y0, STAIR2.xStart - STAIR2.xEnd);
  const w1 = STAIR1.x1 - STAIR1.x0;
  const cx1 = (STAIR1.x0 + STAIR1.x1) / 2;
  const steps: ReactNode[] = [];
  const n = 8;
  for (let i = 0; i < n; i++) {
    const run = (STAIR1.zStart - STAIR1.zEnd) / n;
    const top = STAIR1.y0 + ((i + 1) * (STAIR1.y1 - STAIR1.y0)) / n;
    steps.push(<Deco key={`a${i}`} pos={[cx1, top - 0.04, STAIR1.zStart - run * (i + 0.5)]} size={[w1, 0.08, run + 0.04]} mat={m.woodDark} />);
  }
  const d2 = STAIR2.z1 - STAIR2.z0;
  const cz2 = (STAIR2.z0 + STAIR2.z1) / 2;
  for (let i = 0; i < n; i++) {
    const run = (STAIR2.xStart - STAIR2.xEnd) / n;
    const top = STAIR2.y0 + ((i + 1) * (STAIR2.y1 - STAIR2.y0)) / n;
    steps.push(<Deco key={`b${i}`} pos={[STAIR2.xStart - run * (i + 0.5), top - 0.04, cz2]} size={[run + 0.04, 0.08, d2]} mat={m.woodDark} />);
  }
  const midZ1 = (STAIR1.zStart + STAIR1.zEnd) / 2;
  const midY1 = (STAIR1.y0 + STAIR1.y1) / 2;
  const midX2 = (STAIR2.xStart + STAIR2.xEnd) / 2;
  const midY2 = (STAIR2.y0 + STAIR2.y1) / 2;
  const strawMat = useMemo(() => flat('#b89b5e', { rough: 0.95 }), []);
  const bambooMat = useMemo(() => flat('#7d6138', { rough: 0.8 }), []);
  return (
    <group>
      {steps}
      {/* 坡道与平台踏面碰撞（KCC 平滑上楼） */}
      <CuboidCollider args={[w1 / 2, 0.1, s1len / 2]} position={[cx1, midY1 - 0.1 / Math.cos(s1ang), midZ1]} rotation={[s1ang, 0, 0]} />
      <CuboidCollider args={[s2len / 2, 0.1, d2 / 2]} position={[midX2, midY2 - 0.1 / Math.cos(s2ang), cz2]} rotation={[0, 0, -s2ang]} />
      {/* 休息平台厚木板 */}
      <Block pos={[cx1, LANDING.y - 0.09, (LANDING.z0 + LANDING.z1) / 2]} size={[w1 + 0.08, 0.18, LANDING.z1 - LANDING.z0 + 0.08]} mat={m.woodDark} />

      {/* 真实的立柱架空承重木构（移除原先实心大木块） */}
      {[
        [LANDING.x0 + 0.08, LANDING.z0 + 0.08, LANDING.y],
        [LANDING.x1 - 0.08, LANDING.z0 + 0.08, LANDING.y],
        [LANDING.x0 + 0.08, LANDING.z1 - 0.08, LANDING.y],
        [LANDING.x1 - 0.08, LANDING.z1 - 0.08, LANDING.y],
        [STAIR2.xEnd + 0.6, STAIR2.z0 + 0.08, 2.55],
        [STAIR2.xEnd + 0.6, STAIR2.z1 - 0.08, 2.55],
      ].map(([x, z, h], i) => (
        <Block key={i} pos={[x, h / 2, z]} size={[0.16, h, 0.16]} mat={m.woodFrame} />
      ))}
      {/* 横撑与斜撑 */}
      <Deco pos={[cx1, LANDING.y - 0.24, LANDING.z1 - 0.08]} size={[w1, 0.12, 0.12]} mat={m.woodFrame} />
      <Deco pos={[cx1, 0.48, LANDING.z0 + 0.08]} size={[w1, 0.09, 0.09]} mat={m.woodFrame} />
      <Deco pos={[midX2, 1.35, STAIR2.z1 - 0.08]} size={[STAIR2.xStart - STAIR2.xEnd - 0.3, 0.1, 0.1]} mat={m.woodFrame} />

      {/* 楼梯下方架空杂物：叠放木箱 + 粗陶酒坛 + 斜靠竹扫帚 */}
      <group position={[6.7, 0, -4.95]}>
        <Block pos={[0, 0.32, 0]} size={[0.72, 0.64, 0.68]} mat={m.woodPanel} />
        <Deco pos={[0.04, 0.9, 0.02]} size={[0.56, 0.52, 0.56]} rot={[0, 0.25, 0]} mat={m.woodDark} />
        <group position={[0.92, 0, 0.15]}>
          <JarVisual scale={0.85} />
        </group>
        <group position={[1.48, 0, -0.18]}>
          <JarVisual scale={0.72} />
        </group>
        <group position={[1.18, 0, -0.32]}>
          <JarVisual scale={0.68} />
        </group>
        {/* 斜靠立柱的竹扫帚 */}
        <group position={[-0.62, 0.05, 0.42]} rotation={[0.16, 0.2, -0.24]}>
          <mesh position={[0, 0.78, 0]} material={bambooMat} castShadow>
            <cylinderGeometry args={[0.018, 0.02, 1.48, 8]} />
          </mesh>
          <mesh position={[0, 0.16, 0]} material={strawMat} castShadow>
            <coneGeometry args={[0.15, 0.38, 10]} />
          </mesh>
        </group>
      </group>

      {/* 斜梁 */}
      <Deco pos={[STAIR1.x0 - 0.04, midY1 - 0.15, midZ1]} size={[0.1, 0.34, s1len]} rot={[s1ang, 0, 0]} mat={m.woodFrame} />
      <Deco pos={[STAIR1.x1 + 0.04, midY1 - 0.15, midZ1]} size={[0.1, 0.34, s1len]} rot={[s1ang, 0, 0]} mat={m.woodFrame} />
      <Deco pos={[midX2, midY2 - 0.15, STAIR2.z1 + 0.04]} size={[s2len, 0.34, 0.1]} rot={[0, 0, -s2ang]} mat={m.woodFrame} />
      {/* 木扶手（方格栏杆） */}
      <group position={[STAIR1.x0, midY1, midZ1]} rotation={[s1ang, Math.PI / 2, 0]}>
        <Railing pos={[0, 0, 0]} len={s1len} mat={m.woodFrame} />
      </group>
      <group position={[STAIR1.x1, midY1, midZ1]} rotation={[s1ang, Math.PI / 2, 0]}>
        <Railing pos={[0, 0, 0]} len={s1len} mat={m.woodFrame} />
      </group>
      <group position={[midX2, midY2, STAIR2.z1]} rotation={[0, 0, -s2ang]}>
        <Railing pos={[0, 0, 0]} len={s2len} mat={m.woodFrame} />
      </group>
      <Railing pos={[LANDING.x1, LANDING.y, (LANDING.z0 + LANDING.z1) / 2]} len={LANDING.z1 - LANDING.z0} rotY={Math.PI / 2} mat={m.woodFrame} />
      {/* 楼梯起步望柱 + 雕花柱头 */}
      <Block pos={[STAIR1.x0, 0.65, STAIR1.zStart + 0.05]} size={[0.16, 1.3, 0.16]} mat={m.woodFrame} />
      <Block pos={[STAIR1.x1, 0.65, STAIR1.zStart + 0.05]} size={[0.16, 1.3, 0.16]} mat={m.woodFrame} />
      <Deco pos={[STAIR1.x0, 1.35, STAIR1.zStart + 0.05]} size={[0.2, 0.1, 0.2]} mat={m.woodDark} />
      <Deco pos={[STAIR1.x1, 1.35, STAIR1.zStart + 0.05]} size={[0.2, 0.1, 0.2]} mat={m.woodDark} />
    </group>
  );
}

// ---------------- 柜台 + 酒架 ----------------
function Counter({ m }: { m: ReturnType<typeof useInnMats> }) {
  const len = COUNTER.z1 - COUNTER.z0;
  const cz = (COUNTER.z0 + COUNTER.z1) / 2;
  const x = COUNTER.x;
  const brass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#c49642', metalness: 0.72, roughness: 0.34 }), []);
  const beads = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    for (let r = 0; r < 9; r++)
      for (let b = 0; b < 7; b++) {
        const g = new THREE.SphereGeometry(0.022, 8, 6);
        g.scale(1, 0.7, 1);
        g.translate(-0.2 + r * 0.05, 0, -0.08 + b * 0.028 + (b > 1 ? 0.03 : 0));
        parts.push(g);
      }
    return mergeGeometries(parts)!;
  }, []);
  const shelfX = HALL.x0 + 0.35;
  const shelfZ0 = -2.4;
  const shelfZ1 = 3.3;
  const tiers = [0.55, 1.25, 1.95, 2.6];
  const jars: ReactNode[] = [];
  tiers.slice(0, 3).forEach((y, ti) => {
    for (let i = 0; i < 9; i++) {
      const z = shelfZ0 + 0.35 + i * ((shelfZ1 - shelfZ0 - 0.7) / 8);
      const vase = (i + ti) % 4 === 2;
      jars.push(
        <group key={`${ti}_${i}`} position={[shelfX, y + 0.03, z]} rotation={[0, Math.PI / 2 + (i % 3) * 0.3, 0]}>
          {vase ? <VaseVisual scale={0.8} /> : <JarVisual scale={0.55 + ((i * 7) % 3) * 0.05} />}
        </group>,
      );
    }
  });
  return (
    <group>
      {/* L 型柜台 + 倒角台面 + 底座踢脚线 */}
      <Block pos={[x, COUNTER.h / 2, cz]} size={[COUNTER.depth, COUNTER.h, len]} mat={m.woodDark} cam />
      <Block pos={[(x + HALL.x0) / 2 - 0.1, COUNTER.h / 2, COUNTER.z1 - 0.35]} size={[x - HALL.x0 - 0.2, COUNTER.h, COUNTER.depth]} mat={m.woodDark} />
      <Deco pos={[x + 0.05, COUNTER.h + 0.045, cz]} size={[COUNTER.depth + 0.22, 0.065, len + 0.16]} mat={m.woodFrame} />
      <Deco pos={[x + 0.04, COUNTER.h + 0.005, cz]} size={[COUNTER.depth + 0.14, 0.04, len + 0.08]} mat={m.woodPanel} />
      <Deco pos={[(x + HALL.x0) / 2 - 0.1, COUNTER.h + 0.045, COUNTER.z1 - 0.35]} size={[x - HALL.x0 + 0.06, 0.065, COUNTER.depth + 0.16]} mat={m.woodFrame} />
      <Deco pos={[x + COUNTER.depth / 2 + 0.02, 0.07, cz]} size={[0.06, 0.14, len + 0.04]} mat={m.woodFrame} />
      {/* 柜台正面雕框嵌板 + 四角铜铆钉 + 红菱形斗方 */}
      {[-2, -1, 0, 1, 2].map((i) => {
        const pz = cz + i * (len / 5);
        const pw = len / 5 - 0.18;
        return (
          <group key={i}>
            <Deco pos={[x + COUNTER.depth / 2 + 0.025, 0.56, pz]} size={[0.04, 0.72, pw]} mat={m.woodPanel} />
            <Deco pos={[x + COUNTER.depth / 2 + 0.042, 0.93, pz]} size={[0.03, 0.045, pw + 0.04]} mat={m.woodFrame} />
            <Deco pos={[x + COUNTER.depth / 2 + 0.042, 0.19, pz]} size={[0.03, 0.045, pw + 0.04]} mat={m.woodFrame} />
            {[-1, 1].map((dy) =>
              [-1, 1].map((dz) => (
                <mesh key={`${dy}${dz}`} position={[x + COUNTER.depth / 2 + 0.052, 0.56 + dy * 0.3, pz + dz * (pw * 0.42)]} material={brass}>
                  <sphereGeometry args={[0.015, 8, 6]} />
                </mesh>
              )),
            )}
          </group>
        );
      })}
      <Sign pos={[x + COUNTER.depth / 2 + 0.06, 0.58, cz]} rot={[0, Math.PI / 2, 0]} w={0.7} h={0.7} map={doufangTex('福')} />
      {/* 算盘 */}
      <group position={[x + 0.05, COUNTER.h + 0.12, cz + 0.6]} rotation={[0, Math.PI / 2, 0]}>
        <Deco pos={[0, -0.02, 0]} size={[0.5, 0.03, 0.26]} mat={m.woodFrame} />
        <mesh geometry={beads} material={flat('#3a1d12', { rough: 0.4 })} castShadow />
        <Deco pos={[0, 0.0, -0.02]} size={[0.5, 0.02, 0.02]} mat={m.woodFrame} />
      </group>
      {/* 账本 */}
      <group position={[x + 0.05, COUNTER.h + 0.11, cz - 0.4]} rotation={[0, 0.3, 0]}>
        <Deco pos={[0, 0, 0]} size={[0.32, 0.05, 0.24]} mat={flat('#efe3c4')} />
        <Deco pos={[0, 0.03, 0]} size={[0.34, 0.012, 0.26]} mat={flat('#2b3a5a')} />
      </group>
      {/* 笔筒 */}
      <group position={[x - 0.05, COUNTER.h + 0.18, cz - 1.3]}>
        <mesh material={flat('#4a6a5a', { rough: 0.3 })} castShadow>
          <cylinderGeometry args={[0.06, 0.06, 0.18, 12]} />
        </mesh>
        {[-0.02, 0.02, 0].map((o, i) => (
          <mesh key={i} position={[o, 0.14, o * 0.5]} rotation={[0.1 * (i - 1), 0, 0.15 * (i - 1)]} material={flat('#7a5a30')}>
            <cylinderGeometry args={[0.008, 0.008, 0.25, 6]} />
          </mesh>
        ))}
      </group>
      {/* 茶壶 + 茶杯 */}
      <group position={[x + 0.02, COUNTER.h + 0.17, cz + 1.7]}>
        <mesh material={flat('#6b3a24', { rough: 0.35 })} castShadow>
          <sphereGeometry args={[0.11, 16, 12]} />
        </mesh>
        <mesh position={[0.12, 0.02, 0]} rotation={[0, 0, -0.9]} material={flat('#6b3a24', { rough: 0.35 })}>
          <cylinderGeometry args={[0.015, 0.025, 0.12, 8]} />
        </mesh>
        <mesh position={[-0.12, 0.02, 0]} rotation={[Math.PI / 2, 0, 0]} material={flat('#6b3a24')}>
          <torusGeometry args={[0.05, 0.012, 6, 12]} />
        </mesh>
        {[0.15, 0.25].map((z) => (
          <mesh key={z} position={[-0.02, -0.08, z]} material={flat('#e8e2d4', { rough: 0.3 })}>
            <cylinderGeometry args={[0.035, 0.028, 0.05, 10]} />
          </mesh>
        ))}
      </group>
      {/* 满墙木酒架 */}
      <group>
        {[shelfZ0, (shelfZ0 + shelfZ1) / 2, shelfZ1].map((z, i) => (
          <Deco key={i} pos={[shelfX, 1.45, z]} size={[0.5, 2.9, 0.1]} mat={m.woodFrame} />
        ))}
        {tiers.map((y, i) => (
          <Deco key={i} pos={[shelfX, y, (shelfZ0 + shelfZ1) / 2]} size={[0.52, 0.06, shelfZ1 - shelfZ0 + 0.1]} mat={m.woodDark} />
        ))}
        <Deco pos={[HALL.x0 + 0.12, 1.45, (shelfZ0 + shelfZ1) / 2]} size={[0.04, 2.9, shelfZ1 - shelfZ0]} mat={m.woodPanel} />
        <CuboidCollider args={[0.28, 1.45, (shelfZ1 - shelfZ0) / 2]} position={[shelfX, 1.45, (shelfZ0 + shelfZ1) / 2]} />
        {jars}
      </group>
      {/* 菜牌：酒架上方一排红色竖牌 */}
      {['羊肉泡馍', '肉夹馍', '油泼面', '臊子面', '葫芦头', '凉皮', '酱牛肉', '女儿红'].map((t, i) => (
        <Sign key={t} pos={[HALL.x0 + 0.18, 3.6 - [...t].length * 0.11, -2.2 + i * 0.75]} rot={[0, Math.PI / 2, 0]} w={0.32} h={0.3 * [...t].length * 0.9 + 0.18} map={menuTagTex(t)} />
      ))}
    </group>
  );
}

// ---------------- 屋顶 ----------------
function Roof({ m }: { m: ReturnType<typeof useInnMats> }) {
  const half = HALL.z1 + ROOF.overhang;
  const rise = ROOF.ridge - ROOF.eave;
  const ang = Math.atan2(rise, half);
  const slope = Math.hypot(half, rise);
  const width = HALL.x1 - HALL.x0 + 2.4;
  const mats = useMemo(() => [roofMaterial(), roofMaterial()], []);
  const eaveTiles = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const n = Math.round(width / 0.32);
    for (let i = 0; i <= n; i++) {
      const g = new THREE.CylinderGeometry(0.09, 0.09, 0.06, 10);
      g.rotateX(Math.PI / 2);
      g.translate(-width / 2 + i * (width / n), 0, 0);
      parts.push(g);
    }
    return mergeGeometries(parts)!;
  }, [width]);
  const gable = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(HALL.z0, 0);
    s.lineTo(HALL.z1, 0);
    s.lineTo(0, rise * (HALL.z1 / half) + 0.02);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false });
    g.rotateY(Math.PI / 2);
    return g;
  }, [half, rise]);
  const tileDark = flat('#4f585d', { rough: 0.9 });
  return (
    <group>
      {[-1, 1].map((side, i) => (
        <mesh
          key={side}
          material={mats[i]}
          geometry={wbox(width, 0.28, slope)}
          position={[0, (ROOF.eave + ROOF.ridge) / 2, (side * half) / 2]}
          rotation={[side * ang, 0, 0]}
          castShadow
          receiveShadow
        />
      ))}
      {/* 正脊 + 起翘鸱吻 */}
      <Deco pos={[0, ROOF.ridge + 0.18, 0]} size={[width + 0.2, 0.42, 0.55]} mat={tileDark} />
      <Deco pos={[0, ROOF.ridge + 0.42, 0]} size={[width - 0.4, 0.1, 0.36]} mat={tileDark} />
      {[-1, 1].map((s) => (
        <group key={s} position={[s * (width / 2 + 0.05), ROOF.ridge + 0.55, 0]} rotation={[0, s > 0 ? 0 : Math.PI, 0]}>
          <mesh material={tileDark} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <torusGeometry args={[0.32, 0.12, 8, 14, Math.PI * 1.2]} />
          </mesh>
        </group>
      ))}
      {/* 瓦当 + 檐口封檐板 */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh geometry={eaveTiles} material={tileDark} position={[0, ROOF.eave - 0.05, s * (half + 0.02)]} castShadow />
          <Deco pos={[0, ROOF.eave - 0.22, s * (half - 0.05)]} size={[width, 0.22, 0.1]} mat={m.woodFrame} />
        </group>
      ))}
      {/* 飞檐翘角 */}
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => (
          <Deco key={`${sx}${sz}`} pos={[sx * (width / 2 - 0.1), ROOF.eave + 0.15, sz * (half - 0.1)]} size={[0.9, 0.16, 0.2]} rot={[0, sx * sz * 0.785, sx * 0.35]} mat={tileDark} />
        )),
      )}
      {/* 山墙 */}
      {[HALL.x0 - 0.15, HALL.x1 - 0.15].map((x) => (
        <mesh key={x} geometry={gable} material={m.plaster} position={[x, HALL.h, 0]} castShadow receiveShadow />
      ))}
      {/* 室内梁架（随屋顶淡出） */}
      {[-7.4, -3.7, 0, 3.7, 7.4].map((x) => (
        <Deco key={x} pos={[x, HALL.h - 0.1, 0]} size={[0.28, 0.32, HALL.z1 - HALL.z0]} mat={m.woodFrame} />
      ))}
      <Deco pos={[0, ROOF.ridge - 0.4, 0]} size={[HALL.x1 - HALL.x0, 0.3, 0.3]} mat={m.woodFrame} />
      {[-1, 1].map((s) => (
        <Deco key={s} pos={[0, (ROOF.eave + ROOF.ridge) / 2 - 0.35, s * 4]} size={[HALL.x1 - HALL.x0, 0.22, 0.22]} mat={m.woodFrame} />
      ))}
    </group>
  );
}

export function RoofColliders() {
  const half = HALL.z1 + ROOF.overhang;
  const rise = ROOF.ridge - ROOF.eave;
  const ang = Math.atan2(rise, half);
  const slope = Math.hypot(half, rise);
  const width = HALL.x1 - HALL.x0 + 2.4;
  return (
    <>
      {[-1, 1].map((side) => (
        <CuboidCollider key={side} args={[width / 2, 0.14, slope / 2]} position={[0, (ROOF.eave + ROOF.ridge) / 2, (side * half) / 2]} rotation={[side * ang, 0, 0]} />
      ))}
      <CuboidCollider args={[width / 2, 0.2, 0.3]} position={[0, ROOF.ridge + 0.05, 0]} />
    </>
  );
}

// ---------------- 门脸 ----------------
function Facade({ m }: { m: ReturnType<typeof useInnMats> }) {
  const flagRef = useRef<THREE.Mesh>(null);
  const flagGeo = useMemo(() => new THREE.PlaneGeometry(0.9, 1.8, 8, 12), []);
  const base = useMemo(() => Float32Array.from(flagGeo.attributes.position.array as Float32Array), [flagGeo]);
  useFrame(({ clock }) => {
    const pos = flagGeo.attributes.position as THREE.BufferAttribute;
    const t = clock.elapsedTime;
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3];
      const y = base[i * 3 + 1];
      const k = (0.9 - y) / 1.8; // 越往下摆动越大
      pos.setZ(i, Math.sin(t * 2.4 + y * 2.2 + x * 1.5) * 0.12 * k);
      pos.setX(i, x + Math.sin(t * 1.3 + y) * 0.05 * k);
    }
    pos.needsUpdate = true;
    flagGeo.computeVertexNormals();
  });
  const X = HALL.x1 + 0.16;
  return (
    <group>
      {/* 牌匾：黑漆金字“同福客栈” */}
      <group position={[X + 0.12, 4.75, 0]} rotation={[0, Math.PI / 2, 0]}>
        <Deco pos={[0, 0, -0.06]} size={[4.9, 1.45, 0.14]} mat={m.woodFrame} />
        <Sign pos={[0, 0, 0.02]} w={4.7} h={1.28} map={plaqueTex('同福客栈')} />
      </group>
      {/* 门檐：小青瓦披檐 + 朱红檐柱 */}
      <mesh geometry={wbox(1.9, 0.18, 9.2)} material={roofMaterial()} position={[X + 0.85, 3.72, 0]} rotation={[0, 0, -0.32]} castShadow receiveShadow />
      <Deco pos={[X + 1.72, 3.42, 0]} size={[0.14, 0.2, 9.2]} mat={m.woodFrame} />
      {[-3.9, 3.9].map((z) => (
        <group key={z}>
          <Block pos={[X + 1.6, 1.75, z]} size={[0.26, 3.5, 0.26]} mat={m.woodRed} cam={false} />
          <Block pos={[X + 1.6, 0.12, z]} size={[0.45, 0.24, 0.45]} mat={m.stoneBase} />
        </group>
      ))}
      {/* 门框 + 对联 */}
      <Deco pos={[X + 0.02, DOOR_EAST.h + 0.12, 0]} size={[0.3, 0.24, DOOR_EAST.z1 - DOOR_EAST.z0 + 0.5]} mat={m.woodFrame} />
      {[DOOR_EAST.z0 - 0.12, DOOR_EAST.z1 + 0.12].map((z) => (
        <Deco key={z} pos={[X + 0.02, DOOR_EAST.h / 2, z]} size={[0.3, DOOR_EAST.h, 0.24]} mat={m.woodFrame} />
      ))}
      <Sign pos={[X + 0.2, 1.75, DOOR_EAST.z1 + 0.6]} rot={[0, Math.PI / 2, 0]} w={0.42} h={2.8} map={coupletTex('生意兴隆通四海')} />
      <Sign pos={[X + 0.2, 1.75, DOOR_EAST.z0 - 0.6]} rot={[0, Math.PI / 2, 0]} w={0.42} h={2.8} map={coupletTex('财源茂盛达三江')} />
      {/* 敞开的糊纸木格大门（两扇向内开） */}
      {[-1, 1].map((s) => {
        const hinge = s < 0 ? DOOR_EAST.z0 : DOOR_EAST.z1;
        const w = (DOOR_EAST.z1 - DOOR_EAST.z0) / 2;
        return (
          <group key={s} position={[HALL.x1 - 0.1, 0, hinge]} rotation={[0, s * -1.35, 0]}>
            <group position={[-0.03, 0, -s * w * 0.5]}>
              <Deco pos={[0, DOOR_EAST.h / 2 - 0.05, 0]} size={[0.07, DOOR_EAST.h - 0.1, w]} mat={m.woodDark} />
              <Sign pos={[0.045, DOOR_EAST.h * 0.68, 0]} rot={[0, Math.PI / 2, 0]} w={w * 0.82} h={DOOR_EAST.h * 0.42} map={latticeTex()} glow={0.15} />
              <Sign pos={[-0.045, DOOR_EAST.h * 0.68, 0]} rot={[0, -Math.PI / 2, 0]} w={w * 0.82} h={DOOR_EAST.h * 0.42} map={latticeTex()} glow={0.15} />
            </group>
          </group>
        );
      })}
      {/* 雕花窗棂 */}
      {[-5.6, 5.6].map((z) => (
        <LatticeWindow key={z} pos={[HALL.x1, 2.0, z]} rotY={Math.PI / 2} w={2.6} h={1.5} mat={m.woodFrame} />
      ))}
      {[-5, 0, 5].map((z) => (
        <LatticeWindow key={`u${z}`} pos={[HALL.x1, 5.1, z]} rotY={Math.PI / 2} w={2.2} h={1.0} mat={m.woodFrame} />
      ))}
      {/* 外墙青砖墙裙 */}
      {[
        [HALL.z0, DOOR_EAST.z0 - 0.25],
        [DOOR_EAST.z1 + 0.25, HALL.z1],
      ].map(([a, b]) => (
        <Deco key={a} pos={[X + 0.06, 0.45, (a + b) / 2]} size={[0.1, 0.9, b - a]} mat={m.brick} />
      ))}
      {/* 门口两盏红灯笼 */}
      <Lantern pos={[X + 1.35, 3.45, -2.0]} scale={1.15} rope={0.25} light intensity={5} />
      <Lantern pos={[X + 1.35, 3.45, 2.0]} scale={1.15} rope={0.25} light intensity={5} />
      {/* 迎风“酒”字幌子 */}
      <group position={[X + 2.6, 0, 5.4]}>
        <Block pos={[0, 2.9, 0]} size={[0.12, 5.8, 0.12]} mat={m.woodFrame} />
        <Deco pos={[0, 5.6, -0.6]} size={[0.08, 0.08, 1.3]} mat={m.woodFrame} />
        <mesh ref={flagRef} geometry={flagGeo} position={[0, 4.65, -0.65]} rotation={[0, Math.PI / 2, 0]} castShadow>
          <meshStandardMaterial map={wineFlagTex()} side={THREE.DoubleSide} roughness={0.95} />
        </mesh>
      </group>
      {/* 公告墙：通缉令 / 告示 */}
      <group position={[X + 0.12, 1.8, 6.6]} rotation={[0, Math.PI / 2, 0]}>
        <Deco pos={[0, 0, -0.05]} size={[2.1, 1.5, 0.06]} mat={m.woodPanel} />
        <Sign pos={[-0.55, 0.05, 0]} w={0.72} h={1.0} map={noticeTex('通缉', '姬无命 赏银五百两')} />
        <Sign pos={[0.45, 0.1, 0]} w={0.72} h={1.0} map={noticeTex('告示', '七侠镇严禁斗殴')} />
      </group>
    </group>
  );
}

/** 大堂接触暗部 AO：墙脚柔和阴影带 + 主柱底座暗圈 + 柜台/楼梯下方柔和接触暗影 */
function HallAO() {
  const edgeMat = useMemo(() => new THREE.MeshBasicMaterial({ map: cornerShadowTex(), transparent: true, opacity: 0.9, depthWrite: false }), []);
  const blobMat = useMemo(() => new THREE.MeshBasicMaterial({ map: blobShadowTex(), transparent: true, opacity: 0.62, depthWrite: false }), []);
  const w = HALL.x1 - HALL.x0;
  const d = HALL.z1 - HALL.z0;
  return (
    <group renderOrder={1}>
      {/* 四面墙脚接触阴影带 */}
      <mesh position={[0, 0.012, HALL.z0 + 0.72]} rotation={[-Math.PI / 2, 0, 0]} material={edgeMat}>
        <planeGeometry args={[w - 0.3, 1.3]} />
      </mesh>
      <mesh position={[0, 0.012, HALL.z1 - 0.72]} rotation={[-Math.PI / 2, 0, Math.PI]} material={edgeMat}>
        <planeGeometry args={[w - 0.3, 1.3]} />
      </mesh>
      <mesh position={[HALL.x0 + 0.72, 0.012, 0]} rotation={[-Math.PI / 2, 0, -Math.PI / 2]} material={edgeMat}>
        <planeGeometry args={[d - 0.3, 1.3]} />
      </mesh>
      <mesh position={[HALL.x1 - 0.72, 0.012, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 2]} material={edgeMat}>
        <planeGeometry args={[d - 0.3, 1.3]} />
      </mesh>
      {/* 柜台前侧地面阴影带 */}
      <mesh position={[COUNTER.x + COUNTER.depth / 2 + 0.55, 0.014, (COUNTER.z0 + COUNTER.z1) / 2]} rotation={[-Math.PI / 2, 0, -Math.PI / 2]} material={edgeMat}>
        <planeGeometry args={[COUNTER.z1 - COUNTER.z0 + 0.4, 1.1]} />
      </mesh>
      {/* 两根朱红主柱底座柔和接触暗影 */}
      {[
        [-1.6, 0.5],
        [3.3, 0.5],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.015, z]} rotation={[-Math.PI / 2, 0, 0]} material={blobMat}>
          <planeGeometry args={[1.65, 1.65]} />
        </mesh>
      ))}
      {/* 楼梯下方杂物区接触暗影 */}
      <mesh position={[7.4, 0.014, -4.8]} rotation={[-Math.PI / 2, 0, 0]} material={blobMat}>
        <planeGeometry args={[3.4, 2.2]} />
      </mesh>
    </group>
  );
}

// ---------------- 主体 ----------------
export function Inn() {
  const m = useInnMats();
  const T = 0.3; // 墙厚
  const H = HALL.h;
  const zN = HALL.z0,
    zS = HALL.z1,
    xW = HALL.x0,
    xE = HALL.x1;
  return (
    <group>
      <RigidBody type="fixed" colliders={false}>
        {/* 大堂地面：灰方砖 */}
        <Block pos={[0, -0.1, 0]} size={[xE - xW, 0.2, zS - zN]} mat={m.floor} cast={false} />

        {/* 北墙（通后院门洞 + 二楼厢房） */}
        <Block pos={[(xW + DOOR_YARD.x0) / 2, H / 2, zN]} size={[DOOR_YARD.x0 - xW, H, T]} mat={m.plaster} cam />
        <Block pos={[(DOOR_YARD.x1 + xE) / 2, H / 2, zN]} size={[xE - DOOR_YARD.x1, H, T]} mat={m.plaster} cam />
        <Block pos={[(DOOR_YARD.x0 + DOOR_YARD.x1) / 2, (DOOR_YARD.h + H) / 2, zN]} size={[DOOR_YARD.x1 - DOOR_YARD.x0, H - DOOR_YARD.h, T]} mat={m.plaster} cam />
        {/* 西墙（通厨房门洞） */}
        <Block pos={[xW, H / 2, (zN + DOOR_KITCHEN.z0) / 2]} size={[T, H, DOOR_KITCHEN.z0 - zN]} mat={m.plaster} cam />
        <Block pos={[xW, H / 2, (DOOR_KITCHEN.z1 + zS) / 2]} size={[T, H, zS - DOOR_KITCHEN.z1]} mat={m.plaster} cam />
        <Block pos={[xW, (DOOR_KITCHEN.h + H) / 2, (DOOR_KITCHEN.z0 + DOOR_KITCHEN.z1) / 2]} size={[T, H - DOOR_KITCHEN.h, DOOR_KITCHEN.z1 - DOOR_KITCHEN.z0]} mat={m.plaster} cam />
        {/* 东墙（大门） */}
        <Block pos={[xE, H / 2, (zN + DOOR_EAST.z0) / 2]} size={[T, H, DOOR_EAST.z0 - zN]} mat={m.plaster} cam />
        <Block pos={[xE, H / 2, (DOOR_EAST.z1 + zS) / 2]} size={[T, H, zS - DOOR_EAST.z1]} mat={m.plaster} cam />
        <Block pos={[xE, (DOOR_EAST.h + H) / 2, 0]} size={[T, H - DOOR_EAST.h, DOOR_EAST.z1 - DOOR_EAST.z0]} mat={m.plaster} cam />

        {/* 南墙碰撞（视觉在 Cutaway 内，可淡出） */}
        <CuboidCollider args={[(xE - xW) / 2, H / 2, T / 2]} position={[0, H / 2, zS]} />

        {/* 二楼回廊 */}
        <Block pos={[0, GALLERY.y - GALLERY.thick / 2, (zN + GALLERY.zFront) / 2]} size={[xE - xW, GALLERY.thick, GALLERY.zFront - zN]} mat={m.woodDark} />
        <Deco pos={[0, GALLERY.y - GALLERY.thick - 0.1, GALLERY.zFront + 0.05]} size={[xE - xW, 0.22, 0.2]} mat={m.woodFrame} />
        <Railing pos={[(xW + 4.6) / 2, GALLERY.y, GALLERY.zFront + 0.06]} len={4.6 - xW} mat={m.woodFrame} />
        <Railing pos={[(5.6 + xE) / 2, GALLERY.y, GALLERY.zFront + 0.06]} len={xE - 5.6} mat={m.woodFrame} />
        {/* 回廊立柱（深褐旧木） */}
        {[-10.7, -7.4, -3.2, 1.0, 4.4, 9.9].map((x) => (
          <Block key={x} pos={[x, GALLERY.y / 2, GALLERY.zFront + 0.12]} size={[0.24, GALLERY.y, 0.24]} mat={m.woodFrame} />
        ))}
        {/* 大堂旧朱红主柱 + 柱础 */}
        {[
          [-1.6, 0.5],
          [3.3, 0.5],
        ].map(([x, z]) => (
          <group key={x}>
            <mesh position={[x, H / 2, z]} material={m.woodRed} castShadow receiveShadow>
              <cylinderGeometry args={[0.22, 0.24, H, 16]} />
            </mesh>
            <mesh position={[x, 0.12, z]} material={m.stoneBase} castShadow receiveShadow>
              <cylinderGeometry args={[0.36, 0.4, 0.24, 16]} />
            </mesh>
            <CuboidCollider args={[0.26, H / 2, 0.26]} position={[x, H / 2, z]} />
          </group>
        ))}

        <Stairs m={m} />
        <Counter m={m} />
        <Kitchen m={m} />
        <RoofColliders />
      </RigidBody>

      {/* ---- 大堂接触暗部 AO（墙脚 / 柱底 / 柜台底，增强空间厚重感且零性能开销） ---- */}
      <HallAO />

      {/* ---- 室内墙面木框架 ---- */}
      <WallTrim axis="z" at={zN} from={xW} to={xE} inward={1} mat={m.woodFrame} low={m.plasterLow} skip={[[DOOR_YARD.x0, DOOR_YARD.x1]]} />
      <WallTrim axis="x" at={xW} from={zN} to={zS} inward={1} mat={m.woodFrame} low={m.plasterLow} skip={[[DOOR_KITCHEN.z0, DOOR_KITCHEN.z1]]} />
      <WallTrim axis="x" at={xE} from={zN} to={zS} inward={-1} mat={m.woodFrame} low={m.plasterLow} skip={[[DOOR_EAST.z0, DOOR_EAST.z1]]} />
      <WallTrim axis="x" at={xE} from={zN} to={zS} inward={1} mat={m.woodFrame} low={m.brick} skip={[[DOOR_EAST.z0, DOOR_EAST.z1]]} />

      {/* ---- 二楼厢房门（立体深木门框 + 凸出木格棂 + 暖光糊纸） ---- */}
      {[
        [-6.2, '天字一号房'],
        [-1.4, '天字二号房'],
        [2.8, '地字一号房'],
        [8.2, '掌柜房'],
      ].map(([x, label]) => (
        <group key={label as string} position={[x as number, GALLERY.y, zN + 0.16]}>
          {/* 立体门框 + 门楣 + 门槛 */}
          <Deco pos={[0, 2.34, 0.08]} size={[1.92, 0.14, 0.2]} mat={m.woodFrame} />
          <Deco pos={[0, 0.05, 0.07]} size={[1.82, 0.1, 0.18]} mat={m.woodFrame} />
          <Deco pos={[-0.88, 1.18, 0.07]} size={[0.14, 2.28, 0.18]} mat={m.woodFrame} />
          <Deco pos={[0.88, 1.18, 0.07]} size={[0.14, 2.28, 0.18]} mat={m.woodFrame} />
          <Deco pos={[0, 1.18, 0.05]} size={[0.07, 2.2, 0.1]} mat={m.woodFrame} />
          {[-0.4, 0.4].map((dx) => (
            <group key={dx}>
              <Sign pos={[dx, 1.48, 0.04]} w={0.72} h={1.32} map={latticeTex()} glow={0.48} />
              <Deco pos={[dx, 1.48, 0.068]} size={[0.72, 0.036, 0.036]} mat={m.woodFrame} />
              <Deco pos={[dx, 1.48, 0.068]} size={[0.036, 1.32, 0.036]} mat={m.woodFrame} />
            </group>
          ))}
          <Deco pos={[0, 0.44, 0.06]} size={[1.6, 0.72, 0.05]} mat={m.woodPanel} />
          <Sign pos={[0, 2.7, 0.1]} w={0.22} h={0.82} map={roomPlateTex(label as string)} />
        </group>
      ))}

      {/* ---- 中堂字画 + 对联 + 价目板（北墙回廊下） ---- */}
      <Sign pos={[1.0, 1.75, zN + 0.2]} w={1.0} h={2.0} map={paintingTex()} />
      <Sign pos={[-0.05, 1.6, zN + 0.2]} w={0.24} h={1.9} map={coupletTex('同舟共济迎来客', { bg: '#efe3c4' })} />
      <Sign pos={[2.05, 1.6, zN + 0.2]} w={0.24} h={1.9} map={coupletTex('福气盈门聚宝财', { bg: '#efe3c4' })} />
      <Sign pos={[-3.6, 1.85, zN + 0.2]} w={1.5} h={0.94} map={priceBoardTex()} />
      {/* 西墙菜牌之外，南墙也挂一排 */}
      {['红烧肉', '腊汁肉', '扯面', '甑糕', '水盆羊肉', '烧鸡'].map((t, i) => (
        <Sign key={t} pos={[-6 + i * 1.6, 3.0 - [...t].length * 0.1, zS - 0.2]} rot={[0, Math.PI, 0]} w={0.32} h={0.3 * [...t].length * 0.9 + 0.18} map={menuTagTex(t)} />
      ))}

      {/* ---- 门帘 ---- */}
      <Curtain pos={[(DOOR_YARD.x0 + DOOR_YARD.x1) / 2, 0, zN + 0.2]} rotY={0} w={DOOR_YARD.x1 - DOOR_YARD.x0} h={DOOR_YARD.h} />
      <Curtain pos={[xW + 0.2, 0, (DOOR_KITCHEN.z0 + DOOR_KITCHEN.z1) / 2]} rotY={Math.PI / 2} w={DOOR_KITCHEN.z1 - DOOR_KITCHEN.z0} h={DOOR_KITCHEN.h} />

      {/* ---- 大红灯笼（室内暖橘光与门外暮色形成冷暖对比） ---- */}
      <Lantern pos={[-4.2, H - 0.3, 1.0]} rope={1.1} light intensity={16} label="福" />
      <Lantern pos={[1.0, H - 0.3, 3.4]} rope={1.1} light intensity={16} label="酒" />
      <Lantern pos={[5.4, H - 0.3, 0.2]} rope={1.1} light intensity={14} label="福" />
      <Lantern pos={[-1.6, H - 0.3, -3.6]} rope={1.6} label="酒" />
      <Lantern pos={[3.3, H - 0.3, 5.6]} rope={1.6} label="福" />
      <Lantern pos={[-8.6, GALLERY.y - 0.3, -6.6]} rope={0.3} scale={0.8} label="福" />
      <Lantern pos={[6.8, GALLERY.y - 0.3, -6.9]} rope={0.3} scale={0.8} label="酒" />
      {/* 柜台油灯 */}
      <group position={[COUNTER.x, COUNTER.h + 0.15, COUNTER.z0 + 0.4]}>
        <mesh material={flat('#6b4a2a')}>
          <cylinderGeometry args={[0.06, 0.08, 0.12, 10]} />
        </mesh>
        <mesh position={[0, 0.12, 0]} material={flat('#ffcf80', { emissive: '#ffb050', ei: 3 })}>
          <sphereGeometry args={[0.035, 8, 6]} />
        </mesh>
        <pointLight position={[0, 0.3, 0]} color="#ffcf80" intensity={4.5} distance={6.5} decay={1.8} />
      </group>

      <Facade m={m} />

      {/* ---- 南墙（可淡出） ---- */}
      <Cutaway box={[xW, xE, zN, zS, ROOF.eave]} mode="south">
        <Deco pos={[0, H / 2, zS]} size={[xE - xW, H, T]} mat={m.plaster} />
        <WallTrim axis="z" at={zS} from={xW} to={xE} inward={-1} mat={m.woodFrame} low={m.plasterLow} />
        <WallTrim axis="z" at={zS} from={xW} to={xE} inward={1} mat={m.woodFrame} low={m.brick} />
        {[-6.5, -1, 4.5].map((x) => (
          <LatticeWindow key={x} pos={[x, 2.1, zS]} rotY={0} w={2.4} h={1.4} mat={m.woodFrame} />
        ))}
      </Cutaway>

      {/* ---- 屋顶（Roof Cutaway） ---- */}
      <Cutaway box={[xW - 1.2, xE + 1.2, zN - ROOF.overhang, zS + ROOF.overhang, ROOF.eave]} mode="roof">
        <Roof m={m} />
      </Cutaway>
      <Cutaway box={[KITCHEN.x0, KITCHEN.x1, KITCHEN.z0, KITCHEN.z1, 3.4]} mode="roof">
        <mesh geometry={wbox(6.8, 0.22, 7.8)} material={roofMaterial()} position={[(KITCHEN.x0 + KITCHEN.x1) / 2 - 0.3, 4.0, (KITCHEN.z0 + KITCHEN.z1) / 2]} rotation={[0, 0, 0.17]} castShadow receiveShadow />
      </Cutaway>
    </group>
  );
}

// ---------------- 厨房（李大嘴的地盘） ----------------
function Kitchen({ m }: { m: ReturnType<typeof useInnMats> }) {
  const { x0, x1, z0, z1 } = KITCHEN;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const fire = useRef<THREE.PointLight>(null);
  useFrame(({ clock }) => {
    if (fire.current) fire.current.intensity = 5 + Math.sin(clock.elapsedTime * 13) * 0.8 + Math.sin(clock.elapsedTime * 7.3) * 0.6;
  });
  return (
    <group>
      <Block pos={[cx, -0.1, cz]} size={[x1 - x0, 0.2, z1 - z0]} mat={m.floor} cast={false} />
      <Block pos={[x0, 2.0, cz]} size={[0.3, 4.0, z1 - z0]} mat={m.plaster} cam />
      <Block pos={[cx, 2.0, z0]} size={[x1 - x0, 4.0, 0.3]} mat={m.plaster} cam />
      <Block pos={[cx, 2.0, z1]} size={[x1 - x0, 4.0, 0.3]} mat={m.plaster} cam />
      {/* 灶台 */}
      <Block pos={[x0 + 1.0, 0.45, cz - 0.5]} size={[1.4, 0.9, 3.2]} mat={m.brick} />
      {[-1.3, 0.2].map((dz) => (
        <group key={dz} position={[x0 + 1.0, 0.95, cz + dz]}>
          <mesh material={flat('#1a1a1a', { metal: 0.6, rough: 0.4 })} castShadow>
            <sphereGeometry args={[0.42, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
          </mesh>
          <mesh position={[0, -0.32, 0.72]} material={flat('#ff7a2a', { emissive: '#ff5a10', ei: 3 })}>
            <boxGeometry args={[0.4, 0.25, 0.05]} />
          </mesh>
        </group>
      ))}
      <pointLight ref={fire} position={[x0 + 1.4, 0.8, cz]} color="#ff7a30" intensity={5} distance={7} decay={1.7} />
      {/* 挂辣椒串 / 蒜辫（关中厨房） */}
      {[-2, -0.8, 0.4].map((dz, i) => (
        <group key={dz} position={[x0 + 0.25, 2.6, cz + dz]}>
          {Array.from({ length: 8 }).map((_, k) => (
            <mesh key={k} position={[0, -k * 0.11, 0]} material={flat(i === 1 ? '#efe6d0' : '#b0201a', { rough: 0.5 })}>
              <sphereGeometry args={[0.06, 8, 6]} />
            </mesh>
          ))}
        </group>
      ))}
      <Block pos={[cx + 1.2, 0.45, z1 - 0.6]} size={[2.0, 0.9, 0.7]} mat={m.woodTable} />
      <group position={[cx + 1.6, 0.9, z1 - 0.6]}>
        <JarVisual scale={0.5} />
      </group>
    </group>
  );
}
