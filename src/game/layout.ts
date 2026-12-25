/** layout.ts —— 同福客栈四区空间尺寸（米），X 东西、Z 南北，镜头默认朝 -Z（北）看 */

export const HALL = { x0: -11, x1: 11, z0: -8, z1: 8, h: 6.4 };
export const GALLERY = { y: 3.2, zFront: -5.6, thick: 0.25 };
export const ROOF = { eave: 6.4, ridge: 8.7, overhang: 1.1 };
export const STREET = { x0: 11, x1: 28, z0: -22, z1: 22 };
export const YARD = { x0: -11, x1: 11, z0: -22, z1: -8 };
export const KITCHEN = { x0: -17, x1: -11, z0: -8, z1: -1 };

export const DOOR_EAST = { z0: -2.6, z1: 2.6, h: 3.1 };
export const DOOR_YARD = { x0: -8.6, x1: -6.4, h: 2.5 };
export const DOOR_KITCHEN = { z0: -5.3, z1: -3.5, h: 2.5 };
export const YARD_GATE = { z0: -17.5, z1: -14.0 };

/** 后院上房木梯（触发区） */
export const LADDER = { x: 6, z: -9.75, w: 1.1, top: 6.9 };
/** 柴房（屋面可站立，白展堂二段跳跳板） */
export const SHED = { x0: -4.2, x1: 1.2, z0: -11.6, z1: -8, hHigh: 4.0, hLow: 3.0 };
export const WOODPILE = { x0: -3.6, x1: 0.6, z0: -13.3, z1: -12.0, h: 1.25 };

/** 楼梯：一跑向北上到平台，二跑向西上到二楼回廊 */
export const STAIR1 = { x0: 8.1, x1: 9.5, zStart: -0.9, zEnd: -4.3, y0: 0, y1: 1.6 };
export const LANDING = { x0: 8.1, x1: 9.5, z0: -5.6, z1: -4.3, y: 1.6 };
export const STAIR2 = { xStart: 8.1, xEnd: 4.9, z0: -5.6, z1: -4.3, y0: 1.6, y1: 3.2 };

export const COUNTER = { x: -7.6, z0: -2.6, z1: 3.6, h: 1.1, depth: 0.7 };
export const TONG_POS: [number, number, number] = [-9.3, 0, 0.6];
export const KITCHEN_DOOR_POS: [number, number, number] = [-11, 1.2, -4.4];

export const RIDGE_YUANBAO_X = [-8, -4, 0, 4, 8];

/** 敌人入场点：门外大街 */
export const ENEMY_SPAWN: [number, number, number] = [21, 0, 0];

export const inHallXZ = (x: number, z: number) => x > HALL.x0 && x < HALL.x1 && z > HALL.z0 && z < HALL.z1;
export const roofHeightAt = (z: number) => {
  const half = HALL.z1 + ROOF.overhang;
  const t = Math.min(1, Math.abs(z) / half);
  return ROOF.ridge + (ROOF.eave - 0.25 - ROOF.ridge) * t;
};
