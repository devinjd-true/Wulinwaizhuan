/** App.tsx —— 画布 + 物理世界 + HUD 组装 */
import { Suspense, useEffect, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import * as THREE from 'three';
import { Inn } from './scene/Inn';
import { Outdoors } from './scene/Outdoors';
import { Props } from './scene/Props';
import { World } from './scene/World';
import { Player } from './game/Player';
import { Enemies, spawnEnemy } from './game/Enemies';
import { Effects } from './game/Effects';
import { Director, TongNPC, Showcase, startGame } from './game/Director';
import { CameraRig } from './game/CameraRig';
import { HUD } from './ui/HUD';
import { bindInput, clearAllInput } from './game/input';
import { setTabSuspended } from './game/audio';
import { useHud } from './game/store';
import { R } from './game/runtime';
import { damageEnemy } from './game/combat';
import { ROOF } from './game/layout';

/** ?shot=hall|facade|roof|heroes|yard —— 自检截图用的固定机位 */
const shot = new URLSearchParams(location.search).get('shot');
if (shot) R.debugShot = shot;

/** Rapier WASM 初始化完成后挂载，通知 HUD 物理引擎已就绪 */
function PhysicsReady() {
  useEffect(() => {
    useHud.getState().set({ physicsReady: true });
  }, []);
  return null;
}

export default function App() {
  const run = useHud((s) => s.run);
  const [tabHidden, setTabHidden] = useState<boolean>(() => (typeof document !== 'undefined' ? document.hidden : false));

  // 标签页切换时自动暂停物理与游戏循环，防止切回瞬间 timeStep="vary" 产生大步长导致家具穿模
  useEffect(() => {
    const syncVisibility = () => {
      const hidden = document.hidden;
      R.tabHidden = hidden;
      if (hidden) {
        clearAllInput();
      } else {
        R.resumeGuard = 0.35;
      }
      setTabSuspended(hidden);
      setTabHidden(hidden);
      useHud.getState().set({ tabHidden: hidden });
    };
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => document.removeEventListener('visibilitychange', syncVisibility);
  }, []);

  useEffect(() => {
    if (!shot) return;
    const t = setTimeout(() => {
      startGame({ enemies: false });
      if (shot === 'roof') {
        R.playerPos.set(3.5, ROOF.ridge - 0.6, 2.6);
        R.active = 'bai';
        spawnEnemy('ji', [-2.5, ROOF.ridge + 0.3, 0]);
        const ji = R.enemies[R.enemies.length - 1];
        ji.onRoof = true;
        ji.roofLeapDone = true;
        ji.ai = 'roofIdle';
      }
      if (shot === 'hall') {
        R.playerPos.set(1.8, 0.05, 5.6);
        R.playerYaw = Math.PI * 0.85;
        R.tongMood.state = 'cheer';
      }
      if (shot === 'facade') {
        R.playerPos.set(14.5, 0.05, 2.2);
        R.playerYaw = Math.PI / 2;
        R.active = 'guo';
      }
      useHud.getState().set({ run: useHud.getState().run + 1 });
    }, 300);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="fixed inset-0 bg-black">
      <Canvas
        shadows="soft"
        dpr={[1, 1.75]}
        camera={{ fov: 52, near: 0.1, far: 400, position: [12, 7, 16] }}
        gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
        onCreated={({ gl, camera }) => {
          gl.toneMapping = THREE.NoToneMapping;
          gl.outputColorSpace = THREE.SRGBColorSpace;
          camera.lookAt(0, 2, 0);
          bindInput(gl.domElement);
          (window as unknown as { __wulin: unknown }).__wulin = { R, useHud, damageEnemy };
        }}
      >
        <Suspense fallback={null}>
          <Physics paused={tabHidden} timeStep="vary" gravity={[0, -20, 0]}>
            <PhysicsReady />
            <Inn />
            <Outdoors />
            <Props key={`p${run}`} />
            <Player key={`pl${run}`} />
            <Enemies key={`e${run}`} />
            <CameraRig />
          </Physics>
          <Effects />
          <TongNPC />
          <Showcase key={`s${run}`} />
          <Director />
          <World />
        </Suspense>
      </Canvas>
      <HUD />
    </div>
  );
}
