/** World.tsx —— 关中黄昏光照：HDRI 环境 + 暖金主平行光（清晰阴影 + 冷暖对比）+ 雾 + 画质/阴影可控后期 */
import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment } from '@react-three/drei';
import { EffectComposer, Bloom, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';
import { R } from '../game/runtime';
import { useHud } from '../game/store';

const SUN_OFFSET = new THREE.Vector3(22, 13.5, 7);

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
    grd.addColorStop(0, '#5f7ea8');
    grd.addColorStop(0.55, '#ebac72');
    grd.addColorStop(1, '#f7d49c');
    g.fillStyle = grd;
    g.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    scene.background = t;
    return () => {
      scene.background = null;
    };
  }, [scene]);
  return <hemisphereLight args={['#ffd9a8', '#5e4a38', 0.85]} />;
}

/** 关中黄昏天穹：暖金落日暮色 + 靛青天顶，呈现冷暖分明的古风晚霞 */
function WarmSky() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          sunDir: { value: SUN_OFFSET.clone().normalize() },
          top: { value: new THREE.Color('#5a759c') },
          mid: { value: new THREE.Color('#df9f74') },
          horizon: { value: new THREE.Color('#f7cc8c') },
          sun: { value: new THREE.Color('#ffe09c') },
        },
        vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
        fragmentShader: `uniform vec3 sunDir; uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; uniform vec3 sun; varying vec3 vDir;
          void main(){
            vec3 d = normalize(vDir);
            float h = clamp(d.y, -0.2, 1.0);
            vec3 col = mix(horizon, mid, smoothstep(-0.02, 0.2, h));
            col = mix(col, top, smoothstep(0.2, 0.78, h));
            float s = max(dot(d, normalize(sunDir)), 0.0);
            col += sun * (pow(s, 5.0) * 0.42 + pow(s, 48.0) * 0.9);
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

function Sun({ castShadow }: { castShadow: boolean }) {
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
      color="#ffc07c"
      intensity={2.85}
      castShadow={castShadow}
      shadow-mapSize={[2048, 2048]}
      shadow-bias={-0.0003}
      shadow-normalBias={0.028}
      shadow-camera-left={-22}
      shadow-camera-right={22}
      shadow-camera-top={22}
      shadow-camera-bottom={-22}
      shadow-camera-near={1}
      shadow-camera-far={75}
    />
  );
}

export function World() {
  const base = import.meta.env.BASE_URL;
  const shadows = useHud((s) => s.shadows);
  const highQuality = useHud((s) => s.highQuality);
  return (
    <>
      <EnvBoundary>
        <Suspense fallback={null}>
          <Environment files={`${base}assets/textures/sky_dusk_1k.hdr`} environmentIntensity={0.55} />
        </Suspense>
      </EnvBoundary>
      <WarmSky />
      {/* 冷暖补光对比：天顶微冷暮蓝 vs 地面暖木反光 */}
      <hemisphereLight args={['#a9c0dc', '#5d4430', 0.42]} />
      <ambientLight color="#f8d8b0" intensity={0.1} />
      {/* 门外黄昏斜射主光 */}
      <Sun castShadow={shadows} />
      {/* 微弱冷色背光轮廓补光，凸显建筑与角色立体感 */}
      <directionalLight position={[-18, 12, -16]} color="#9ab4d8" intensity={0.45} />
      <fog attach="fog" args={['#e6b888', 52, 145]} />
      {highQuality ? (
        <EffectComposer multisampling={4}>
          <Bloom intensity={0.45} luminanceThreshold={0.9} luminanceSmoothing={0.22} mipmapBlur radius={0.65} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          <Vignette eskil={false} offset={0.22} darkness={0.48} />
        </EffectComposer>
      ) : (
        <EffectComposer multisampling={0}>
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      )}
    </>
  );
}
