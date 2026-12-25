/** Props.tsx —— 可破坏的物理家具：明式八仙桌、长条凳、女儿红酒坛、木箱（Rapier 动态刚体） */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { RigidBody, CuboidCollider, CylinderCollider, type RapierRigidBody } from '@react-three/rapier';
import * as THREE from 'three';
import { R, floatText, isPaused, type PropKind, type PropState } from '../game/runtime';
import { damageEnemy, damageProp } from '../game/combat';
import { pbr, wbox } from '../game/materials';
import { inHallXZ } from '../game/layout';
import { JarVisual } from './parts';
import { blobShadowTex } from '../game/canvasArt';
import { ModelSlot } from '../assets/ModelSlot';

type V3 = [number, number, number];

interface PropDef {
  id: string;
  kind: PropKind;
  pos: V3;
  rotY: number;
}

const HP: Record<PropKind, number> = { table: 70, bench: 35, jar: 12, crate: 40 };
const VALUE: Record<PropKind, number> = { table: 6, bench: 2, jar: 2, crate: 2 };

/** 大堂布局：6 套八仙桌（每桌两条长凳）+ 酒坛 + 木箱 */
function layout(): PropDef[] {
  const out: PropDef[] = [];
  const xs = [-3.8, 0.6, 5.0];
  const zs = [-2.2, 3.4];
  let i = 0;
  for (const x of xs)
    for (const z of zs) {
      const r = (i % 2 ? 0.08 : -0.06) + (x > 4 ? 0.1 : 0);
      out.push({ id: `table${i}`, kind: 'table', pos: [x, 0, z], rotY: r });
      out.push({ id: `bench${i}a`, kind: 'bench', pos: [x, 0, z - 0.9], rotY: r });
      out.push({ id: `bench${i}b`, kind: 'bench', pos: [x, 0, z + 0.9], rotY: r });
      i++;
    }
  // 柜台前 / 门边的女儿红
  const jars: V3[] = [
    [-6.6, 0, 4.6],
    [-6.1, 0, 5.2],
    [-6.7, 0, 5.6],
    [9.8, 0, 5.8],
    [10.2, 0, 6.6],
    [-10.2, 0, -6.6],
    [13.0, 0, -3.6],
    [-9.5, 0, -14.0],
  ];
  jars.forEach((p, k) => out.push({ id: `jar${k}`, kind: 'jar', pos: p, rotY: k }));
  const crates: [V3, number][] = [
    [[13.2, 0, 3.8], 0.2],
    [[13.2, 0.72, 3.8], 0.6],
    [[-13.2, 0, -2.4], 0],
    [[7.5, 0, -13.0], 0.3],
    [[9.8, 0, 7.0], -0.2],
  ];
  crates.forEach(([p, r], k) => out.push({ id: `crate${k}`, kind: 'crate', pos: p, rotY: r }));
  return out;
}

// ---------------- 程序化家具外观 ----------------
function useWood() {
  return useMemo(
    () => ({
      table: pbr('wood', { tint: '#d8c6ad' }),
      tableDark: pbr('wood', { tint: '#a08a70' }),
      crate: pbr('wood', { tint: '#b49372' }),
      crateDark: pbr('wood', { tint: '#6e5a48' }),
    }),
    [],
  );
}

/** 明式八仙桌：倒角桌沿 + 束腰 + 牙板角牙 + 罗锅枨 + 联动茶壶/酒碗/筷筒/碟子 + 桌底接触暗影 */
export function TableVisual() {
  const m = useWood();
  const brass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b48c44', metalness: 0.65, roughness: 0.35 }), []);
  const ceramic = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ece5d6', roughness: 0.32 }), []);
  const potMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#5b3420', roughness: 0.38 }), []);
  const bamboo = useMemo(() => new THREE.MeshStandardMaterial({ color: '#8d6e42', roughness: 0.72 }), []);
  const shadowMat = useMemo(() => new THREE.MeshBasicMaterial({ map: blobShadowTex(), transparent: true, opacity: 0.45, depthWrite: false }), []);
  const legs: V3[] = [
    [-0.42, 0.38, -0.42],
    [0.42, 0.38, -0.42],
    [-0.42, 0.38, 0.42],
    [0.42, 0.38, 0.42],
  ];
  return (
    <group>
      {/* 桌底柔和接触阴影 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.016, 0]} material={shadowMat} renderOrder={1}>
        <planeGeometry args={[1.38, 1.38]} />
      </mesh>
      {/* 桌面 + 倒角木边 */}
      <mesh geometry={wbox(1.02, 0.045, 1.02)} material={m.table} position={[0, 0.805, 0]} castShadow receiveShadow />
      <mesh geometry={wbox(0.97, 0.032, 0.97)} material={m.tableDark} position={[0, 0.77, 0]} castShadow />
      <mesh geometry={wbox(0.9, 0.042, 0.9)} material={m.tableDark} position={[0, 0.735, 0]} castShadow />
      {/* 牙板 + 铜包角 + 双层罗锅枨 */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh geometry={wbox(0.86, 0.095, 0.032)} material={m.table} position={[0, 0.665, s * 0.425]} castShadow />
          <mesh geometry={wbox(0.032, 0.095, 0.86)} material={m.table} position={[s * 0.425, 0.665, 0]} castShadow />
          <mesh geometry={wbox(0.84, 0.035, 0.035)} material={m.tableDark} position={[0, 0.2, s * 0.42]} />
          <mesh geometry={wbox(0.035, 0.035, 0.84)} material={m.tableDark} position={[s * 0.42, 0.2, 0]} />
          {/* 雕花角牙 */}
          {[-1, 1].map((c) => (
            <mesh key={c} geometry={wbox(0.11, 0.11, 0.024)} material={m.tableDark} position={[c * 0.34, 0.59, s * 0.425]} rotation={[0, 0, c * 0.4]} />
          ))}
        </group>
      ))}
      {legs.map((p, i) => (
        <group key={i}>
          <mesh geometry={wbox(0.072, 0.76, 0.072)} material={m.table} position={p} castShadow receiveShadow />
          <mesh position={[p[0], 0.72, p[2]]} material={brass}>
            <boxGeometry args={[0.082, 0.032, 0.082]} />
          </mesh>
        </group>
      ))}
      {/* 联动桌面餐具：紫砂茶壶（带嘴/把/盖）+ 两只酒碗 + 筷筒 + 酱碟 */}
      <group position={[-0.2, 0.885, -0.14]}>
        <mesh material={potMat} castShadow>
          <sphereGeometry args={[0.082, 14, 10]} />
        </mesh>
        <mesh position={[0, 0.072, 0]} material={potMat}>
          <sphereGeometry args={[0.025, 8, 6]} />
        </mesh>
        <mesh position={[0.085, 0.015, 0]} rotation={[0, 0, -0.85]} material={potMat}>
          <cylinderGeometry args={[0.012, 0.02, 0.095, 8]} />
        </mesh>
        <mesh position={[-0.082, 0.01, 0]} rotation={[0, Math.PI / 2, 0]} material={potMat}>
          <torusGeometry args={[0.042, 0.01, 6, 12]} />
        </mesh>
      </group>
      {[
        [0.19, 0.855, 0.12],
        [0.08, 0.855, -0.22],
      ].map(([x, y, z], i) => (
        <mesh key={i} position={[x, y, z]} material={ceramic} castShadow>
          <cylinderGeometry args={[0.068, 0.042, 0.056, 12]} />
        </mesh>
      ))}
      {/* 竹筷筒与筷子 */}
      <group position={[0.27, 0.895, -0.18]}>
        <mesh material={bamboo} castShadow>
          <cylinderGeometry args={[0.038, 0.034, 0.13, 10]} />
        </mesh>
        {[-0.01, 0.01, 0.002].map((o, i) => (
          <mesh key={i} position={[o, 0.06, o * 0.6]} rotation={[0.12 * (i - 1), 0, 0.14 * (i - 1)]} material={m.tableDark}>
            <cylinderGeometry args={[0.004, 0.004, 0.18, 5]} />
          </mesh>
        ))}
      </group>
      {/* 小碟子 */}
      <mesh position={[-0.14, 0.838, 0.22]} material={ceramic} castShadow>
        <cylinderGeometry args={[0.105, 0.075, 0.02, 14]} />
      </mesh>
    </group>
  );
}

/** 明式长条凳：倒角凳面 + 八字撇腿 + 双横撑 + 铜钉 */
export function BenchVisual() {
  const m = useWood();
  const brass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b48c44', metalness: 0.6, roughness: 0.35 }), []);
  return (
    <group>
      <mesh geometry={wbox(1.22, 0.042, 0.25)} material={m.table} position={[0, 0.465, 0]} castShadow receiveShadow />
      <mesh geometry={wbox(1.16, 0.028, 0.21)} material={m.tableDark} position={[0, 0.432, 0]} castShadow />
      {[-0.48, 0.48].map((x) => (
        <group key={x}>
          {[-1, 1].map((s) => (
            <mesh key={s} geometry={wbox(0.052, 0.45, 0.052)} material={m.tableDark} position={[x, 0.215, s * 0.085]} rotation={[s * 0.14, 0, 0]} castShadow />
          ))}
          <mesh geometry={wbox(0.035, 0.035, 0.21)} material={m.tableDark} position={[x, 0.16, 0]} />
          <mesh position={[x, 0.488, 0]} material={brass}>
            <cylinderGeometry args={[0.012, 0.012, 0.008, 8]} />
          </mesh>
        </group>
      ))}
      <mesh geometry={wbox(0.94, 0.042, 0.032)} material={m.tableDark} position={[0, 0.16, 0]} />
      <mesh geometry={wbox(0.96, 0.055, 0.028)} material={m.table} position={[0, 0.38, 0]} />
    </group>
  );
}

/** 木箱 */
export function CrateVisual() {
  const m = useWood();
  return (
    <group>
      <mesh geometry={wbox(0.7, 0.7, 0.7)} material={m.crate} position={[0, 0.35, 0]} castShadow receiveShadow />
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh geometry={wbox(0.72, 0.06, 0.06)} material={m.crateDark} position={[0, 0.35 + s * 0.32, 0.33]} />
          <mesh geometry={wbox(0.72, 0.06, 0.06)} material={m.crateDark} position={[0, 0.35 + s * 0.32, -0.33]} />
          <mesh geometry={wbox(0.06, 0.06, 0.72)} material={m.crateDark} position={[s * 0.33, 0.35 + 0.32, 0]} />
          <mesh geometry={wbox(0.06, 0.06, 0.72)} material={m.crateDark} position={[s * 0.33, 0.03, 0]} />
        </group>
      ))}
    </group>
  );
}

// ---------------- 单个刚体家具 ----------------
const tmp = new THREE.Vector3();

function PropBody({ def }: { def: PropDef }) {
  const body = useRef<RapierRigidBody>(null);
  const state = useMemo<PropState>(
    () => ({ id: def.id, kind: def.kind, hp: HP[def.kind], maxHp: HP[def.kind], value: VALUE[def.kind], body: null, alive: true, hitCd: 0, flungT: 0, inHall: inHallXZ(def.pos[0], def.pos[2]) }),
    [def],
  );
  const lastSpeed = useRef(0);
  const age = useRef(0);
  useEffect(() => {
    state.body = body.current;
    R.props.set(state.id, state);
    return () => {
      R.props.delete(state.id);
      state.body = null;
    };
  }, [state]);

  useFrame((_, dt) => {
    const b = body.current;
    if (!b || !state.alive || isPaused()) return;
    const safeDt = Math.min(dt, 0.05);
    age.current += safeDt;
    state.hitCd = Math.max(0, state.hitCd - safeDt);
    state.flungT = Math.max(0, state.flungT - safeDt);
    const v = b.linvel();
    const speed = Math.hypot(v.x, v.y, v.z);
    const t = b.translation();
    state.inHall = inHallXZ(t.x, t.z);
    if (t.y < -6) {
      state.alive = false;
      R.ver.props++;
      return;
    }
    // 被轰飞的家具撞到敌人：额外破防伤害
    if (state.flungT > 0 && speed > 6 && state.hitCd <= 0) {
      for (const e of R.enemies) {
        if (!e.alive) continue;
        tmp.set(t.x - e.pos.x, 0, t.z - e.pos.z);
        const dy = t.y - e.pos.y;
        if (tmp.length() < e.radius + 0.75 && dy > -0.5 && dy < e.height + 0.3) {
          state.hitCd = 0.5;
          const dmg = Math.min(70, Math.round(speed * 4));
          damageEnemy(e, dmg, new THREE.Vector3(v.x, 0, v.z).normalize().multiplyScalar(4).setY(2), { heavy: true });
          floatText('破防！', tmp.set(e.pos.x, e.pos.y + e.height + 0.6, e.pos.z), 'shout', 1.0);
          damageProp(state, 18);
          break;
        }
      }
    }
    // 高速撞墙 / 落地：速度骤降即视为猛烈撞击
    // 仅在帧时长稳定（dt < 0.1s）、非切标签恢复期且刚被击飞时判定，防止卡顿大步长造成的穿插弹飞误伤
    const drop = lastSpeed.current - speed;
    if (age.current > 1.0 && R.resumeGuard <= 0 && state.flungT > 0 && dt < 0.1 && drop > 7.5 && state.alive) damageProp(state, drop * 3.2);
    lastSpeed.current = speed;
  }, -2);

  const p = def.pos;
  const collider = (() => {
    switch (def.kind) {
      case 'table':
        return (
          <>
            <CuboidCollider args={[0.5, 0.04, 0.5]} position={[0, 0.8, 0]} density={60} />
            <CuboidCollider args={[0.44, 0.38, 0.44]} position={[0, 0.39, 0]} density={18} />
          </>
        );
      case 'bench':
        return <CuboidCollider args={[0.6, 0.235, 0.12]} position={[0, 0.245, 0]} density={110} />;
      case 'jar':
        return <CylinderCollider args={[0.32, 0.27]} position={[0, 0.33, 0]} density={140} />;
      case 'crate':
        return <CuboidCollider args={[0.35, 0.35, 0.35]} position={[0, 0.35, 0]} density={70} />;
    }
  })();
  const visual = {
    table: <ModelSlot id="table" fallback={<TableVisual />} />,
    bench: <ModelSlot id="bench" fallback={<BenchVisual />} />,
    jar: <ModelSlot id="jar" fallback={<JarVisual />} />,
    crate: <ModelSlot id="crate" fallback={<CrateVisual />} />,
  }[def.kind];
  return (
    <RigidBody ref={body} type="dynamic" colliders={false} position={[p[0], p[1] + 0.02, p[2]]} rotation={[0, def.rotY, 0]} ccd linearDamping={0.35} angularDamping={0.6} friction={0.8} restitution={0.15} canSleep>
      {collider}
      {visual}
    </RigidBody>
  );
}

/** 全部家具；破碎即卸载（R.ver.props 驱动重渲染） */
export function Props() {
  const defs = useMemo(layout, []);
  const [, setV] = useState(0);
  const seen = useRef(-1);
  const dead = useRef(new Set<string>());
  useFrame(() => {
    if (seen.current !== R.ver.props) {
      seen.current = R.ver.props;
      for (const s of R.props.values()) if (!s.alive) dead.current.add(s.id);
      setV(R.ver.props);
    }
  });
  return (
    <>
      {defs.map((d) => {
        if (dead.current.has(d.id)) return null;
        return <PropBody key={d.id} def={d} />;
      })}
    </>
  );
}
