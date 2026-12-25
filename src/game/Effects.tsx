/** Effects.tsx —— 柔光粒子/木屑/水墨残影流光/飞刀拖尾/大堂微尘/刀光掌风/地面预警/投射物/铜钱元宝/女儿红酒洼/飘字投影 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { R, isPaused, type FxKind, type SlashFx, type Telegraph } from './runtime';
import { glyphTex, softGlowTex, inkTrailTex, KAI } from './canvasArt';

const dummy = new THREE.Object3D();
const col = new THREE.Color();
const UP = new THREE.Vector3(0, 0, 1);

// ================= 粒子（木屑实体 + 径向柔光粒子 + 柔雾粒子，禁用硬边小方块） =================
const MAX_SPL = 240;
const MAX_GLW = 420;
const MAX_MST = 240;

const PCOL: Record<FxKind, string[]> = {
  splinter: ['#8a6a48', '#b08a60', '#5a4030', '#d8c6ad'],
  spark: ['#fff4cc', '#ffd27a', '#ffffff'],
  coinspark: ['#ffe494', '#fff6cc'],
  dust: ['#d5c8ad', '#c0b296', '#e2d7c2'],
  wine: ['#8f1422', '#b82534', '#d44545'],
  purple: ['#9850e0', '#d094ff', '#7430b8'],
  crimson: ['#d41e18', '#ff543a', '#a01010'],
  gold: ['#ffd552', '#fff2aa', '#ffb52a'],
  leaf: ['#7a9a40', '#5f7a3a'],
};
const GLOW_MUL: Partial<Record<FxKind, number>> = { spark: 2.2, coinspark: 2.1, gold: 2.3, purple: 1.8, crimson: 1.9 };

interface PItem {
  p: THREE.Vector3;
  v: THREE.Vector3;
  life: number;
  max: number;
  size: number;
  grav: number;
  drag: number;
  rot: THREE.Vector3;
  spin: THREE.Vector3;
  stretch: number;
}

const mkPool = (n: number): PItem[] =>
  Array.from({ length: n }, () => ({
    p: new THREE.Vector3(),
    v: new THREE.Vector3(),
    life: -2,
    max: 1,
    size: 0.1,
    grav: 9,
    drag: 1,
    rot: new THREE.Vector3(),
    spin: new THREE.Vector3(),
    stretch: 1,
  }));

function Particles() {
  const splMesh = useRef<THREE.InstancedMesh>(null);
  const glwMesh = useRef<THREE.InstancedMesh>(null);
  const mstMesh = useRef<THREE.InstancedMesh>(null);
  const camera = useThree((s) => s.camera);

  const splP = useMemo(() => mkPool(MAX_SPL), []);
  const glwP = useMemo(() => mkPool(MAX_GLW), []);
  const mstP = useMemo(() => mkPool(MAX_MST), []);
  const cur = useRef({ spl: 0, glw: 0, mst: 0 });

  useEffect(() => {
    const init = (m: THREE.InstancedMesh | null, n: number) => {
      if (!m) return;
      for (let i = 0; i < n; i++) {
        dummy.position.set(0, -100, 0);
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
        m.setColorAt(i, col.set('#ffffff'));
      }
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    };
    init(splMesh.current, MAX_SPL);
    init(glwMesh.current, MAX_GLW);
    init(mstMesh.current, MAX_MST);
  }, []);

  useFrame((_, raw) => {
    const sm = splMesh.current;
    const gm = glwMesh.current;
    const mm = mstMesh.current;
    if (!sm || !gm || !mm || isPaused()) return;
    const dt = R.hitstop > 0 ? 0 : Math.min(raw, 0.05);

    // 消费事件并按材质类型分派到对应池
    let dirtyS = false,
      dirtyG = false,
      dirtyM = false;
    while (R.fxQueue.length) {
      const e = R.fxQueue.shift()!;
      const cols = PCOL[e.kind];
      const bucket = e.kind === 'splinter' || e.kind === 'leaf' ? 'spl' : e.kind === 'dust' || e.kind === 'wine' ? 'mst' : 'glw';
      const pool = bucket === 'spl' ? splP : bucket === 'mst' ? mstP : glwP;
      const maxN = bucket === 'spl' ? MAX_SPL : bucket === 'mst' ? MAX_MST : MAX_GLW;
      const targetMesh = bucket === 'spl' ? sm : bucket === 'mst' ? mm : gm;

      for (let k = 0; k < e.n; k++) {
        const i = cur.current[bucket];
        cur.current[bucket] = (i + 1) % maxN;
        const q = pool[i];
        q.p.copy(e.pos).add(new THREE.Vector3((Math.random() - 0.5) * 0.36, (Math.random() - 0.5) * 0.36, (Math.random() - 0.5) * 0.36));
        const pw = e.power;
        const a = Math.random() * Math.PI * 2;
        let up = 2 + Math.random() * 3.8;
        let out = (1.4 + Math.random() * 3.2) * pw;
        q.grav = 10;
        q.drag = 1.4;
        q.size = 0.14 + Math.random() * 0.14;
        q.max = 0.45 + Math.random() * 0.5;
        q.stretch = 1;

        switch (e.kind) {
          case 'splinter':
            q.size = 0.045 + Math.random() * 0.055;
            q.stretch = 3.2 + Math.random() * 2.8;
            q.max = 1.3 + Math.random() * 0.7;
            up *= 1.35 * pw;
            q.grav = 16;
            break;
          case 'dust':
            q.size = 0.34 + Math.random() * 0.38;
            up = 0.45 + Math.random() * 0.9;
            out *= 0.55;
            q.grav = -0.35;
            q.drag = 3.2;
            q.max = 0.65 + Math.random() * 0.55;
            break;
          case 'wine':
            q.size = 0.16 + Math.random() * 0.14;
            up *= 1.15;
            q.grav = 13;
            q.max = 0.55 + Math.random() * 0.35;
            break;
          case 'gold':
          case 'coinspark':
            q.size = 0.18 + Math.random() * 0.16;
            up *= 1.15;
            q.grav = 4.5;
            q.max = 0.65 + Math.random() * 0.5;
            break;
          case 'purple':
          case 'crimson':
            q.size = 0.24 + Math.random() * 0.22;
            up = 0.8 + Math.random() * 1.4;
            out *= 0.35;
            q.grav = -1.2;
            q.drag = 2.2;
            q.max = 0.75 + Math.random() * 0.5;
            break;
          case 'spark':
            q.size = 0.14 + Math.random() * 0.14;
            q.stretch = 2.2;
            up *= 0.75;
            out *= 1.45;
            q.max = 0.22 + Math.random() * 0.22;
            q.grav = 6;
            break;
        }
        q.v.set(Math.cos(a) * out, up, Math.sin(a) * out);
        q.life = q.max;
        q.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        q.spin.set((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16);
        col.set(cols[Math.floor(Math.random() * cols.length)]).multiplyScalar(GLOW_MUL[e.kind] ?? 1);
        targetMesh.setColorAt(i, col);
        if (bucket === 'spl') dirtyS = true;
        else if (bucket === 'glw') dirtyG = true;
        else dirtyM = true;
      }
    }
    if (dirtyS && sm.instanceColor) sm.instanceColor.needsUpdate = true;
    if (dirtyG && gm.instanceColor) gm.instanceColor.needsUpdate = true;
    if (dirtyM && mm.instanceColor) mm.instanceColor.needsUpdate = true;

    const stepPool = (pool: PItem[], m: THREE.InstancedMesh, billboard: boolean, expandOnFade: boolean) => {
      for (let i = 0; i < pool.length; i++) {
        const q = pool[i];
        if (q.life <= 0) {
          if (q.life > -1) {
            q.life = -2;
            dummy.position.set(0, -100, 0);
            dummy.scale.setScalar(0);
            dummy.updateMatrix();
            m.setMatrixAt(i, dummy.matrix);
          }
          continue;
        }
        q.life -= dt;
        q.v.y -= q.grav * dt;
        q.v.multiplyScalar(Math.exp(-q.drag * dt));
        q.p.addScaledVector(q.v, dt);
        if (q.p.y < 0.02 && q.grav > 0) {
          q.p.y = 0.02;
          q.v.y *= -0.28;
          q.v.x *= 0.5;
          q.v.z *= 0.5;
          q.spin.multiplyScalar(0.5);
        }
        q.rot.addScaledVector(q.spin, dt);
        const norm = Math.max(0, q.life / q.max);
        const fade = Math.min(1, norm / 0.4);
        dummy.position.copy(q.p);
        if (billboard) {
          dummy.quaternion.copy(camera.quaternion);
          const sc = expandOnFade ? q.size * (0.7 + (1 - norm) * 0.75) * fade : q.size * fade;
          dummy.scale.set(sc, sc * (q.stretch > 1 ? 1.55 : 1), 1);
        } else {
          dummy.rotation.set(q.rot.x, q.rot.y, q.rot.z);
          dummy.scale.set(q.size * fade, q.size * fade * 0.55, q.size * q.stretch * fade);
        }
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    };

    stepPool(splP, sm, false, false);
    stepPool(glwP, gm, true, false);
    stepPool(mstP, mm, true, true);
  });

  const glowTex = useMemo(softGlowTex, []);
  return (
    <>
      {/* 实体木屑 */}
      <instancedMesh ref={splMesh} args={[undefined, undefined, MAX_SPL]} frustumCulled={false} castShadow={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.9} metalness={0} />
      </instancedMesh>
      {/* 柔和径向发光粒子（火花 / 金光 / Boss 紫红气焰） */}
      <instancedMesh ref={glwMesh} args={[undefined, undefined, MAX_GLW]} frustumCulled={false} castShadow={false} renderOrder={6}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={glowTex} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </instancedMesh>
      {/* 柔和雾气粒子（扬尘 / 酒花） */}
      <instancedMesh ref={mstMesh} args={[undefined, undefined, MAX_MST]} frustumCulled={false} castShadow={false} renderOrder={4}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={glowTex} transparent opacity={0.48} depthWrite={false} />
      </instancedMesh>
    </>
  );
}

/** 大堂缓慢飘浮的暖光微尘（增强烟火气） */
function HallDust() {
  const N = 72;
  const mesh = useRef<THREE.InstancedMesh>(null);
  const camera = useThree((s) => s.camera);
  const seeds = useMemo(
    () =>
      Array.from({ length: N }, () => ({
        x: (Math.random() - 0.5) * 19,
        y: 0.9 + Math.random() * 4.2,
        z: (Math.random() - 0.5) * 14,
        ph: Math.random() * Math.PI * 2,
        sp: 0.25 + Math.random() * 0.4,
        sz: 0.055 + Math.random() * 0.06,
      })),
    [],
  );
  const tRef = useRef(0);
  const glowTex = useMemo(softGlowTex, []);
  useFrame((_, raw) => {
    const m = mesh.current;
    if (!m || isPaused()) return;
    tRef.current += Math.min(raw, 0.05);
    const t = tRef.current;
    for (let i = 0; i < N; i++) {
      const s = seeds[i];
      dummy.position.set(
        s.x + Math.sin(t * s.sp + s.ph) * 0.55,
        s.y + Math.sin(t * s.sp * 0.8 + s.ph * 1.7) * 0.35,
        s.z + Math.cos(t * s.sp * 0.9 + s.ph) * 0.45,
      );
      dummy.quaternion.copy(camera.quaternion);
      const twinkle = 0.65 + Math.sin(t * 1.8 + s.ph) * 0.35;
      dummy.scale.setScalar(s.sz * twinkle);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, N]} frustumCulled={false} renderOrder={5}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={glowTex} color="#ffdfa0" transparent opacity={0.42} depthWrite={false} blending={THREE.AdditiveBlending} />
    </instancedMesh>
  );
}

// ================= 刀光 / 气浪 / 残影 / 光柱 =================
const arcGeoCache = new Map<string, THREE.BufferGeometry>();
function arcGeo(arc: number, inner: number) {
  const key = `${arc.toFixed(2)}_${inner}`;
  let g = arcGeoCache.get(key);
  if (!g) {
    const full = arc >= Math.PI * 2 - 0.01;
    g = new THREE.RingGeometry(inner, 1, full ? 64 : 40, 1, full ? 0 : -arc / 2, full ? Math.PI * 2 : arc);
    // 径向渐变：外缘亮
    const pos = g.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getX(i), pos.getY(i));
      const t = (r - inner) / (1 - inner);
      const v = 0.25 + 0.75 * t;
      colors.set([v, v, v], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    arcGeoCache.set(key, g);
  }
  return g;
}

let ringTex: THREE.CanvasTexture | null = null;
function glyphRingTex() {
  if (ringTex) return ringTex;
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.translate(256, 256);
  g.strokeStyle = 'rgba(255,215,110,0.95)';
  g.lineWidth = 6;
  g.beginPath();
  g.arc(0, 0, 240, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 3;
  g.beginPath();
  g.arc(0, 0, 175, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.arc(0, 0, 110, 0, Math.PI * 2);
  g.stroke();
  const txt = '子曰学而时习之不亦说乎有朋自远方来不亦乐乎';
  g.fillStyle = 'rgba(255,236,170,1)';
  g.font = `900 40px ${KAI}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let i = 0; i < txt.length; i++) {
    const a = (i / txt.length) * Math.PI * 2;
    g.save();
    g.rotate(a);
    g.fillText(txt[i], 0, -207);
    g.restore();
  }
  // 八卦短线
  for (let i = 0; i < 8; i++) {
    g.save();
    g.rotate((i / 8) * Math.PI * 2);
    for (let k = 0; k < 3; k++) g.fillRect(-26, -150 + k * 14, 52, 7);
    g.restore();
  }
  ringTex = new THREE.CanvasTexture(c);
  ringTex.colorSpace = THREE.SRGBColorSpace;
  return ringTex;
}

const NSL = 48;
function Slashes() {
  const groups = useRef<(THREE.Group | null)[]>([]);
  const meshes = useRef<(THREE.Mesh | null)[]>([]);
  const ghosts = useRef<(THREE.Group | null)[]>([]);
  const ghostMats = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  const pillars = useRef<(THREE.Mesh | null)[]>([]);
  const rings = useRef<(THREE.Mesh | null)[]>([]);
  const trailGeo = useMemo(() => new THREE.PlaneGeometry(1.55, 0.72), []);
  const trailMap = useMemo(inkTrailTex, []);
  const pillarGeo = useMemo(() => new THREE.CylinderGeometry(1, 1, 5, 24, 1, true), []);
  const planeGeo = useMemo(() => new THREE.PlaneGeometry(2, 2), []);
  useFrame((_, raw) => {
    if (isPaused()) return;
    const dt = R.hitstop > 0 ? 0 : Math.min(raw, 0.05);
    for (const s of R.slashes) s.t += dt;
    R.slashes = R.slashes.filter((s) => s.t < s.dur);
    for (let i = 0; i < NSL; i++) {
      const s: SlashFx | undefined = R.slashes[i];
      const g = groups.current[i];
      const me = meshes.current[i];
      const gh = ghosts.current[i];
      const pi = pillars.current[i];
      const ri = rings.current[i];
      if (!g || !me || !gh || !pi || !ri) continue;
      me.visible = gh.visible = pi.visible = ri.visible = false;
      if (!s) continue;
      const k = s.t / s.dur;
      g.position.copy(s.pos);
      g.rotation.set(0, s.yaw - Math.PI / 2, 0);
      if (s.kind === 'ghost') {
        // 翻滚/轻功水墨流光丝带（彻底替代半透明胶囊）
        gh.visible = true;
        g.rotation.set(0, s.yaw, 0);
        gh.position.set(0, 0.72 + k * 0.14, -0.35 - k * 0.45);
        gh.scale.set(0.85 + k * 0.5, 1.0 - k * 0.25, 0.9 + k * 0.6);
        const mat = ghostMats.current[i];
        if (mat) {
          mat.color.set(s.color).multiplyScalar(1.35);
          mat.opacity = 0.55 * (1 - k) * (1 - k);
        }
        continue;
      }
      if (s.kind === 'pillar') {
        pi.visible = true;
        pi.position.set(0, 2.5, 0);
        pi.scale.set(s.radius * (0.6 + k * 0.6), 1, s.radius * (0.6 + k * 0.6));
        const mat = pi.material as THREE.MeshBasicMaterial;
        mat.color.set(s.color).multiplyScalar(2.2);
        mat.opacity = 0.7 * (1 - k);
        continue;
      }
      if (s.kind === 'ring' && s.dur > 1) {
        // 吕秀才古文阵：跟随玩家旋转
        ri.visible = true;
        g.position.set(R.playerPos.x, R.playerPos.y + 0.08, R.playerPos.z);
        g.rotation.set(0, 0, 0);
        ri.rotation.set(-Math.PI / 2, 0, R.time * 1.8);
        const sc = s.radius * Math.min(1, s.t * 4) * (1 + Math.sin(R.time * 6) * 0.03);
        ri.scale.set(sc, sc, sc);
        const mat = ri.material as THREE.MeshBasicMaterial;
        mat.opacity = Math.min(1, (s.dur - s.t) * 3);
        continue;
      }
      me.visible = true;
      let inner = 0.62;
      let scale = s.radius;
      let op = 1 - k;
      let tilt = s.tilt;
      switch (s.kind) {
        case 'slash':
          scale = s.radius * (0.75 + 0.3 * Math.min(1, k * 3));
          op = k < 0.25 ? 1 : 1 - (k - 0.25) / 0.75;
          break;
        case 'wave':
          inner = 0.2;
          scale = s.radius * (0.35 + 0.7 * Math.sqrt(k));
          op = 0.8 * (1 - k);
          break;
        case 'fan':
          inner = 0.08;
          scale = s.radius * (0.15 + 0.9 * Math.sqrt(k));
          op = 0.75 * (1 - k * k);
          tilt = 0;
          break;
        case 'ring':
          inner = 0.86;
          scale = s.radius * (0.2 + 0.85 * Math.sqrt(k));
          op = 1 - k;
          break;
      }
      me.geometry = arcGeo(s.kind === 'ring' ? Math.PI * 2 : s.arc, inner);
      me.rotation.set(-Math.PI / 2 + tilt * 0.6, 0, 0);
      me.scale.set(scale, scale, scale);
      const mat = me.material as THREE.MeshBasicMaterial;
      mat.color.set(s.color).multiplyScalar(s.kind === 'fan' ? 1.6 : 2.4);
      mat.opacity = Math.max(0, op);
    }
  });
  return (
    <>
      {Array.from({ length: NSL }).map((_, i) => (
        <group key={i} ref={(g) => (groups.current[i] = g)}>
          <mesh ref={(m) => (meshes.current[i] = m)} visible={false} frustumCulled={false} renderOrder={5}>
            <meshBasicMaterial vertexColors transparent depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} />
          </mesh>
          <group ref={(g) => (ghosts.current[i] = g)} visible={false}>
            {/* 十字交叉流光丝带，任意角度都呈自然飘逸水墨残影 */}
            <mesh geometry={trailGeo} rotation={[0, Math.PI / 2, 0]} renderOrder={4}>
              <meshBasicMaterial
                ref={(mat) => (ghostMats.current[i] = mat)}
                map={trailMap}
                transparent
                depthWrite={false}
                side={THREE.DoubleSide}
                blending={THREE.AdditiveBlending}
              />
            </mesh>
            <mesh geometry={trailGeo} rotation={[Math.PI / 2, 0, Math.PI / 2]} renderOrder={4}>
              <meshBasicMaterial map={trailMap} color="#dfd6c5" transparent opacity={0.3} depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} />
            </mesh>
          </group>
          <mesh ref={(m) => (pillars.current[i] = m)} geometry={pillarGeo} visible={false} renderOrder={4}>
            <meshBasicMaterial transparent depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} />
          </mesh>
          <mesh ref={(m) => (rings.current[i] = m)} geometry={planeGeo} visible={false} renderOrder={4}>
            <meshBasicMaterial map={glyphRingTex()} transparent depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} color={new THREE.Color(1.8, 1.5, 0.9)} />
          </mesh>
        </group>
      ))}
    </>
  );
}

// ================= 地面红圈 / 红线预警 =================
const NTG = 12;
const sectorCache = new Map<string, THREE.BufferGeometry>();
function sectorGeo(w: number) {
  const key = w.toFixed(2);
  let g = sectorCache.get(key);
  if (!g) {
    g = new THREE.CircleGeometry(1, 40, -Math.PI / 2 - w / 2, w);
    g.rotateX(-Math.PI / 2);
    sectorCache.set(key, g);
  }
  return g;
}
function Telegraphs() {
  const groups = useRef<(THREE.Group | null)[]>([]);
  const fills = useRef<(THREE.Mesh | null)[]>([]);
  const areas = useRef<(THREE.Mesh | null)[]>([]);
  const outlines = useRef<(THREE.Mesh | null)[]>([]);
  const geos = useMemo(() => {
    const circle = new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2);
    const ring = new THREE.RingGeometry(0.95, 1, 64).rotateX(-Math.PI / 2);
    const line = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
    return { circle, ring, line };
  }, []);
  useFrame(() => {
    for (let i = 0; i < NTG; i++) {
      const t: Telegraph | undefined = R.telegraphs.filter((x) => x.alive)[i];
      const g = groups.current[i];
      const f = fills.current[i];
      const a = areas.current[i];
      const o = outlines.current[i];
      if (!g || !f || !a || !o) continue;
      g.visible = !!t;
      if (!t) continue;
      const k = Math.min(1, t.t / t.dur);
      const pulse = 0.75 + Math.sin(R.time * 18) * 0.25;
      g.position.set(t.pos.x, t.pos.y + 0.05, t.pos.z);
      g.rotation.set(0, t.dir, 0);
      (f.material as THREE.MeshBasicMaterial).opacity = 0.42 + k * 0.25;
      (a.material as THREE.MeshBasicMaterial).opacity = 0.18 * pulse;
      (o.material as THREE.MeshBasicMaterial).opacity = 0.9 * pulse;
      if (t.kind === 'circle') {
        a.geometry = geos.circle;
        f.geometry = geos.circle;
        o.geometry = geos.ring;
        o.visible = true;
        a.scale.setScalar(t.radius);
        f.scale.setScalar(Math.max(0.001, t.radius * k));
        o.scale.setScalar(t.radius);
      } else if (t.kind === 'line') {
        a.geometry = geos.line;
        f.geometry = geos.line;
        o.visible = false;
        a.scale.set(t.width, 1, t.radius);
        f.scale.set(t.width * 0.92, 1, Math.max(0.001, t.radius * k));
      } else {
        const sg = sectorGeo(t.width);
        a.geometry = sg;
        f.geometry = sg;
        o.visible = false;
        a.scale.setScalar(t.radius);
        f.scale.setScalar(Math.max(0.001, t.radius * k));
      }
    }
  });
  return (
    <>
      {Array.from({ length: NTG }).map((_, i) => (
        <group key={i} ref={(g) => (groups.current[i] = g)} visible={false}>
          <mesh ref={(m) => (areas.current[i] = m)} renderOrder={2} frustumCulled={false}>
            <meshBasicMaterial color={new THREE.Color(2.2, 0.15, 0.08)} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-2} />
          </mesh>
          <mesh ref={(m) => (fills.current[i] = m)} position={[0, 0.01, 0]} renderOrder={3} frustumCulled={false}>
            <meshBasicMaterial color={new THREE.Color(2.6, 0.25, 0.1)} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-3} />
          </mesh>
          <mesh ref={(m) => (outlines.current[i] = m)} position={[0, 0.02, 0]} renderOrder={3} frustumCulled={false}>
            <meshBasicMaterial color={new THREE.Color(3, 0.4, 0.15)} transparent depthWrite={false} />
          </mesh>
        </group>
      ))}
    </>
  );
}

// ================= 投射物 =================
const NKN = 40;
const NGL = 80;
const NPM = 6;
const NDS = 6;
function Projectiles() {
  const knives = useRef<THREE.InstancedMesh>(null);
  const knifeTrails = useRef<THREE.InstancedMesh>(null);
  const glyphs = useRef<(THREE.Sprite | null)[]>([]);
  const glyphCh = useRef<string[]>([]);
  const palms = useRef<(THREE.Group | null)[]>([]);
  const drums = useRef<(THREE.Group | null)[]>([]);
  const trailMap = useMemo(inkTrailTex, []);
  const bladeGeo = useMemo(() => {
    const g = new THREE.ConeGeometry(0.04, 0.42, 4);
    g.rotateX(Math.PI / 2);
    g.scale(0.65, 0.35, 1);
    return g;
  }, []);
  const trailGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(1.1, 0.22);
    g.rotateY(Math.PI / 2);
    g.translate(0, 0, -0.58);
    return g;
  }, []);

  useFrame(() => {
    let ki = 0,
      gi = 0,
      pi = 0,
      di = 0;
    const kn = knives.current;
    const kt = knifeTrails.current;
    for (const p of R.projectiles) {
      if (!p.alive) continue;
      if (p.kind === 'knife' && kn && ki < NKN) {
        dummy.position.copy(p.pos);
        dummy.quaternion.setFromUnitVectors(UP, p.vel.clone().normalize());
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        kn.setMatrixAt(ki, dummy.matrix);
        kt?.setMatrixAt(ki, dummy.matrix);
        ki++;
      } else if (p.kind === 'glyph' && gi < NGL) {
        const s = glyphs.current[gi];
        if (s) {
          s.visible = true;
          s.position.copy(p.pos);
          const ch = p.glyph ?? '子';
          if (glyphCh.current[gi] !== ch) {
            glyphCh.current[gi] = ch;
            (s.material as THREE.SpriteMaterial).map = glyphTex(ch);
            (s.material as THREE.SpriteMaterial).needsUpdate = true;
          }
          const sc = 0.75 + Math.sin(p.spin) * 0.06;
          s.scale.set(sc, sc, sc);
        }
        gi++;
      } else if (p.kind === 'palm' && pi < NPM) {
        const g = palms.current[pi++];
        if (g) {
          g.visible = true;
          g.position.copy(p.pos);
          g.rotation.set(0, Math.atan2(p.vel.x, p.vel.z), p.spin);
          g.scale.setScalar(p.radius * (1 + Math.sin(p.spin * 2) * 0.08));
        }
      } else if (p.kind === 'drumstick' && di < NDS) {
        const g = drums.current[di++];
        if (g) {
          g.visible = true;
          g.position.copy(p.pos);
          g.rotation.set(p.spin, p.spin * 0.7, 0);
        }
      }
    }
    if (kn) {
      for (let i = ki; i < NKN; i++) {
        dummy.position.set(0, -100, 0);
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        kn.setMatrixAt(i, dummy.matrix);
        kt?.setMatrixAt(i, dummy.matrix);
      }
      kn.instanceMatrix.needsUpdate = true;
      if (kt) kt.instanceMatrix.needsUpdate = true;
    }
    for (let i = gi; i < NGL; i++) if (glyphs.current[i]) glyphs.current[i]!.visible = false;
    for (let i = pi; i < NPM; i++) if (palms.current[i]) palms.current[i]!.visible = false;
    for (let i = di; i < NDS; i++) if (drums.current[i]) drums.current[i]!.visible = false;
  });
  return (
    <>
      <instancedMesh ref={knives} args={[bladeGeo, undefined, NKN]} frustumCulled={false}>
        <meshStandardMaterial color="#d8dce8" metalness={0.85} roughness={0.22} emissive="#7d38c8" emissiveIntensity={1.1} />
      </instancedMesh>
      <instancedMesh ref={knifeTrails} args={[trailGeo, undefined, NKN]} frustumCulled={false} renderOrder={5}>
        <meshBasicMaterial map={trailMap} color="#c584ff" transparent opacity={0.78} depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} />
      </instancedMesh>
      {Array.from({ length: NGL }).map((_, i) => (
        <sprite key={i} ref={(s) => (glyphs.current[i] = s)} visible={false}>
          <spriteMaterial transparent depthWrite={false} blending={THREE.AdditiveBlending} color={new THREE.Color(1.6, 1.4, 1.0)} />
        </sprite>
      ))}
      {Array.from({ length: NPM }).map((_, i) => (
        <group key={i} ref={(g) => (palms.current[i] = g)} visible={false}>
          <mesh>
            <sphereGeometry args={[1, 20, 14]} />
            <meshBasicMaterial color={new THREE.Color(2.4, 0.25, 0.15)} transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
          <mesh scale={0.6}>
            <sphereGeometry args={[1, 16, 12]} />
            <meshBasicMaterial color={new THREE.Color(3, 0.9, 0.5)} transparent opacity={0.8} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
          {/* 掌印 */}
          <mesh position={[0, 0, 0.7]} scale={[0.55, 0.7, 0.2]}>
            <boxGeometry args={[1, 1, 1]} />
            <meshBasicMaterial color={new THREE.Color(2.8, 0.4, 0.2)} transparent opacity={0.7} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
        </group>
      ))}
      {Array.from({ length: NDS }).map((_, i) => (
        <group key={i} ref={(g) => (drums.current[i] = g)} visible={false}>
          <DrumstickMesh />
        </group>
      ))}
    </>
  );
}

function DrumstickMesh() {
  return (
    <group>
      <mesh position={[0, 0, 0.08]} scale={[1, 0.85, 1.25]} castShadow>
        <sphereGeometry args={[0.16, 12, 10]} />
        <meshStandardMaterial color="#b4642a" roughness={0.45} emissive="#4a1a00" emissiveIntensity={0.4} />
      </mesh>
      <mesh position={[0, 0, -0.16]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.03, 0.035, 0.22, 8]} />
        <meshStandardMaterial color="#f2e8d6" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0, -0.28]}>
        <sphereGeometry args={[0.05, 8, 6]} />
        <meshStandardMaterial color="#f2e8d6" roughness={0.6} />
      </mesh>
    </group>
  );
}

// ================= 拾取物 =================
const NCOIN = 220;
const NSIL = 90;
const NYB = 16;
let ybGeo: THREE.LatheGeometry | null = null;
function yuanbaoGeo() {
  if (ybGeo) return ybGeo;
  const prof = [
    [0, 0],
    [0.16, 0],
    [0.22, 0.06],
    [0.3, 0.16],
    [0.24, 0.17],
    [0.14, 0.12],
    [0.12, 0.2],
    [0.06, 0.24],
    [0, 0.25],
  ];
  ybGeo = new THREE.LatheGeometry(
    prof.map(([r, y]) => new THREE.Vector2(r, y)),
    20,
  );
  ybGeo.scale(1.4, 1, 0.85);
  return ybGeo;
}
function Pickups() {
  const coins = useRef<THREE.InstancedMesh>(null);
  const silver = useRef<THREE.InstancedMesh>(null);
  const yb = useRef<THREE.InstancedMesh>(null);
  const drums = useRef<(THREE.Group | null)[]>([]);
  useFrame(() => {
    let ci = 0,
      si = 0,
      yi = 0,
      di = 0;
    for (const c of R.pickups) {
      if (!c.alive) continue;
      const bob = c.fixed ? Math.sin(R.time * 3 + c.id) * 0.06 + 0.06 : 0;
      dummy.position.set(c.pos.x, c.pos.y + bob, c.pos.z);
      dummy.scale.setScalar(1);
      if (c.kind === 'copper' && coins.current && ci < NCOIN) {
        dummy.rotation.set(Math.PI / 2, 0, R.time * 4 + c.id);
        dummy.updateMatrix();
        coins.current.setMatrixAt(ci++, dummy.matrix);
      } else if (c.kind === 'silver' && silver.current && si < NSIL) {
        dummy.rotation.set(0, R.time * 3 + c.id, 0);
        dummy.updateMatrix();
        silver.current.setMatrixAt(si++, dummy.matrix);
      } else if (c.kind === 'yuanbao' && yb.current && yi < NYB) {
        dummy.rotation.set(0, R.time * 1.5 + c.id, 0);
        dummy.scale.setScalar(1.25);
        dummy.updateMatrix();
        yb.current.setMatrixAt(yi++, dummy.matrix);
      } else if (c.kind === 'drumstick' && di < NDS) {
        const g = drums.current[di++];
        if (g) {
          g.visible = true;
          g.position.set(c.pos.x, c.pos.y + bob + 0.1, c.pos.z);
          g.rotation.set(0.3, R.time * 2, 0);
        }
      }
    }
    const hide = (m: THREE.InstancedMesh | null, from: number, n: number) => {
      if (!m) return;
      for (let i = from; i < n; i++) {
        dummy.position.set(0, -100, 0);
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    };
    hide(coins.current, ci, NCOIN);
    hide(silver.current, si, NSIL);
    hide(yb.current, yi, NYB);
    for (let i = di; i < NDS; i++) if (drums.current[i]) drums.current[i]!.visible = false;
  });
  return (
    <>
      <instancedMesh ref={coins} args={[undefined, undefined, NCOIN]} frustumCulled={false} castShadow>
        <cylinderGeometry args={[0.12, 0.12, 0.03, 14]} />
        <meshStandardMaterial color="#c89a3a" metalness={0.85} roughness={0.3} emissive="#7a4a00" emissiveIntensity={0.6} />
      </instancedMesh>
      <instancedMesh ref={silver} args={[undefined, undefined, NSIL]} frustumCulled={false} castShadow>
        <sphereGeometry args={[0.13, 12, 8]} />
        <meshStandardMaterial color="#e8eef2" metalness={0.9} roughness={0.18} emissive="#7088a0" emissiveIntensity={0.5} />
      </instancedMesh>
      <instancedMesh ref={yb} args={[yuanbaoGeo(), undefined, NYB]} frustumCulled={false} castShadow>
        <meshStandardMaterial color="#ffc93a" metalness={0.9} roughness={0.22} emissive="#ffae20" emissiveIntensity={1.6} />
      </instancedMesh>
      {Array.from({ length: NDS }).map((_, i) => (
        <group key={i} ref={(g) => (drums.current[i] = g)} visible={false}>
          <DrumstickMesh />
          <pointLight color="#ffb060" intensity={1.2} distance={2.5} />
        </group>
      ))}
    </>
  );
}

// ================= 女儿红酒洼 =================
const NPD = 10;
function Puddles() {
  const ms = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(() => {
    for (let i = 0; i < NPD; i++) {
      const m = ms.current[i];
      const p = R.puddles[i];
      if (!m) continue;
      m.visible = !!p;
      if (!p) continue;
      m.position.set(p.pos.x, p.pos.y + 0.012 + i * 0.001, p.pos.z);
      const k = Math.min(1, (14 - p.life) * 3);
      m.scale.setScalar(p.radius * k);
      (m.material as THREE.MeshStandardMaterial).opacity = Math.min(0.72, p.life / 3);
    }
  });
  return (
    <>
      {Array.from({ length: NPD }).map((_, i) => (
        <mesh key={i} ref={(m) => (ms.current[i] = m)} rotation={[-Math.PI / 2, 0, 0]} visible={false} renderOrder={1}>
          <circleGeometry args={[1, 28]} />
          <meshStandardMaterial color="#7a1424" roughness={0.05} metalness={0.2} transparent depthWrite={false} emissive="#3a0408" />
        </mesh>
      ))}
    </>
  );
}

// ================= 飘字投影（DOM） =================
const NFL = 40;
function FloatProjector() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const pool = useRef<HTMLDivElement[]>([]);
  const assigned = useRef<number[]>([]);
  useEffect(() => {
    const root = document.getElementById('floats');
    if (!root) return;
    root.innerHTML = '';
    pool.current = Array.from({ length: NFL }).map(() => {
      const d = document.createElement('div');
      d.className = 'fl';
      d.style.display = 'none';
      root.appendChild(d);
      return d;
    });
    assigned.current = new Array(NFL).fill(-1);
  }, []);
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, raw) => {
    if (isPaused()) return;
    const dt = Math.min(raw, 0.05);
    for (const f of R.floats) f.t += dt;
    R.floats = R.floats.filter((f) => f.t < f.dur);
    const els = pool.current;
    if (!els.length) return;
    for (let i = 0; i < NFL; i++) {
      const f = R.floats[i];
      const el = els[i];
      if (!f) {
        if (el.style.display !== 'none') el.style.display = 'none';
        assigned.current[i] = -1;
        continue;
      }
      if (assigned.current[i] !== f.id) {
        assigned.current[i] = f.id;
        el.className = `fl fl-${f.kind}`;
        el.textContent = f.text;
      }
      const base = f.follow?.() ?? f.pos;
      const k = f.t / f.dur;
      const rise = f.kind === 'dmg' || f.kind === 'crit' || f.kind === 'heal' || f.kind === 'coin' ? k * 1.1 : f.kind === 'shout' ? k * 0.35 : k * 0.25;
      v.set(base.x, base.y + rise, base.z).project(camera);
      if (v.z > 1 || v.z < -1) {
        el.style.display = 'none';
        continue;
      }
      el.style.display = 'block';
      const x = (v.x * 0.5 + 0.5) * size.width;
      const y = (-v.y * 0.5 + 0.5) * size.height;
      const pop = f.kind === 'shout' || f.kind === 'crit' ? (k < 0.12 ? 0.6 + (k / 0.12) * 0.6 : 1.2 - Math.min(0.2, (k - 0.12) * 0.4)) : 1;
      el.style.transform = `translate(-50%,-50%) translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${pop.toFixed(3)})`;
      el.style.opacity = String(k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1);
    }
  });
  return null;
}

export function Effects() {
  return (
    <>
      <Particles />
      <HallDust />
      <Slashes />
      <Telegraphs />
      <Projectiles />
      <Pickups />
      <Puddles />
      <FloatProjector />
    </>
  );
}
