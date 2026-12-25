/**
 * models.config.ts —— .glb 模型热替换口
 *
 * 所有角色与核心道具都通过 <ModelSlot id="..."> 统一挂载：
 *   - 默认 enabled: false，直接使用内置程序化国风模型（不发网络请求，避免控制台刷 404）；
 *   - 若将自定义 .glb 放入 public/assets/custom/<file> 并将对应槽位改为 enabled: true，
 *     则自动校验魔数并加载替换程序化模型，加载失败时仍静默回退到程序化模型。
 *
 * 字段说明：
 *   file      放在 public/assets/custom/ 下的文件名
 *   enabled   是否启用自定义 .glb（默认 false，防止缺失文件产生 404）
 *   scale     统一缩放（程序化角色约 1.62m 高，按需调整）
 *   yOffset   脚底对齐偏移（米）
 *   rotationY 朝向修正（弧度；程序化模型面朝 +Z）
 *   animation 可选：glb 内的待机动画名（存在则自动循环播放）
 */
export interface ModelEntry {
  file: string;
  label: string;
  enabled?: boolean;
  scale: number;
  yOffset: number;
  rotationY: number;
  animation?: string;
}

export const MODELS = {
  bai: { file: 'baizhantang.glb', label: '白展堂', enabled: false, scale: 1, yOffset: 0, rotationY: 0, animation: 'Idle' },
  guo: { file: 'guofurong.glb', label: '郭芙蓉', enabled: false, scale: 1, yOffset: 0, rotationY: 0, animation: 'Idle' },
  lv: { file: 'lvxiucai.glb', label: '吕秀才', enabled: false, scale: 1, yOffset: 0, rotationY: 0, animation: 'Idle' },
  tong: { file: 'tongxiangyu.glb', label: '佟湘玉', enabled: false, scale: 1, yOffset: 0, rotationY: 0, animation: 'Idle' },
  ji: { file: 'jiwuming.glb', label: '姬无命', enabled: false, scale: 1, yOffset: 0, rotationY: 0, animation: 'Idle' },
  gongsun: { file: 'gongsunwulong.glb', label: '公孙乌龙', enabled: false, scale: 1.45, yOffset: 0, rotationY: 0, animation: 'Idle' },
  minion: { file: 'minion.glb', label: '黑衣喽啰', enabled: false, scale: 1, yOffset: 0, rotationY: 0, animation: 'Idle' },
  table: { file: 'table.glb', label: '八仙桌', enabled: false, scale: 1, yOffset: 0, rotationY: 0 },
  bench: { file: 'bench.glb', label: '长条凳', enabled: false, scale: 1, yOffset: 0, rotationY: 0 },
  jar: { file: 'jar.glb', label: '女儿红酒坛', enabled: false, scale: 1, yOffset: 0, rotationY: 0 },
  crate: { file: 'crate.glb', label: '木箱', enabled: false, scale: 1, yOffset: 0, rotationY: 0 },
  lantern: { file: 'lantern.glb', label: '红灯笼', enabled: false, scale: 1, yOffset: 0, rotationY: 0 },
} satisfies Record<string, ModelEntry>;

export type ModelId = keyof typeof MODELS;

export const customModelUrl = (id: ModelId) => `${import.meta.env.BASE_URL}assets/custom/${MODELS[id].file}`;
