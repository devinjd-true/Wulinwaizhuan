/** parts.tsx —— 场景积木：带碰撞的世界 UV 方块、牌匾平面、灯笼、酒坛、栏杆等 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider } from '@react-three/rapier';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { wbox, flat } from '../game/materials';
import { R } from '../game/runtime';
import { jarLabelTex } from '../game/canvasArt';

type V3 = [number, number, number];

export function useCamBlock(ref: React.RefObject<{ handle: number } | null>, on = true) {
  useEffect(() => {
    if (!on) return;
    const h = ref.current?.handle;
    if (h === undefined) return;
    R.camBlockers.add(h);
    return () => {
      R.camBlockers.delete(h);
    };
  }, [ref, on]);
}

/** 方块：网格 + 可选碰撞体（必须放在 fixed RigidBody 内） */
export function Block({
  pos,
  size,
  mat,
  collide = true,
  cam = false,
  cast = true,
  receive = true,
  rot,
  visible = true,
}: {
  pos: V3;
  size: V3;
  mat: THREE.Material;
  collide?: boolean;
  cam?: boolean;
  cast?: boolean;
  receive?: boolean;
  rot?: V3;
  visible?: boolean;
}) {
  const ref = useRef<{ handle: number } | null>(null);
  useCamBlock(ref, cam && collide);
  return (
    <>
      {visible && <mesh geometry={wbox(size[0], size[1], size[2])} material={mat} position={pos} rotation={rot} castShadow={cast} receiveShadow={receive} />}
      {collide && <CuboidCollider ref={ref as never} args={[size[0] / 2, size[1] / 2, size[2] / 2]} position={pos} rotation={rot} />}
    </>
  );
}

/** 纯装饰网格 */
export function Deco({ pos, size, mat, rot, cast = true }: { pos: V3; size: V3; mat: THREE.Material; rot?: V3; cast?: boolean }) {
  return <mesh geometry={wbox(size[0], size[1], size[2])} material={mat} position={pos} rotation={rot} castShadow={cast} receiveShadow />;
}

/** 贴图平面（牌匾 / 对联 / 菜牌） */
export function Sign({ pos, rot = [0, 0, 0], w, h, map, glow = 0, double = false }: { pos: V3; rot?: V3; w: number; h: number; map: THREE.Texture; glow?: number; double?: boolean }) {
  const mat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map,
        roughness: 0.7,
        metalness: 0.05,
        emissive: glow ? new THREE.Color('#ffffff') : new THREE.Color('#000000'),
        emissiveMap: glow ? map : null,
        emissiveIntensity: glow,
        side: double ? THREE.DoubleSide : THREE.FrontSide,
        transparent: false,
      }),
    [map, glow, double],
  );
  return (
    <mesh position={pos} rotation={rot} material={mat} castShadow={false} receiveShadow>
      <planeGeometry args={[w, h]} />
    </mesh>
  );
}

// ---------------- 栏杆（合并几何，单 draw call） ----------------
const railCache = new Map<string, THREE.BufferGeometry>();
export function railingGeo(len: number, h = 1.0, spacing = 0.22) {
  const key = `${len}_${h}_${spacing}`;
  const hit = railCache.get(key);
  if (hit) return hit;
  const parts: THREE.BufferGeometry[] = [];
  const top = new THREE.BoxGeometry(len, 0.09, 0.12);
  top.translate(0, h, 0);
  parts.push(top);
  const mid = new THREE.BoxGeometry(len, 0.05, 0.06);
  mid.translate(0, h * 0.55, 0);
  parts.push(mid);
  const bot = new THREE.BoxGeometry(len, 0.06, 0.08);
  bot.translate(0, 0.08, 0);
  parts.push(bot);
  const n = Math.max(2, Math.round(len / spacing));
  for (let i = 0; i <= n; i++) {
    const x = -len / 2 + (i * len) / n;
    const isPost = i % 5 === 0;
    const b = new THREE.BoxGeometry(isPost ? 0.12 : 0.04, h, isPost ? 0.12 : 0.04);
    b.translate(x, h / 2, 0);
    parts.push(b);
  }
  const g = mergeGeometries(parts)!;
  railCache.set(key, g);
  return g;
}

export function Railing({ pos, len, rotY = 0, h = 1.0, mat, collide = true }: { pos: V3; len: number; rotY?: number; h?: number; mat: THREE.Material; collide?: boolean }) {
  return (
    <group position={pos} rotation={[0, rotY, 0]}>
      <mesh geometry={railingGeo(len, h)} material={mat} castShadow receiveShadow />
      {collide && <CuboidCollider args={[len / 2, h / 2, 0.08]} position={[0, h / 2, 0]} />}
    </group>
  );
}

// ---------------- 红灯笼 ----------------
let lanternGeo: THREE.LatheGeometry | null = null;
function getLanternGeo() {
  if (lanternGeo) return lanternGeo;
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const y = (t - 0.5) * 0.62;
    const r = 0.06 + Math.sin(t * Math.PI) * 0.26;
    pts.push(new THREE.Vector2(r, y));
  }
  lanternGeo = new THREE.LatheGeometry(pts, 20);
  return lanternGeo;
}

const lanternMat = new THREE.MeshStandardMaterial({ color: '#c8231a', emissive: '#ff3a12', emissiveIntensity: 1.6, roughness: 0.6 });
const lanternRib = new THREE.MeshStandardMaterial({ color: '#2b1208', roughness: 0.8 });
const goldMat = new THREE.MeshStandardMaterial({ color: '#d9a640', metalness: 0.6, roughness: 0.35 });
const tasselMat = new THREE.MeshStandardMaterial({ color: '#d42a1c', roughness: 0.9 });

export function Lantern({ pos, scale = 1, rope = 0.6, light = false, intensity = 6, sway = true }: { pos: V3; scale?: number; rope?: number; light?: boolean; intensity?: number; sway?: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const seed = useMemo(() => Math.random() * 10, []);
  useFrame(({ clock }) => {
    if (ref.current && sway) ref.current.rotation.z = Math.sin(clock.elapsedTime * 1.3 + seed) * 0.05;
  });
  return (
    <group position={pos} ref={ref} scale={scale}>
      <mesh position={[0, -rope / 2, 0]} material={lanternRib}>
        <cylinderGeometry args={[0.01, 0.01, rope, 4]} />
      </mesh>
      <group position={[0, -rope - 0.33, 0]}>
        <mesh geometry={getLanternGeo()} material={lanternMat} />
        {[-0.3, 0.3].map((y) => (
          <mesh key={y} position={[0, y, 0]} material={goldMat}>
            <cylinderGeometry args={[0.1, 0.1, 0.06, 14]} />
          </mesh>
        ))}
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} rotation={[0, (i * Math.PI) / 4, 0]} material={lanternRib}>
            <torusGeometry args={[0.255, 0.006, 4, 24]} />
          </mesh>
        ))}
        <mesh position={[0, -0.48, 0]} material={tasselMat}>
          <coneGeometry args={[0.06, 0.28, 8]} />
        </mesh>
        {light && <pointLight color="#ff9a4a" intensity={intensity} distance={11} decay={1.6} />}
      </group>
    </group>
  );
}

// ---------------- 粗陶酒坛（女儿红） ----------------
let jarGeo: THREE.LatheGeometry | null = null;
export function getJarGeo() {
  if (jarGeo) return jarGeo;
  const pts: THREE.Vector2[] = [];
  const prof = [
    [0.0, 0],
    [0.17, 0.0],
    [0.22, 0.08],
    [0.28, 0.25],
    [0.29, 0.36],
    [0.25, 0.48],
    [0.15, 0.56],
    [0.12, 0.6],
    [0.13, 0.64],
    [0.0, 0.64],
  ];
  for (const [r, y] of prof) pts.push(new THREE.Vector2(r, y));
  jarGeo = new THREE.LatheGeometry(pts, 18);
  return jarGeo;
}
export const jarMat = new THREE.MeshStandardMaterial({ color: '#5a3a26', roughness: 0.55, metalness: 0.05 });
const clothMat = new THREE.MeshStandardMaterial({ color: '#b3261e', roughness: 0.9 });
let labelMat: THREE.MeshStandardMaterial | null = null;

export function JarVisual({ scale = 1, color }: { scale?: number; color?: string }) {
  if (!labelMat) labelMat = new THREE.MeshStandardMaterial({ map: jarLabelTex(), transparent: true, alphaTest: 0.1, roughness: 0.8 });
  const mat = color ? flat(color, { rough: 0.5 }) : jarMat;
  return (
    <group scale={scale}>
      <mesh geometry={getJarGeo()} material={mat} castShadow receiveShadow />
      {/* 红布封口 */}
      <mesh position={[0, 0.66, 0]} material={clothMat} castShadow>
        <sphereGeometry args={[0.17, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      <mesh position={[0, 0.6, 0]} material={clothMat}>
        <cylinderGeometry args={[0.19, 0.16, 0.08, 14]} />
      </mesh>
      <mesh position={[0, 0.33, 0.288]} material={labelMat}>
        <planeGeometry args={[0.3, 0.3]} />
      </mesh>
    </group>
  );
}

/** 青花瓷瓶 */
let vaseGeo: THREE.LatheGeometry | null = null;
export function VaseVisual({ scale = 1 }: { scale?: number }) {
  if (!vaseGeo) {
    const prof = [
      [0, 0],
      [0.1, 0],
      [0.14, 0.1],
      [0.17, 0.22],
      [0.12, 0.34],
      [0.06, 0.42],
      [0.07, 0.5],
      [0, 0.5],
    ];
    vaseGeo = new THREE.LatheGeometry(
      prof.map(([r, y]) => new THREE.Vector2(r, y)),
      16,
    );
  }
  return (
    <group scale={scale}>
      <mesh geometry={vaseGeo} material={flat('#e9ecef', { rough: 0.25 })} castShadow />
      <mesh position={[0, 0.22, 0]} material={flat('#2b4f8f', { rough: 0.3 })}>
        <cylinderGeometry args={[0.172, 0.165, 0.07, 16]} />
      </mesh>
    </group>
  );
}
