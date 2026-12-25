/** CameraRig.tsx —— 稳态弹簧臂追尾相机：Pointer Lock / 拖拽旋转、俯仰 10°–65°、防穿墙、V 切换追尾 / 斜 45° 俯视、震屏 */
import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useRapier } from '@react-three/rapier';
import * as THREE from 'three';
import { R, isPaused } from './runtime';
import { consume, takeMouse } from './input';
import { useHud } from './store';

const DEG = Math.PI / 180;
const PITCH_MIN = 10 * DEG;
const PITCH_MAX = 65 * DEG;
const SENS = 0.0024;

/** 截图机位 */
const SHOTS: Record<string, { pos: [number, number, number]; look: [number, number, number]; fov?: number }> = {
  hall: { pos: [9.6, 5.3, 7.4], look: [-4.5, 1.3, -3.2], fov: 62 },
  pause: { pos: [9.6, 5.3, 7.4], look: [-4.5, 1.3, -3.2], fov: 62 },
  facade: { pos: [25.5, 3.0, 8.5], look: [11, 3.4, -0.6], fov: 55 },
  roof: { pos: [17, 14.5, 17], look: [0, 7.2, -1], fov: 50 },
  heroes: { pos: [19.6, 1.9, 0.2], look: [13.4, 1.15, 0], fov: 46 },
  closeup: { pos: [17.4, 1.4, 0.55], look: [14.2, 1.0, 0.45], fov: 38 },
  bosses: { pos: [18.1, 1.65, -2.55], look: [14.2, 1.18, -2.55], fov: 42 },
  yard: { pos: [9.5, 7.5, -21], look: [-1, 1.5, -12], fov: 58 },
};

export function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const { world, rapier } = useRapier();
  const target = useRef(new THREE.Vector3().copy(R.playerPos).setY(R.playerPos.y + 1.5));
  const curDist = useRef(6.5);
  const ray = useRef<InstanceType<typeof rapier.Ray> | null>(null);

  useFrame((_, raw) => {
    if (isPaused() && !R.debugShot) {
      takeMouse();
      return;
    }
    const dt = Math.min(raw, 0.05);
    if (R.debugShot && SHOTS[R.debugShot]) {
      const s = SHOTS[R.debugShot];
      camera.position.set(...s.pos);
      camera.lookAt(new THREE.Vector3(...s.look));
      if (s.fov && camera.fov !== s.fov) {
        camera.fov = s.fov;
        camera.updateProjectionMatrix();
      }
      R.camPos.copy(camera.position);
      takeMouse();
      return;
    }

    // ---- 输入 ----
    const m = takeMouse();
    if (consume('KeyV')) {
      R.camMode = R.camMode === 'chase' ? 'iso' : 'chase';
      useHud.getState().set({ camMode: R.camMode });
    }
    R.camYaw -= m.dx * SENS;
    R.camPitch = THREE.MathUtils.clamp(R.camPitch + m.dy * SENS, PITCH_MIN, PITCH_MAX);
    const iso = R.camMode === 'iso';
    const pitch = iso ? 48 * DEG : R.camPitch;
    let dist = iso ? 13.5 : 6.4 + (R.camPitch - 22 * DEG) * 2.2;
    if (R.inHall && !iso) dist = Math.min(dist, 6.0);
    const fov = iso ? 45 : 52;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov += (fov - camera.fov) * (1 - Math.exp(-6 * dt));
      camera.updateProjectionMatrix();
    }

    // ---- 跟随目标（平滑，防抖） ----
    const p = R.playerPos;
    const want = new THREE.Vector3(p.x, p.y + (iso ? 1.0 : 1.55), p.z);
    const kxz = 1 - Math.exp(-14 * dt);
    const ky = 1 - Math.exp(-7 * dt);
    target.current.x += (want.x - target.current.x) * kxz;
    target.current.z += (want.z - target.current.z) * kxz;
    target.current.y += (want.y - target.current.y) * ky;
    if (target.current.distanceTo(want) > 8) target.current.copy(want);

    const dir = new THREE.Vector3(Math.sin(R.camYaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(R.camYaw) * Math.cos(pitch));

    // ---- 防穿墙：只检测标记为 camBlock 的墙体 ----
    let allowed = dist;
    if (!ray.current) ray.current = new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
    const r = ray.current;
    r.origin = { x: target.current.x, y: target.current.y, z: target.current.z };
    r.dir = { x: dir.x, y: dir.y, z: dir.z };
    const hit = world.castRay(r, dist + 0.3, true, undefined, undefined, undefined, undefined, (c) => R.camBlockers.has(c.handle));
    if (hit) allowed = Math.max(0.9, hit.timeOfImpact - 0.35);
    // 收缩立即、拉远缓慢：杜绝镜头乱甩
    if (allowed < curDist.current) curDist.current += (allowed - curDist.current) * (1 - Math.exp(-30 * dt));
    else curDist.current += (allowed - curDist.current) * (1 - Math.exp(-3 * dt));

    const pos = target.current.clone().addScaledVector(dir, curDist.current);
    if (pos.y < 0.4) pos.y = 0.4;
    // 震屏
    if (R.shake > 0) {
      const s = R.shake * 0.35;
      pos.x += (Math.random() - 0.5) * s;
      pos.y += (Math.random() - 0.5) * s;
      pos.z += (Math.random() - 0.5) * s;
    }
    camera.position.copy(pos);
    camera.lookAt(target.current);
    R.camPos.copy(pos);
  }, -1);
  return null;
}
