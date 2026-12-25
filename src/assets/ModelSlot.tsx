/** ModelSlot.tsx —— 统一模型加载器：探测 public/assets/custom/<file>.glb，存在即热替换，否则回退程序化模型 */
import { Component, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF, useAnimations } from '@react-three/drei';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import * as THREE from 'three';
import { MODELS, customModelUrl, type ModelId } from './models.config';

const probe = new Map<ModelId, Promise<boolean>>();
const known = new Map<ModelId, boolean>();

/** 用 Range 请求 + 魔数校验探测（仅在 models.config.ts 中 enabled: true 时触发，避免线上刷 404） */
export function probeModel(id: ModelId): Promise<boolean> {
  if (!MODELS[id].enabled) return Promise.resolve(false);
  let p = probe.get(id);
  if (!p) {
    p = (async () => {
      try {
        const res = await fetch(customModelUrl(id), { headers: { Range: 'bytes=0-3' } });
        if (!res.ok) return false;
        const ct = res.headers.get('content-type') ?? '';
        if (ct.includes('text/html')) return false;
        const buf = new Uint8Array(await res.arrayBuffer());
        return buf[0] === 0x67 && buf[1] === 0x6c && buf[2] === 0x54 && buf[3] === 0x46; // "glTF"
      } catch {
        return false;
      }
    })().then((ok) => {
      known.set(id, ok);
      if (ok) console.info(`[ModelSlot] 使用自定义模型 ${MODELS[id].file}`);
      return ok;
    });
    probe.set(id, p);
  }
  return p;
}

export function useCustomModel(id: ModelId) {
  const enabled = Boolean(MODELS[id].enabled);
  const [ok, setOk] = useState<boolean>(enabled ? (known.get(id) ?? false) : false);
  useEffect(() => {
    if (!enabled) {
      setOk(false);
      return;
    }
    let alive = true;
    void probeModel(id).then((v) => alive && setOk(v));
    return () => {
      alive = false;
    };
  }, [id, enabled]);
  return enabled && ok;
}

class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }, { err: boolean }> {
  state = { err: false };
  static getDerivedStateFromError() {
    return { err: true };
  }
  render() {
    return this.state.err ? this.props.fallback : this.props.children;
  }
}

function Gltf({ id }: { id: ModelId }) {
  const cfg = MODELS[id];
  const { scene, animations } = useGLTF(customModelUrl(id));
  const obj = useMemo(() => {
    const c = SkeletonUtils.clone(scene) as THREE.Object3D;
    c.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    return c;
  }, [scene]);
  const { actions } = useAnimations(animations, obj);
  useEffect(() => {
    const name = 'animation' in cfg ? (cfg as { animation?: string }).animation : undefined;
    const act = (name && actions[name]) || Object.values(actions)[0];
    act?.reset().fadeIn(0.2).play();
  }, [actions, cfg]);
  useFrame(() => undefined);
  return <primitive object={obj} scale={cfg.scale} position={[0, cfg.yOffset, 0]} rotation={[0, cfg.rotationY, 0]} />;
}

/** <ModelSlot id="bai" fallback={<Rig .../>} /> */
export function ModelSlot({ id, fallback }: { id: ModelId; fallback: ReactNode }) {
  const ok = useCustomModel(id);
  if (!ok) return <>{fallback}</>;
  return (
    <Boundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <Gltf id={id} />
      </Suspense>
    </Boundary>
  );
}
