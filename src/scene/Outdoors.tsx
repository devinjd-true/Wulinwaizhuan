/** Outdoors.tsx —— 门外七侠镇青石板街、后院（水井/石磨/柴房/上房木梯）、对街怡红楼与白马书院、空气墙 */
import { useMemo } from 'react';
import { RigidBody, CuboidCollider, CylinderCollider } from '@react-three/rapier';
import * as THREE from 'three';
import { useInnMats } from './Inn';
import { Block, Deco, Sign, Lantern, JarVisual } from './parts';
import { flat, pbr, roofMaterial, wbox } from '../game/materials';
import { plaqueTex, coupletTex, latticeTex, wineFlagTex } from '../game/canvasArt';
import { HALL, STREET, YARD, YARD_GATE, LADDER, SHED, WOODPILE } from '../game/layout';

type V3 = [number, number, number];
type Mats = ReturnType<typeof useInnMats>;

// ---------------- 小型双坡瓦顶（对街店铺 / 偏房） ----------------
function GableRoof({ pos, w, d, rise, axis = 'x', overhang = 0.6 }: { pos: V3; w: number; d: number; rise: number; axis?: 'x' | 'z'; overhang?: number }) {
  // axis: 屋脊方向
  const span = (axis === 'x' ? d : w) / 2 + overhang;
  const len = (axis === 'x' ? w : d) + overhang * 2;
  const ang = Math.atan2(rise, span);
  const slope = Math.hypot(span, rise);
  const mat = roofMaterial();
  const ridgeMat = flat('#3e4446', { rough: 0.8 });
  return (
    <group position={pos} rotation={[0, axis === 'x' ? 0 : Math.PI / 2, 0]}>
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={wbox(len, 0.16, slope)} material={mat} position={[0, rise / 2, (s * span) / 2]} rotation={[s * ang, 0, 0]} castShadow receiveShadow />
      ))}
      <mesh geometry={wbox(len + 0.2, 0.22, 0.3)} material={ridgeMat} position={[0, rise + 0.06, 0]} castShadow />
      {[-1, 1].map((s) => (
        <mesh key={`c${s}`} position={[(s * len) / 2, rise + 0.18, 0]} rotation={[0, 0, s * 0.5]} material={ridgeMat} castShadow>
          <boxGeometry args={[0.5, 0.14, 0.26]} />
        </mesh>
      ))}
    </group>
  );
}

// ---------------- 对街两层店铺 ----------------
function Shopfront({ m, z0, z1, name, couplet, lanterns = 2, flag }: { m: Mats; z0: number; z1: number; name: string; couplet?: [string, string]; lanterns?: number; flag?: boolean }) {
  const x = 28.6;
  const w = z1 - z0;
  const cz = (z0 + z1) / 2;
  const H = 6.0;
  const tex = useMemo(() => plaqueTex(name, { w: 1024, h: 300 }), [name]);
  return (
    <group>
      <Block pos={[x + 2, H / 2, cz]} size={[4, H, w]} mat={m.plaster} cam />
      {/* 木框架 */}
      {Array.from({ length: Math.floor(w / 2.6) + 1 }).map((_, i) => (
        <Deco key={i} pos={[x - 0.02, H / 2, z0 + 0.1 + (i * (w - 0.2)) / Math.floor(w / 2.6)]} size={[0.14, H, 0.22]} mat={m.woodFrame} />
      ))}
      <Deco pos={[x - 0.03, 3.1, cz]} size={[0.16, 0.24, w]} mat={m.woodFrame} />
      <Deco pos={[x - 0.03, 0.5, cz]} size={[0.1, 1.0, w]} mat={m.brick} />
      {/* 一层门板 + 二层槛窗 */}
      {Array.from({ length: Math.max(2, Math.floor(w / 1.6)) }).map((_, i, arr) => {
        const zz = z0 + 0.6 + (i * (w - 1.2)) / (arr.length - 1);
        return (
          <group key={`w${i}`}>
            <Sign pos={[x - 0.04, 4.5, zz]} rot={[0, -Math.PI / 2, 0]} w={1.2} h={1.1} map={latticeTex()} glow={0.35} />
            {i % 2 === 0 && <Sign pos={[x - 0.04, 1.75, zz]} rot={[0, -Math.PI / 2, 0]} w={1.2} h={1.7} map={latticeTex()} glow={0.2} />}
          </group>
        );
      })}
      {/* 披檐 */}
      <mesh geometry={wbox(1.6, 0.14, w + 0.4)} material={roofMaterial()} position={[x - 0.7, 3.4, cz]} rotation={[0, 0, 0.34]} castShadow receiveShadow />
      <GableRoof pos={[x + 2, H, cz]} w={4} d={w} rise={1.8} axis="z" />
      {/* 牌匾 */}
      <group position={[x - 0.12, 5.25, cz]} rotation={[0, -Math.PI / 2, 0]}>
        <Deco pos={[0, 0, -0.05]} size={[3.4, 1.0, 0.1]} mat={m.woodFrame} />
        <Sign pos={[0, 0, 0.01]} w={3.25} h={0.92} map={tex} />
      </group>
      {couplet && (
        <>
          <Sign pos={[x - 0.1, 1.8, cz - 1.3]} rot={[0, -Math.PI / 2, 0]} w={0.36} h={2.3} map={coupletTex(couplet[0])} />
          <Sign pos={[x - 0.1, 1.8, cz + 1.3]} rot={[0, -Math.PI / 2, 0]} w={0.36} h={2.3} map={coupletTex(couplet[1])} />
        </>
      )}
      {Array.from({ length: lanterns }).map((_, i) => (
        <Lantern key={i} pos={[x - 1.3, 3.25, z0 + ((i + 1) * w) / (lanterns + 1)]} rope={0.2} light={i === 0} intensity={4} />
      ))}
      {flag && (
        <mesh position={[x - 1.6, 4.2, z1 - 0.8]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[0.8, 1.6]} />
          <meshStandardMaterial map={wineFlagTex()} side={THREE.DoubleSide} roughness={0.95} />
        </mesh>
      )}
      <Deco pos={[x - 0.9, 0.06, cz]} size={[1.8, 0.12, w]} mat={m.stoneBase} />
    </group>
  );
}

// ---------------- 七侠镇牌坊 ----------------
function Archway({ m, z }: { m: Mats; z: number }) {
  const cx = (STREET.x0 + STREET.x1) / 2 + 0.5;
  const tex = useMemo(() => plaqueTex('七侠镇', { w: 900, h: 320, bg: '#1d3a5a', fg: '#e8c35a' }), []);
  return (
    <group position={[cx, 0, z]}>
      {[-6, -2.2, 2.2, 6].map((x) => (
        <group key={x}>
          <Block pos={[x, 2.6, 0]} size={[0.5, 5.2, 0.5]} mat={m.woodRed} cam={false} />
          <Block pos={[x, 0.35, 0]} size={[0.9, 0.7, 0.9]} mat={m.stoneBase} />
        </group>
      ))}
      <Deco pos={[0, 5.0, 0]} size={[13.4, 0.35, 0.5]} mat={m.woodFrame} />
      <Deco pos={[0, 4.1, 0]} size={[4.4, 0.25, 0.4]} mat={m.woodFrame} />
      <group position={[0, 4.55, 0.27]}>
        <Sign pos={[0, 0, 0]} w={2.6} h={0.8} map={tex} />
      </group>
      <group position={[0, 4.55, -0.27]} rotation={[0, Math.PI, 0]}>
        <Sign pos={[0, 0, 0]} w={2.6} h={0.8} map={tex} />
      </group>
      <GableRoof pos={[0, 5.2, 0]} w={14.2} d={1.4} rise={0.7} axis="x" overhang={0.4} />
    </group>
  );
}

// ---------------- 树 ----------------
function Tree({ pos, s = 1, color = '#5f7a3a' }: { pos: V3; s?: number; color?: string }) {
  const leaf = useMemo(() => flat(color, { rough: 0.9 }), [color]);
  const bark = useMemo(() => flat('#4a3a2c', { rough: 1 }), []);
  return (
    <group position={pos} scale={s}>
      <mesh position={[0, 1.6, 0]} material={bark} castShadow>
        <cylinderGeometry args={[0.16, 0.26, 3.2, 8]} />
      </mesh>
      {[
        [0, 3.6, 0, 1.5],
        [0.9, 3.2, 0.4, 1.0],
        [-0.8, 3.3, -0.3, 1.1],
        [0.2, 4.3, -0.5, 1.0],
      ].map(([x, y, z, r], i) => (
        <mesh key={i} position={[x, y, z]} material={leaf} castShadow>
          <icosahedronGeometry args={[r, 1]} />
        </mesh>
      ))}
    </group>
  );
}

function Bamboo({ pos, n = 7 }: { pos: V3; n?: number }) {
  const stalk = useMemo(() => flat('#7d9a4a', { rough: 0.6 }), []);
  const leaf = useMemo(() => flat('#4f7034', { rough: 0.9 }), []);
  const items = useMemo(() => Array.from({ length: n }).map(() => [(Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.6, 4 + Math.random() * 2.5] as V3), [n]);
  return (
    <group position={pos}>
      {items.map(([x, z, h], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, h / 2, 0]} material={stalk} castShadow>
            <cylinderGeometry args={[0.045, 0.06, h, 6]} />
          </mesh>
          <mesh position={[0, h - 0.4, 0]} material={leaf} castShadow scale={[1, 1.6, 1]}>
            <icosahedronGeometry args={[0.55, 0]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// ---------------- 后院 ----------------
function YardWall({ m, a, b, h = 2.8 }: { m: Mats; a: [number, number]; b: [number, number]; h?: number }) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const cx = (a[0] + b[0]) / 2;
  const cz = (a[1] + b[1]) / 2;
  const alongX = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]);
  const size: V3 = alongX ? [len, h, 0.36] : [0.36, h, len];
  const cap: V3 = alongX ? [len + 0.2, 0.16, 0.7] : [0.7, 0.16, len + 0.2];
  return (
    <>
      <Block pos={[cx, h / 2, cz]} size={size} mat={m.brick} cam />
      <mesh geometry={wbox(cap[0], cap[1], cap[2])} material={roofMaterial()} position={[cx, h + 0.08, cz]} castShadow receiveShadow />
      <Deco pos={[cx, h + 0.22, cz]} size={alongX ? [len + 0.2, 0.14, 0.18] : [0.18, 0.14, len + 0.2]} mat={flat('#3e4446', { rough: 0.8 })} />
    </>
  );
}

function Well({ m }: { m: Mats }) {
  const p: V3 = [4, 0, -15];
  return (
    <group position={p}>
      <mesh position={[0, 0.42, 0]} material={m.stoneBase} castShadow receiveShadow>
        <cylinderGeometry args={[0.78, 0.86, 0.84, 20, 1, true]} />
      </mesh>
      <mesh position={[0, 0.85, 0]} material={m.stoneBase} castShadow rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.55, 0.86, 20]} />
      </mesh>
      <mesh position={[0, 0.5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.6, 20]} />
        <meshStandardMaterial color="#1b2a2e" roughness={0.1} metalness={0.3} />
      </mesh>
      {/* 辘轳架 */}
      {[-0.95, 0.95].map((x) => (
        <Deco key={x} pos={[x, 1.25, 0]} size={[0.12, 2.5, 0.12]} mat={m.woodFrame} />
      ))}
      <mesh position={[0, 1.95, 0]} rotation={[0, 0, Math.PI / 2]} material={m.woodDark} castShadow>
        <cylinderGeometry args={[0.1, 0.1, 1.9, 10]} />
      </mesh>
      <GableRoof pos={[0, 2.5, 0]} w={2.4} d={1.4} rise={0.5} axis="x" overhang={0.15} />
      <mesh position={[0.3, 1.2, 0]} material={flat('#6a4a2c')} castShadow>
        <cylinderGeometry args={[0.16, 0.13, 0.26, 10]} />
      </mesh>
      <mesh position={[0.3, 1.6, 0]} material={flat('#c9b48a')}>
        <cylinderGeometry args={[0.008, 0.008, 0.7, 4]} />
      </mesh>
    </group>
  );
}

function Mill({ m }: { m: Mats }) {
  return (
    <group position={[-6.5, 0, -12.5]}>
      <mesh position={[0, 0.3, 0]} material={m.stoneBase} castShadow receiveShadow>
        <cylinderGeometry args={[0.95, 1.0, 0.6, 20]} />
      </mesh>
      <mesh position={[0, 0.78, 0]} material={m.brick} castShadow receiveShadow>
        <cylinderGeometry args={[0.72, 0.72, 0.36, 20]} />
      </mesh>
      <mesh position={[0, 0.99, 0]} material={m.woodDark}>
        <cylinderGeometry args={[0.06, 0.06, 0.1, 8]} />
      </mesh>
      <mesh position={[0.9, 0.82, 0]} rotation={[0, 0, Math.PI / 2]} material={m.woodFrame} castShadow>
        <cylinderGeometry args={[0.05, 0.05, 1.6, 6]} />
      </mesh>
    </group>
  );
}

function Woodpile({ m }: { m: Mats }) {
  const logs = useMemo(() => {
    const out: V3[] = [];
    const { x0, x1, z0, z1, h } = WOODPILE;
    const rows = 4;
    for (let r = 0; r < rows; r++) {
      const n = 9 - r;
      for (let i = 0; i < n; i++) out.push([x0 + 0.3 + ((x1 - x0 - 0.6) * (i + r * 0.5)) / 8.5, 0.16 + r * (h / rows), (z0 + z1) / 2]);
    }
    return out;
  }, []);
  const mat = useMemo(() => pbr('wood', { tint: '#b38a62' }), []);
  void m;
  return (
    <group>
      {logs.map((p, i) => (
        <mesh key={i} position={p} rotation={[Math.PI / 2, 0, 0]} material={mat} castShadow receiveShadow>
          <cylinderGeometry args={[0.16, 0.16, WOODPILE.z1 - WOODPILE.z0, 8]} />
        </mesh>
      ))}
    </group>
  );
}

function Shed({ m }: { m: Mats }) {
  const { x0, x1, z0, z1, hHigh, hLow } = SHED;
  const cx = (x0 + x1) / 2;
  const depth = z1 - z0;
  const rise = hHigh - hLow;
  const ang = Math.atan2(rise, depth);
  const slope = Math.hypot(depth, rise);
  return (
    <group>
      {[x0 + 0.15, x1 - 0.15].map((x) => (
        <Block key={x} pos={[x, hLow / 2, z0 + 0.15]} size={[0.2, hLow, 0.2]} mat={m.woodFrame} />
      ))}
      <Deco pos={[cx, hLow - 0.1, z0 + 0.15]} size={[x1 - x0, 0.18, 0.2]} mat={m.woodFrame} />
      <mesh geometry={wbox(x1 - x0 + 0.5, 0.16, slope + 0.5)} material={roofMaterial()} position={[cx, (hHigh + hLow) / 2 + 0.08, (z0 + z1) / 2 - 0.1]} rotation={[ang, 0, 0]} castShadow receiveShadow />
      <CuboidCollider args={[(x1 - x0 + 0.5) / 2, 0.1, (slope + 0.5) / 2]} position={[cx, (hHigh + hLow) / 2 + 0.05, (z0 + z1) / 2 - 0.1]} rotation={[ang, 0, 0]} />
      {/* 棚下堆柴 */}
      {Array.from({ length: 10 }).map((_, i) => (
        <mesh key={i} position={[x0 + 0.5 + (i % 5) * 0.9, 0.18 + Math.floor(i / 5) * 0.3, z1 - 1.0]} rotation={[0, 0, Math.PI / 2]} material={m.woodPanel} castShadow>
          <cylinderGeometry args={[0.14, 0.14, 0.9, 7]} />
        </mesh>
      ))}
      <CuboidCollider args={[(x1 - x0) / 2 - 0.3, 0.32, 0.5]} position={[cx, 0.32, z1 - 1.0]} />
    </group>
  );
}

function Ladder({ m }: { m: Mats }) {
  const bottom = new THREE.Vector3(LADDER.x, 0, -10.25);
  const top = new THREE.Vector3(LADDER.x, LADDER.top, -9.2);
  const len = bottom.distanceTo(top);
  const ang = Math.atan2(top.z - bottom.z, top.y - bottom.y);
  const mid = bottom.clone().add(top).multiplyScalar(0.5);
  const rungs = Math.floor(len / 0.36);
  return (
    <group position={mid.toArray()} rotation={[ang, 0, 0]}>
      {[-0.42, 0.42].map((x) => (
        <Deco key={x} pos={[x, 0, 0]} size={[0.09, len, 0.11]} mat={m.woodDark} />
      ))}
      {Array.from({ length: rungs }).map((_, i) => (
        <mesh key={i} position={[0, -len / 2 + 0.3 + i * 0.36, 0]} rotation={[0, 0, Math.PI / 2]} material={m.woodPanel} castShadow>
          <cylinderGeometry args={[0.03, 0.03, 0.86, 6]} />
        </mesh>
      ))}
    </group>
  );
}

/** 秀才 / 大嘴的偏房 */
function SideRoom({ m }: { m: Mats }) {
  const x0 = -11,
    x1 = -6,
    z0 = -22,
    z1 = -16.5;
  const cx = (x0 + x1) / 2,
    cz = (z0 + z1) / 2;
  return (
    <group>
      <Block pos={[cx, 1.6, cz]} size={[x1 - x0, 3.2, z1 - z0]} mat={m.plaster} cam />
      <Deco pos={[cx, 0.4, z1 + 0.01]} size={[x1 - x0, 0.8, 0.05]} mat={m.brick} />
      {[-1.4, 1.2].map((dx, i) => (
        <group key={dx} position={[cx + dx, 0, z1 + 0.04]}>
          <Deco pos={[0, 1.15, 0]} size={[1.2, 2.3, 0.06]} mat={m.woodFrame} />
          <Sign pos={[0, 1.4, 0.04]} w={1.0} h={1.4} map={latticeTex()} glow={0.4} />
          <Sign pos={[0, 2.55, 0.05]} w={0.9} h={0.3} map={plaqueTex(i ? '大嘴' : '秀才', { w: 360, h: 120 })} />
        </group>
      ))}
      <GableRoof pos={[cx, 3.2, cz]} w={x1 - x0} d={z1 - z0} rise={1.2} axis="x" />
    </group>
  );
}

/** 晾衣绳 */
function Laundry() {
  const cloth = [
    ['#f1ede2', 0.7],
    ['#8f2a1e', 0.9],
    ['#6f8794', 0.8],
    ['#f1ede2', 0.6],
  ] as const;
  return (
    <group position={[-2, 0, -18.5]}>
      {[-3, 3].map((x) => (
        <Deco key={x} pos={[x, 1.1, 0]} size={[0.08, 2.2, 0.08]} mat={flat('#5a4636')} />
      ))}
      <mesh position={[0, 2.1, 0]} rotation={[0, 0, Math.PI / 2]} material={flat('#c9b48a')}>
        <cylinderGeometry args={[0.01, 0.01, 6, 4]} />
      </mesh>
      {cloth.map(([c, h], i) => (
        <mesh key={i} position={[-2 + i * 1.35, 2.1 - h / 2, 0]} castShadow>
          <planeGeometry args={[1.0, h]} />
          <meshStandardMaterial color={c} side={THREE.DoubleSide} roughness={0.95} />
        </mesh>
      ))}
    </group>
  );
}

function Cart({ m, pos, rot }: { m: Mats; pos: V3; rot: number }) {
  return (
    <group position={pos} rotation={[0, rot, 0]}>
      <Deco pos={[0, 0.75, 0]} size={[1.4, 0.1, 2.2]} mat={m.woodPanel} />
      {[-1, 1].map((s) => (
        <Deco key={s} pos={[s * 0.68, 0.98, 0]} size={[0.06, 0.4, 2.2]} mat={m.woodFrame} />
      ))}
      {[-1, 1].map((s) => (
        <mesh key={`w${s}`} position={[s * 0.78, 0.55, 0.2]} rotation={[0, 0, Math.PI / 2]} material={m.woodDark} castShadow>
          <cylinderGeometry args={[0.55, 0.55, 0.08, 16]} />
        </mesh>
      ))}
      {[-0.5, 0.5].map((x) => (
        <Deco key={`h${x}`} pos={[x, 0.7, -1.8]} size={[0.06, 0.06, 1.6]} mat={m.woodFrame} />
      ))}
      {/* 车上的白菜与麻袋 */}
      {[
        [-0.3, 0.95, 0.4],
        [0.3, 0.95, -0.3],
        [0.0, 0.95, 0.7],
      ].map((p, i) => (
        <mesh key={`v${i}`} position={p as V3} material={flat(i === 1 ? '#c9b48a' : '#a9c47a', { rough: 0.9 })} castShadow>
          <sphereGeometry args={[0.24, 10, 8]} />
        </mesh>
      ))}
    </group>
  );
}

function Bollard({ m, pos }: { m: Mats; pos: V3 }) {
  return (
    <group position={pos}>
      <mesh position={[0, 0.45, 0]} material={m.stoneBase} castShadow receiveShadow>
        <cylinderGeometry args={[0.18, 0.24, 0.9, 10]} />
      </mesh>
      <mesh position={[0, 0.98, 0]} material={m.stoneBase} castShadow>
        <sphereGeometry args={[0.17, 10, 8]} />
      </mesh>
    </group>
  );
}

/** 远景七侠镇街巷建筑群 + 关中暮色远山剪影（从大堂正门望出不再空洞） */
function DistantSkyline({ m }: { m: Mats }) {
  const mtFar = useMemo(() => flat('#8d7268', { rough: 1 }), []);
  const mtMid = useMemo(() => flat('#735a52', { rough: 1 }), []);
  const townWall = useMemo(() => flat('#d2c2aa', { rough: 0.95 }), []);
  const townWood = useMemo(() => flat('#4a372a', { rough: 0.9 }), []);
  const ridgeMat = useMemo(() => flat('#4d555c', { rough: 0.9 }), []);
  return (
    <group>
      {/* 正对同福客栈大门的小巷石牌坊与灯笼 */}
      <group position={[29.2, 0, -0.5]}>
        {[-2.2, 2.2].map((z) => (
          <group key={z}>
            <Deco pos={[0, 2.1, z]} size={[0.36, 4.2, 0.36]} mat={m.woodRed} />
            <Deco pos={[0, 0.2, z]} size={[0.56, 0.4, 0.56]} mat={m.stoneBase} />
          </group>
        ))}
        <Deco pos={[0, 4.15, 0]} size={[0.34, 0.32, 5.2]} mat={townWood} />
        <Deco pos={[0, 4.7, 0]} size={[0.26, 0.22, 4.8]} mat={townWood} />
        <GableRoof pos={[0, 4.85, 0]} w={1.35} d={5.6} rise={0.7} axis="z" overhang={0.25} />
        <Sign pos={[-0.2, 4.42, 0]} rot={[0, -Math.PI / 2, 0]} w={2.0} h={0.62} map={plaqueTex('七侠东市', { w: 420, h: 140 })} />
        <Lantern pos={[-0.35, 3.9, -1.55]} rope={0.25} scale={0.9} label="酒" />
        <Lantern pos={[-0.35, 3.9, 1.55]} rope={0.25} scale={0.9} label="福" />
      </group>

      {/* 对街纵深二层民居与错落青瓦屋脊（x = 36 ~ 46） */}
      {[
        { x: 37.5, z: -0.5, w: 6.5, d: 11, h: 6.6, rise: 1.8 },
        { x: 40.5, z: -13.5, w: 7, d: 12, h: 7.4, rise: 2.0 },
        { x: 41.0, z: 12.5, w: 7, d: 13, h: 7.8, rise: 2.2 },
        { x: 45.5, z: -4.5, w: 8, d: 16, h: 8.8, rise: 2.4 },
      ].map((b, i) => (
        <group key={i} position={[b.x, 0, b.z]}>
          <Deco pos={[0, b.h / 2, 0]} size={[b.w, b.h, b.d]} mat={townWall} />
          <Deco pos={[-b.w / 2 - 0.04, b.h * 0.72, 0]} size={[0.1, 0.22, b.d]} mat={townWood} />
          <GableRoof pos={[0, b.h, 0]} w={b.w} d={b.d} rise={b.rise} axis="z" overhang={0.5} />
          <Deco pos={[0, b.h + b.rise + 0.14, 0]} size={[0.35, 0.28, b.d + 0.8]} mat={ridgeMat} />
        </group>
      ))}

      {/* 关中黄昏远山剪影（舒缓连绵的远山丘陵，融入金色晚霞雾效） */}
      {[
        { pos: [82, -2, -20] as V3, sx: 26, sy: 16, sz: 44, mat: mtMid },
        { pos: [88, -2, 10] as V3, sx: 30, sy: 20, sz: 52, mat: mtFar },
        { pos: [80, -2, 38] as V3, sx: 24, sy: 14, sz: 40, mat: mtMid },
        { pos: [38, -2, -78] as V3, sx: 48, sy: 16, sz: 24, mat: mtFar },
        { pos: [-18, -2, -82] as V3, sx: 42, sy: 14, sz: 22, mat: mtMid },
        { pos: [42, -2, 78] as V3, sx: 46, sy: 15, sz: 24, mat: mtFar },
      ].map((mt, i) => (
        <mesh key={i} position={mt.pos} material={mt.mat} scale={[mt.sx, mt.sy, mt.sz]}>
          <sphereGeometry args={[1, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      ))}
    </group>
  );
}

// ---------------- 主组件 ----------------
export function Outdoors() {
  const m = useInnMats();
  const earth = useMemo(() => pbr('stone', { tint: '#a39580' }), []);
  const street = useMemo(() => pbr('stone', { tint: '#b4b2aa' }), []);
  const yardFloor = useMemo(() => pbr('stone', { tint: '#9c9e9a' }), []);
  return (
    <group>
      <RigidBody type="fixed" colliders={false}>
        {/* 地面 */}
        <Block pos={[5, -0.13, 0]} size={[70, 0.2, 70]} mat={earth} cast={false} />
        <Deco pos={[(STREET.x0 + STREET.x1) / 2 + 0.5, -0.025, 0]} size={[STREET.x1 - STREET.x0 + 1, 0.02, 46]} mat={street} cast={false} />
        <Deco pos={[(YARD.x0 + YARD.x1) / 2, -0.025, (YARD.z0 + YARD.z1) / 2]} size={[YARD.x1 - YARD.x0, 0.02, YARD.z1 - YARD.z0]} mat={yardFloor} cast={false} />
        {/* 门前台阶 */}
        <Block pos={[HALL.x1 + 0.9, 0.06, 0]} size={[1.6, 0.12, 6.4]} mat={m.stoneBase} cast={false} />

        {/* 后院围墙（东墙开院门） */}
        <YardWall m={m} a={[YARD.x0, YARD.z0]} b={[YARD.x1, YARD.z0]} />
        <YardWall m={m} a={[YARD.x0, YARD.z0]} b={[YARD.x0, YARD.z1]} />
        <YardWall m={m} a={[YARD.x1, YARD.z0]} b={[YARD.x1, YARD_GATE.z0]} />
        <YardWall m={m} a={[YARD.x1, YARD_GATE.z1]} b={[YARD.x1, YARD.z1]} />
        {/* 院门门楼 */}
        {[YARD_GATE.z0, YARD_GATE.z1].map((z) => (
          <Block key={z} pos={[YARD.x1, 1.7, z]} size={[0.5, 3.4, 0.5]} mat={m.woodFrame} />
        ))}
        <GableRoof pos={[YARD.x1, 3.4, (YARD_GATE.z0 + YARD_GATE.z1) / 2]} w={1.4} d={YARD_GATE.z1 - YARD_GATE.z0 + 0.6} rise={0.6} axis="z" overhang={0.3} />

        {/* 南侧院墙：大街与竹园分隔 */}
        <YardWall m={m} a={[HALL.x1, HALL.z1]} b={[HALL.x1, 22]} />

        {/* 水井 / 石磨 / 柴堆 碰撞 */}
        <CylinderCollider args={[0.45, 0.88]} position={[4, 0.45, -15]} />
        <CylinderCollider args={[0.5, 1.0]} position={[-6.5, 0.5, -12.5]} />
        <CuboidCollider args={[(WOODPILE.x1 - WOODPILE.x0) / 2, WOODPILE.h / 2, (WOODPILE.z1 - WOODPILE.z0) / 2]} position={[(WOODPILE.x0 + WOODPILE.x1) / 2, WOODPILE.h / 2, (WOODPILE.z0 + WOODPILE.z1) / 2]} />
        <Shed m={m} />
        <SideRoom m={m} />

        {/* 对街：怡红楼 / 白马书院 / 杂货铺 */}
        <Shopfront m={m} z0={2} z1={14} name="怡红楼" couplet={['春风得意花满楼', '佳人有约月当头']} lanterns={4} flag />
        <Shopfront m={m} z0={-14} z1={-3} name="白马书院" couplet={['书山有路勤为径', '学海无涯苦作舟']} lanterns={2} />
        <Shopfront m={m} z0={-22} z1={-15} name="钱掌柜杂货" lanterns={1} />
        <Shopfront m={m} z0={15} z1={22} name="济世堂" lanterns={1} />

        {/* 街景：拴马石、推车 */}
        {[-9.5, -5, 5, 9.5].map((z) => (
          <group key={z}>
            <Bollard m={m} pos={[12.4, 0, z]} />
            <CylinderCollider args={[0.5, 0.24]} position={[12.4, 0.5, z]} />
          </group>
        ))}
        <Cart m={m} pos={[18.5, 0, -8.5]} rot={0.35} />
        <CuboidCollider args={[0.75, 0.6, 1.3]} position={[18.5, 0.6, -8.5]} rotation={[0, 0.35, 0]} />
        <Cart m={m} pos={[23.5, 0, 11]} rot={-1.2} />
        <CuboidCollider args={[0.75, 0.6, 1.3]} position={[23.5, 0.6, 11]} rotation={[0, -1.2, 0]} />

        {/* 空气墙 */}
        <CuboidCollider args={[0.5, 12, 30]} position={[29.0, 12, 0]} />
        <CuboidCollider args={[25, 12, 0.5]} position={[6, 12, -22.6]} />
        <CuboidCollider args={[25, 12, 0.5]} position={[6, 12, 22.4]} />
        <CuboidCollider args={[0.5, 12, 30]} position={[-17.6, 12, 0]} />
        {/* 屋顶上空限高 */}
        <CuboidCollider args={[30, 0.5, 30]} position={[6, 16, 0]} />
      </RigidBody>

      {/* 纯装饰 */}
      <DistantSkyline m={m} />
      <Archway m={m} z={-20.6} />
      <Well m={m} />
      <Mill m={m} />
      <Woodpile m={m} />
      <Ladder m={m} />
      <Laundry />
      <group position={[9.4, 0, -20.8]}>
        <JarVisual scale={0.9} />
      </group>
      <group position={[8.6, 0, -21.0]}>
        <JarVisual scale={0.75} />
      </group>
      <Tree pos={[25.5, 0, 17.5]} s={1.2} />
      <Tree pos={[25.5, 0, -12.5]} s={1.0} color="#6b8340" />
      <Tree pos={[-8.5, 0, -19.5]} s={0.9} color="#6b8340" />
      <Bamboo pos={[-6, 0, 17]} n={9} />
      <Bamboo pos={[2, 0, 19]} n={8} />
      <Bamboo pos={[8, 0, 16]} n={6} />
      <Lantern pos={[YARD.x1 - 0.3, 3.2, (YARD_GATE.z0 + YARD_GATE.z1) / 2 - 1.2]} rope={0.2} scale={0.8} />
      <Lantern pos={[YARD.x1 - 0.3, 3.2, (YARD_GATE.z0 + YARD_GATE.z1) / 2 + 1.2]} rope={0.2} scale={0.8} />
    </group>
  );
}
