/** World.tsx —— 关中黄昏光照：HDRI 环境 + 暖色主平行光（PCFSoft 阴影跟随玩家）+ 雾 + Bloom / ACES 后期 */
import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment } from '@react-three/drei';
import { EffectComposer, Bloom, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';
import { R } from '../game/runtime';

const SUN_OFFSET = new THREE.Vector3(20, 15, 9);

class EnvBoundary extends Component<{ children: ReactNode }, { err: boolean }> {
  state = { err: false };
  static getDerivedStateFromError() {
    return { err: true };
  }
  render() {
    return this.state.err ? <FallbackSky /> : this.props.children;
  }
}

/** HDRI 加载失败时的渐变天空 */
function FallbackSky() {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 256;
    const g = c.getContext('2d')!;
    const grd = g.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0, '#6f8fb8');
    grd.addColorStop(0.55, '#f2b679');
    grd.addColorStop(1, '#f6d6a8');
    g.fillStyle = grd;
    g.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    scene.background = t;
    return () => {
      scene.background = null;
    };
  }, [scene]);
  return <hemisphereLight args={['#ffd9a8', '#6a5844', 0.9]} />;
}

/** 关中黄昏天穹：HDRI 只负责环境光照，背景用暖金渐变天穹 + 夕阳光晕，保证任何机位都是剧中暖色调 */
function WarmSky() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          sunDir: { value: SUN_OFFSET.clone().normalize() },
          top: { value: new THREE.Color('#7f97b8') },
          mid: { value: new THREE.Color('#e9b98a') },
          horizon: { value: new THREE.Color('#f7d29c') },
          sun: { value: new THREE.Color('#ffe2a8') },
        },
        vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
        fragmentShader: `uniform vec3 sunDir; uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; uniform vec3 sun; varying vec3 vDir;
          void main(){
            vec3 d = normalize(vDir);
            float h = clamp(d.y, -0.2, 1.0);
            vec3 col = mix(horizon, mid, smoothstep(0.0, 0.18, h));
            col = mix(col, top, smoothstep(0.18, 0.75, h));
            float s = max(dot(d, normalize(sunDir)), 0.0);
            col += sun * (pow(s, 6.0) * 0.35 + pow(s, 64.0) * 0.8);
            gl_FragColor = vec4(col, 1.0);
          }`,
      }),
    [],
  );
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ camera }) => {
    ref.current?.position.copy(camera.position);
  });
  return (
    <mesh ref={ref} material={mat} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[300, 32, 16]} />
    </mesh>
  );
}

function Sun() {
  const light = useRef<THREE.DirectionalLight>(null);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const l = light.current;
    if (!l) return;
    scene.add(l.target);
    return () => {
      scene.remove(l.target);
    };
  }, [scene]);
  useFrame(() => {
    const l = light.current;
    if (!l) return;
    // 阴影相机跟随玩家（按纹素对齐，防止阴影抖动）
    const snap = 0.25;
    const cx = Math.round(R.playerPos.x / snap) * snap;
    const cz = Math.round(R.playerPos.z / snap) * snap;
    const fx = R.debugShot ? 4 : cx;
    const fz = R.debugShot ? -2 : cz;
    l.target.position.set(fx, 0, fz);
    l.position.set(fx + SUN_OFFSET.x, SUN_OFFSET.y, fz + SUN_OFFSET.z);
  });
  return (
    <directionalLight
      ref={light}
      color="#ffc68a"
      intensity={2.6}
      castShadow
      shadow-mapSize={[2048, 2048]}
      shadow-bias={-0.0004}
      shadow-normalBias={0.035}
      shadow-camera-left={-26}
      shadow-camera-right={26}
      shadow-camera-top={26}
      shadow-camera-bottom={-26}
      shadow-camera-near={1}
      shadow-camera-far={80}
    />
  );
}

export function World() {
  const base = import.meta.env.BASE_URL;
  return (
    <>
      <EnvBoundary>
        <Suspense fallback={null}>
          <Environment files={`${base}assets/textures/sky_dusk_1k.hdr`} environmentIntensity={0.6} />
        </Suspense>
      </EnvBoundary>
      <WarmSky />
      <hemisphereLight args={['#ffdcb0', '#5e4a38', 0.35]} />
      <ambientLight color="#ffe2c0" intensity={0.12} />
      <Sun />
      <fog attach="fog" args={['#ecc496', 55, 150]} />
      <EffectComposer multisampling={4}>
        <Bloom intensity={0.55} luminanceThreshold={0.85} luminanceSmoothing={0.2} mipmapBlur radius={0.7} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Vignette eskil={false} offset={0.22} darkness={0.55} />
      </EffectComposer>
    </>
  );
}
