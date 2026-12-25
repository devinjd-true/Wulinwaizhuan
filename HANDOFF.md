# 《武林外传：同福客栈屋顶拆家大作战》交接文档（HANDOFF）

> 云端 Remote Agent 全自动构建版本。本文件告诉你：项目怎么跑、做了哪些考据、自检发现了什么问题又怎么修的、素材从哪来、以后怎么换模型继续做。

---

## 1. 线上访问与云端 Live Preview

本项目全程在云端开发与运行，无需本地拉代码：

- **GitHub Pages 线上地址**：https://devinjd-true.github.io/Wulinwaizhuan/
  - 已配置 `.github/workflows/deploy.yml`：每次推送到 `main` 分支（或手动触发 `workflow_dispatch`）时，自动执行 `npm ci && npm run build` 并将 `dist/` 部署至 GitHub Pages。
  - `vite.config.ts` 已设置 `base: './'`，全部 PBR 贴图、HDRI 与自定义 `.glb` 均基于 `import.meta.env.BASE_URL` 拼接，子路径部署零 404。
- **云端 Live Preview**：在云端会话的 Preview 卡片中可直接打开实时试玩；开发调试时在云端工作区执行：
  - `npm run build` — TypeScript 校验 + 生产构建（当前零报错）
  - `npm run preview` — 启动生产静态预览服务（默认端口 `4173`）
  - `npm run smoke` — Playwright 无头实机冒烟测试（检测运行时错误与资源 404）
  - `npm run snapshot` — Playwright 固定机位视觉截图自检
  - `npm run fetch-assets` — 重新从 Poly Haven 拉取 CC0 PBR 贴图与 HDRI（已入库，一般无需重跑）

> 首次在 GitHub 仓库开启 Pages 时，请确认仓库 `Settings → Pages → Source` 设为 **GitHub Actions**（工作流已自动适配）。

### 操作

| 按键 | 功能 |
| --- | --- |
| `W A S D` | 相对镜头 8 方向移动 |
| `Space` | 跳跃（白展堂可二段跳） |
| `Shift` / 鼠标右键 | 翻滚闪避（0.35s 无敌帧 + 残影） |
| 鼠标左键 | 三段连招（空中按 = 下劈 AoE；吕秀才为文字弹） |
| `E` | 绝招：葵花点穴手 / 排山倒海 / 子曾经曰过 |
| `1 / 2 / 3` | 切换白展堂 / 郭芙蓉 / 吕秀才（独立血条，后台 2HP/s 回血） |
| `V` | 第三人称追尾 ⇄ 斜 45° 俯视 |
| `M` | 静音 |
| 单击画面 | 锁定鼠标（Pointer Lock），`Esc` 释放；未锁定时按住拖拽也能转镜头（适配触控板） |

---

## 2. 电视剧考据要点（详见 [docs/art-reference.md](docs/art-reference.md)）

- 大堂：**米白石灰墙 + 深灰褐木框架**、灰方砖地、风化浅灰褐八仙桌配长条凳、左侧深木 L 型柜台（红菱形斗方）+ 满墙红布封口酒坛与青花瓶、成排红底菜牌 + 黄底价目板、后侧深木转角楼梯通二楼回廊、通后院 / 厨房的过道挂**蓝色布门帘**（剧中没有门）。
- 门脸：黑漆金字“同福客栈”横匾、红灯笼、“酒”字幌子、糊纸木格大门全敞、青砖墙裙、公告墙（通缉姬无命）。对面是**怡红楼**，镇上还有**白马书院**。
- 后院：青砖院墙、水井辘轳、石磨、柴堆、柴房、秀才 / 大嘴偏房、上房木梯；屋顶为青灰筒瓦两坡顶，瓦脊是剧中经典谈心位。
- 服化道：白展堂灰褐跑堂短打 + 白内领 + 肩搭白毛巾 + 束发；郭芙蓉绯红劲装浅色滚边 + 双髻；吕秀才浅青灰蓝直裰 + 书生巾 + 题字折扇；佟湘玉酒红 / 绛紫绣花大襟 + 发簪珠钗；姬无命黑衣乱发双短刃暗紫煞气；公孙乌龙 1.45x 白发长须玄黑长袍暗红掌风。
- 文字说明：门联“生意兴隆通四海 / 财源茂盛达三江”为传统商铺联（积木还原图可见“…达三江”）；**大堂中堂两侧的对联“同舟共济迎来客 / 福气盈门聚宝财”为游戏原创**（剧中原文未能从公开资料确认）。

---

## 3. 视觉自检记录

自检方式：`npm run build` → `npm run snapshot`（Playwright + Chromium SwiftShader 软件渲染，1600×900，固定机位 `?shot=hall|facade|roof|heroes|yard` + 实机 `title/play/play_iso`）→ 逐张对照 `docs/art-reference.md` 的剧照要点 → 修复 → 重新构建截图。另有 `node scripts/smoke.mjs` 冒烟测试：开张 → 移动 / 连招 / 翻滚 / 二段跳 / 三人切换 + 三大绝招 → 调试钩子速通两阶段 Boss → 检查结算卡 + 运行时报错。

| 轮次 | 发现的问题 | 修复 |
| --- | --- | --- |
| 0 | 截图全白（4KB 空图）：`useRapier must be used within <Physics />` 页面崩溃 | `CameraRig`（防穿墙射线需要物理世界）移入 `<Physics>` |
| 0 | 控制台 `THREE.Material: parameter 'map' / 'emissive' has value of undefined` 刷屏 | Toon / flat 材质改为仅在有值时才传入 `map` / `emissive` |
| 0 | Vite 打包警告 `Circular chunk: rapier -> r3f -> rapier` | `manualChunks` 把 `@react-three/rapier` 并入 r3f 包，`rapier` 包只放 WASM 物理核心 |
| 1 | **屋顶坡向反了**：两坡从正脊向外“上翘”成 V 形蝴蝶顶，山墙三角从瓦面下露出来（与剧中关中硬山两坡顶不符），碰撞体同样反向 | 两坡瓦面与碰撞体旋转符号取反 → 正脊最高、檐口下垂的标准两坡顶；山墙、木梯落点、瓦脊元宝均与之吻合 |
| 1 | **开局家具自己碎**：大堂截图里长条凳全碎、完好度 88%，满屏“完好度 -2%” | 原因是卡顿帧（`timeStep="vary"` 单步最长 0.5s）下的速度骤变误判为撞击。改为只有被招式 / 掌风**击飞**（`flungT` 2.5s 内）的家具才会撞碎或砸 Boss，且仅在稳定帧判定 → 开局完好度稳定 100% |
| 1 | 天空偏灰紫阴天，不是剧中暖金黄昏；墙灰贴图大块霉斑过重 | HDRI 只负责环境光照，背景换成暖金渐变天穹 + 夕阳光晕（`WarmSky`），雾色同步调暖；`white_rough_plaster` 运行时压缩明暗对比并着米白色，接近剧中刷白旧灰墙 |
| 1 | 大堂内（屋顶淡出后）偏灰暗，缺“烟火气” | 大堂三盏大红灯笼点光源强度 9/7 → 15/13 |
| 2 | 实机截图镜头在南墙外时，南墙以 8% 透明度叠加多层，形成一层灰雾 | 镜头在墙外时南墙整面隐藏（屋顶仍按 Roof Cutaway 规则淡出 / 上房立即恢复） |
| 2 | 机位截图里切人光柱残留 | 自检机位模式下不播放切人光柱 |
| 3 | 人物塑料反光重、圆球头+直筒肢体、厚黑描边、姬无命紫块圆柱与白展堂白色胶囊残影显廉价 | 重构 `Rig.tsx` / `materials.ts` / `canvasArt.ts` / `Effects.tsx`：改为 3.4 头身微收下颌雕刻脸型 + 哑光布料织纹/暗纹材质（`roughness 0.88~0.95`）+ 柔和暖色边缘光 + 接地接触阴影；删除紫块圆柱与胶囊残影，改为脚底旋转气环 + 柔光上升粒子 + 水墨丝带残影 + 飞刀拖尾 |
| 3 | 精修首拍发现衣摆浮点负值 `NaN`、新发冠 360° 盖脸、灯笼「福/酒」镜像、东墙窗纸缩进墙内被遮挡 | 钳制衣摆 `t >= 0` 归零 NaN；改为开脸额头发际线发冠并抬高分缕刘海；翻转灯笼横向 UV；外移窗纸并保留 3D 凸出木棂条；重拍 `closeup/bosses/hall/pause/facade` 全数通过且控制台零报错 |
| 3 | 新增暂停系统与场景细节精修 | 接入 `P` / `Esc` / 右上角按钮暂停（冻结物理、AI、冷却、计时并压低 BGM）与国风宣纸暂停菜单；重做竹骨红绸灯笼、立柱架空楼梯与下方酒坛/木箱/扫帚杂物、八仙桌全套联动餐具、大堂接触暗部 AO 与暖光微尘、门外七侠镇巷口牌坊与远景屋脊远山 |

对照结论（修复后）：近景特写下人物五官清晰生动、布料呈哑光粗布/暗纹丝绸质感（仅发簪/带扣/兵器呈金属反光）、接地阴影自然；大堂竹骨灯笼、架空楼梯杂物、3D 凸棂暖光窗、八仙桌餐具、接触暗部与微尘层次丰富；暂停菜单样式统一；零控制台报错与零 HTTP 404。

---

## 4. 素材清单（全部 CC0，已提交到仓库）

| 槽位 | 用途 | 来源 |
| --- | --- | --- |
| `stone_*` | 古旧青石板 / 大堂方砖 / 街面 | Poly Haven [large_grey_tiles](https://polyhaven.com/a/large_grey_tiles) |
| `wood_*` | 深褐明式旧木（梁柱 / 桌椅 / 楼梯） | Poly Haven [weathered_brown_planks](https://polyhaven.com/a/weathered_brown_planks) |
| `roof_*` | 青灰筒瓦（运行时去饱和 + 青灰着色） | Poly Haven [roof_09](https://polyhaven.com/a/roof_09) |
| `plaster_*` | 关中米白旧灰墙 | Poly Haven [white_rough_plaster](https://polyhaven.com/a/white_rough_plaster) |
| `sky_dusk_1k.hdr` | 暖金黄昏 HDRI（纯天空，无现代建筑） | Poly Haven [belfast_sunset_puresky](https://polyhaven.com/a/belfast_sunset_puresky) |

- 每套贴图 1k：`diff`（漫反射）+ `nor`（法线 GL）+ `rough`（粗糙度），见 `public/assets/textures/manifest.json`。
- 牌匾、对联、菜牌、价目板、通缉令、酒旗、折扇、古文字弹、五官表情全部由 **Canvas 程序化绘制**（`src/game/canvasArt.ts`），无外部图片。
- 角色、家具、灯笼、酒坛全部是**程序化国风模型**（`src/characters/Rig.tsx`、`src/scene/*`），没有使用任何欧美中世纪 / KayKit 资产。
- 音效与 BGM 全部由 **Web Audio API 实时合成**（`src/game/audio.ts`），无音频文件。
- 开发期间抓取的剧照参考图（`.tmp-refs/`）和自检截图（`.tmp-shots/`）**已删除且被 .gitignore 排除**，仓库不含任何版权图片。

---

## 5. `.glb` 模型热替换（`src/assets/models.config.ts`）

所有角色和核心道具都通过 `<ModelSlot id="...">` 统一挂载：

1. 把同名文件放进 `public/assets/custom/`，并在 `src/assets/models.config.ts` 将对应条目的 `enabled` 设为 `true`，刷新页面即可替换程序化模型（默认全部为 `enabled: false`，线上启动不发 `.glb` 请求、零 404）：

   | id | 文件名 | 说明 |
   | --- | --- | --- |
   | bai / guo / lv | `baizhantang.glb` / `guofurong.glb` / `lvxiucai.glb` | 三位可操控英雄 |
   | tong | `tongxiangyu.glb` | 柜台后的佟掌柜 |
   | ji / gongsun / minion | `jiwuming.glb` / `gongsunwulong.glb` / `minion.glb` | Boss 与喽啰 |
   | table / bench / jar / crate | `table.glb` / `bench.glb` / `jar.glb` / `crate.glb` | 可破坏家具（碰撞体仍用内置尺寸） |
   | lantern | `lantern.glb` | 预留 |

2. 在 `MODELS` 里调 `scale`（程序化角色约 1.6m 高）、`yOffset`（脚底对齐）、`rotationY`（程序化模型面朝 +Z）、`animation`（glb 内待机动画名，自动循环）。
3. 启用后加载器会先用 Range 请求校验 `glTF` 魔数，文件不存在 / 损坏时静默回退到程序化模型，不会白屏。
4. 自定义角色目前只播放一个循环动画；若要接战斗动作，在 `ModelSlot.tsx` 的 `Gltf` 里按 `R.playerAnim.state` 切换 `actions` 即可。

---

## 6. 代码结构速览

```
src/
  App.tsx                 画布 / 物理世界 / HUD 组装；?shot=hall|facade|roof|heroes|yard 自检机位
  game/runtime.ts         每帧可变的世界状态 R（不走 React，避免重渲染）
  game/store.ts           HUD 用 zustand（Director 以 10Hz 同步）
  game/Player.tsx         Rapier 角色控制器、二段跳、翻滚、三段连招、下劈、三大绝招、爬梯、切人
  game/Enemies.tsx        喽啰 / 姬无命 / 公孙乌龙 AI（门洞 & 楼梯路点导航、红圈红线预警、上房伏击）
  game/combat.ts          伤害、顿帧、震屏、投射物、铜钱磁吸、鸡腿回血、女儿红加速区、佟湘玉吐槽
  game/Director.tsx       关卡流程、鸡腿投放、结算评级、佟湘玉 NPC、全家福机位
  game/CameraRig.tsx      弹簧臂相机（俯仰 10°–65°、防穿墙、V 切换）
  game/Effects.tsx        粒子 / 刀光 / 气浪 / 残影 / 光柱 / 预警 / 投射物 / 拾取物 / 飘字
  game/audio.ts           Web Audio 合成音效与锣鼓 BGM
  game/canvasArt.ts       牌匾、对联、菜牌、表情等 Canvas 贴图
  game/materials.ts       PBR / Toon（三渲二 + 暖金轮廓光）材质
  game/layout.ts          四区尺寸常量（改布局从这里开始）
  characters/Rig.tsx      多关节程序化角色 + 全部动作姿态
  characters/specs.ts     角色服化道配色规格
  scene/Inn.tsx           同福客栈本体（大堂 / 柜台 / 楼梯 / 回廊 / 厨房 / 门脸 / 屋顶 Cutaway）
  scene/Outdoors.tsx      七侠镇大街、对街店铺、后院、空气墙
  scene/Props.tsx         可破坏物理家具
  scene/World.tsx         HDRI、黄昏主光、雾、Bloom + ACES
  ui/HUD.tsx              标题页、完好度、弹幕、Boss 条、英雄卡、结算账本
scripts/
  fetch-assets.mjs        Poly Haven 免 Key 拉取（15s 超时、失败自动换候选）
  snapshot.mjs            Playwright 自检截图
```

---

## 7. 玩法数值速查（方便续做调平衡）

- 英雄：白展堂 HP100 / 速度 7.2 / E 冷却 8s；郭芙蓉 HP120 / 6.2 / 10s；吕秀才 HP90 / 5.7 / 12s。
- 连招伤害 30 / 35 / 55（郭芙蓉 ×1.1），40ms 顿帧，第三段重击 70ms；下劈 45 AoE。
- 葵花点穴手：13m 内锁定突进，定身 2.5s + 双倍易伤，**可打断 Boss 红圈 / 红线蓄力**。
- 排山倒海：120° × 9.5m 扇形，120 伤害 + 巨额物理冲量，飞出去的桌椅撞 Boss 造成 `速度×4`（≤70）“破防”伤害。
- 子曾经曰过：2.6s 古文阵连发文字弹，每发 +9 哲学宕机，满 100 → Boss 抱头眩晕 3s 并自扣 12% 最大生命。
- 姬无命 HP1200：拔刀冲刺（红线 0.8s）、五连扇形飞刀（红扇形 0.7s）、近身斩；半血轻功上房伏击，地面打他只有 30% 伤害，需从后院木梯 / 白展堂二段跳（柴堆 → 柴房 → 屋顶）上房。
- 公孙乌龙 HP2000：隔空掌风（红线 1.0s，沿途轰飞家具）、近身掌、**超大红圈 2s 蓄力拆家震地波**（在大堂里放会额外 -4% 完好度）；玩家在屋顶待 6s 以上他也会跳上来。
- 家具价值：八仙桌 6%、长条凳 / 酒坛 / 木箱 2%（只有在大堂内碎掉才扣完好度——把 Boss 引到门外大街打！）。
- 评级：胜利且完好度 ≥80 → S「关中大侠」，≥55 → A「七侠镇好汉」，其余 B「拆迁办编外人员」；失败 C「关门大吉」。

---

## 8. 已知限制 / 续做建议

- **验证环境**：云端只有 SwiftShader 软件渲染（约 2–5 FPS），手感 / 帧率请在 Mac 真机浏览器上再确认；Rapier WASM 包约 2MB（gzip 后约 0.8MB），首次加载会稍慢。
- **模型**：全部角色 / 家具是程序化多关节模型（没有外部 glb），想要更精细的外观可按第 5 节放入同名 `.glb` 热替换；自定义 glb 目前只循环一个待机动画。
- **敌人寻路**：基于门洞 / 楼梯的路点图（大街 ↔ 大堂 ↔ 后院 / 厨房 / 二楼），复杂地形下偶尔会贴墙绕路；需要更强可换 navmesh（如 `recast-navigation`）。
- **物理步长**：`<Physics timeStep="vary">`，让角色控制器每帧只移动一次（120Hz ProMotion 屏也不会减速）；极端卡顿帧下家具可能轻微穿插，但已不会误判碎裂。
- **调试**：`?shot=hall|facade|roof|heroes|yard` 是自检机位；控制台 `window.__wulin` 暴露运行时状态 `R`、HUD store 与 `damageEnemy`（冒烟测试用）。
- **续做建议**：① 接入真实骨骼动画（Mixamo 重定向到国风 glb）；② 增加李大嘴 / 莫小贝 / 燕小六 NPC 与对应彩蛋；③ 更多关卡（钱掌柜、衡山派）；④ 手柄 / 触屏适配；⑤ 本地存档最佳评级。
