/** HUD.tsx —— 标题页、加载进度、客栈完好度、佟湘玉小剧场弹幕、Boss 血条与哲学宕机条、英雄卡、连击、横幅、账本风结算卡 */
import { useEffect, useMemo, useState } from 'react';
import { useProgress } from '@react-three/drei';
import { useHud } from '../game/store';
import { R, heroOrder, type HeroId } from '../game/runtime';
import { startGame, setGamePaused } from '../game/Director';
import { unlockAudio, setMuted } from '../game/audio';
import { consume } from '../game/input';
import { portraitDataUrl } from '../game/canvasArt';
import { HERO_COLORS } from '../characters/specs';

const HERO_NAME: Record<HeroId, string> = { bai: '白展堂', guo: '郭芙蓉', lv: '吕秀才' };
const HERO_ULT: Record<HeroId, string> = { bai: '葵花点穴手', guo: '排山倒海', lv: '子曾经曰过' };
const HERO_TIP: Record<HeroId, string> = { bai: '二段跳 · 突进定身 · 打断红圈', guo: '超大扇形气浪 · 轰飞桌椅砸 Boss', lv: '远程文字弹 · 叠满哲学宕机' };

function requestLock() {
  const c = document.querySelector('canvas');
  c?.requestPointerLock?.();
}

function useLoadProgress() {
  const physicsReady = useHud((s) => s.physicsReady);
  const { active, progress, loaded, total } = useProgress();
  const [settled, setSettled] = useState(false);

  // 合并 Rapier WASM 初始化（前 45%）与 PBR 贴图 / HDRI 加载进度（后 55%）
  const texPct = total > 0 ? Math.min(100, progress) : physicsReady && !active ? 100 : 0;
  const pct = Math.min(100, Math.round((physicsReady ? 45 : 18) + texPct * 0.55));
  const allReady = physicsReady && (!active || progress >= 100);

  useEffect(() => {
    if (allReady) {
      const t = setTimeout(() => setSettled(true), 220);
      return () => clearTimeout(t);
    }
  }, [allReady]);

  // 兜底超时：即使某个外部环境拦截了个别资源，也在物理就绪后放行
  useEffect(() => {
    if (!physicsReady) return;
    const t = setTimeout(() => setSettled(true), 5000);
    return () => clearTimeout(t);
  }, [physicsReady]);

  const statusText = !physicsReady
    ? '正在加载 Rapier 物理引擎（WASM）…'
    : !allReady
      ? `正在铺设同福客栈青石板与明式木构贴图（${loaded}/${Math.max(total, loaded)}）…`
      : '客栈一切就绪，随时开张！';

  return { physicsReady, allReady, settled, pct, statusText };
}

function LoadingOverlay({ pct, statusText }: { pct: number; statusText: string }) {
  return (
    <div className="pointer-events-auto absolute inset-0 z-50 flex items-center justify-center bg-gradient-to-b from-[#1e1510]/95 via-[#2a1d15]/92 to-[#140e0a]/96">
      <div className="paper-card w-[min(520px,90vw)] px-10 py-8 text-center text-ink">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded border-2 border-cinnabar font-kai text-2xl text-cinnabar">同福</div>
        <h2 className="font-kai text-4xl tracking-[0.18em] text-cinnabar">武林外传</h2>
        <p className="mt-1 font-kai text-lg tracking-widest text-ink/80">同福客栈屋顶拆家大作战</p>
        <div className="mt-6">
          <div className="mb-1.5 flex items-center justify-between text-xs text-ink/75">
            <span>{statusText}</span>
            <span className="font-kai text-sm font-bold text-cinnabar">{pct}%</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-ink/15 p-[2px]">
            <div className="h-full rounded-full bg-gradient-to-r from-cinnabar to-[#e5a93c] transition-[width] duration-200" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <p className="mt-4 text-xs text-ink/60">首次加载包含 3D 物理核心与高清 PBR 材质，请稍候片刻</p>
      </div>
    </div>
  );
}

function Title({ loadingTex, pct, statusText }: { loadingTex: boolean; pct: number; statusText: string }) {
  const start = () => {
    unlockAudio();
    startGame();
    requestLock();
  };
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-gradient-to-b from-black/55 via-black/30 to-black/70">
      <div className="paper-card w-[min(860px,92vw)] px-10 py-8 text-ink">
        <div className="flex items-end justify-between gap-6">
          <div>
            <h1 className="font-kai text-[88px] leading-none tracking-[0.12em] text-cinnabar drop-shadow-[2px_3px_0_rgba(0,0,0,0.25)]">武林外传</h1>
            <p className="mt-3 font-kai text-3xl tracking-widest text-ink/90">同福客栈屋顶拆家大作战</p>
          </div>
          <div className="seal">同福</div>
        </div>
        <div className="mt-6 grid grid-cols-3 gap-4">
          {heroOrder.map((id, i) => (
            <div key={id} className="rounded-md border border-ink/20 bg-white/40 p-3">
              <div className="flex items-center gap-3">
                <img src={portraitDataUrl(HERO_COLORS[id], HERO_NAME[id][0])} className="h-12 w-12 rounded-full border-2 border-ink/40" alt="" />
                <div>
                  <div className="font-kai text-xl">
                    [{i + 1}] {HERO_NAME[id]}
                  </div>
                  <div className="text-xs text-ink/70">E · {HERO_ULT[id]}</div>
                </div>
              </div>
              <div className="mt-2 text-xs text-ink/75">{HERO_TIP[id]}</div>
            </div>
          ))}
        </div>
        <div className="mt-5 grid grid-cols-2 gap-x-8 gap-y-1 text-sm text-ink/85">
          <div>WASD 移动（相对镜头） · Space 跳跃</div>
          <div>左键 三段连招（空中=下劈） · E 绝招</div>
          <div>Shift / 右键 翻滚闪避（无敌帧）</div>
          <div>1 / 2 / 3 切换英雄 · V 切换视角</div>
          <div>点击画面锁定鼠标 · Esc 释放 · 也可拖拽转镜头</div>
          <div>M 静音 · 后院木梯 / 白展堂二段跳可上屋顶</div>
        </div>
        <p className="mt-4 text-sm text-cinnabar/90">掌柜的提醒：大堂里的八仙桌、长条凳、女儿红都是钱！把 Boss 引到门外大街打，保住“客栈完好度”冲 S 级“关中大侠”。</p>
        {loadingTex && (
          <div className="mt-4 rounded border border-ink/15 bg-white/50 px-4 py-2">
            <div className="flex items-center justify-between text-xs text-ink/75">
              <span>{statusText}</span>
              <span className="font-kai font-bold text-cinnabar">{pct}%</span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-ink/15">
              <div className="h-full rounded-full bg-gradient-to-r from-cinnabar to-[#e5a93c] transition-[width] duration-200" style={{ width: `${pct}%` }} />
            </div>
          </div>
        )}
        <div className="mt-6 flex justify-center">
          <button onClick={start} className="btn-red">
            开 张 迎 客
          </button>
        </div>
      </div>
    </div>
  );
}

function Bar({ v, max, color, h = 8 }: { v: number; max: number; color: string; h?: number }) {
  const k = Math.max(0, Math.min(1, v / max));
  return (
    <div className="w-full overflow-hidden rounded-sm bg-black/50" style={{ height: h }}>
      <div className="h-full transition-[width] duration-150" style={{ width: `${k * 100}%`, background: color }} />
    </div>
  );
}

function TopLeft() {
  const integrity = useHud((s) => s.integrity);
  const coins = useHud((s) => s.coins);
  const danmaku = useHud((s) => s.danmaku);
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 500);
    return () => clearInterval(t);
  }, []);
  const col = integrity > 70 ? '#e8b84a' : integrity > 40 ? '#e07a2a' : '#d02a20';
  const now = performance.now();
  const tong = useMemo(() => portraitDataUrl('#7a2a3a', '佟'), []);
  return (
    <div className="absolute left-4 top-4 z-10 w-[312px] select-none">
      <div className="hud-panel px-3.5 py-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-kai text-base text-paper">同福客栈完好度（{integrity}%）</span>
          <span className="font-kai text-sm text-gold">铜钱 {coins}</span>
        </div>
        <div className="mt-1.5">
          <Bar v={integrity} max={100} color={`linear-gradient(90deg, ${col}, #fff1b8)`} h={10} />
        </div>
      </div>
      <div className="mt-2 space-y-1.5">
        {danmaku
          .filter((d) => now - d.at < 7000)
          .map((d) => (
            <div key={d.id} className="danmaku flex items-start gap-2">
              <img src={tong} className="mt-0.5 h-7 w-7 rounded-full border border-gold/60" alt="" />
              <div>
                <span className="font-kai text-gold">{d.who}：</span>
                <span className="text-paper">{d.text}</span>
              </div>
            </div>
          ))}
      </div>
    </div>
  );
}

function BossBar() {
  const boss = useHud((s) => s.boss);
  const minions = useHud((s) => s.minions);
  const stage = useHud((s) => s.stage);
  if (!boss) return null;
  return (
    <div className="absolute left-1/2 top-4 z-10 w-[min(540px,42vw)] -translate-x-1/2 select-none">
      <div className="flex items-baseline justify-between px-1">
        <span className="font-kai text-2xl text-paper drop-shadow">
          {stage === 'stage1' ? '第一回 · ' : '第二回 · '}
          {boss.name}
          {boss.stunned && <span className="ml-2 text-base text-gold">【破绽】</span>}
        </span>
        <span className="text-sm text-paper/80">
          {Math.ceil(boss.hp)} / {boss.maxHp}
          {minions > 0 && ` · 喽啰 ×${minions}`}
        </span>
      </div>
      <div className="hud-panel p-1">
        <Bar v={boss.hp} max={boss.maxHp} color="linear-gradient(90deg,#7a0d0d,#d23a2a,#ff8a5a)" h={14} />
      </div>
      <div className="mt-1 flex items-center gap-2 px-1">
        <span className="whitespace-nowrap font-kai text-sm text-gold">哲学宕机</span>
        <Bar v={boss.philosophy} max={100} color="linear-gradient(90deg,#c9a23a,#ffe9a0)" h={6} />
      </div>
    </div>
  );
}

function HeroCards() {
  const heroes = useHud((s) => s.heroes);
  const active = useHud((s) => s.active);
  const portraits = useMemo(() => Object.fromEntries(heroOrder.map((id) => [id, portraitDataUrl(HERO_COLORS[id], HERO_NAME[id][0])])), []);
  return (
    <div className="absolute bottom-5 left-4 z-10 flex select-none gap-3">
      {heroOrder.map((id, i) => {
        const h = heroes[id];
        const on = id === active;
        const dead = h.hp <= 0;
        const cdK = h.cd / h.cdMax;
        return (
          <div key={id} className={`hud-panel relative w-[168px] px-3 py-2 transition-all ${on ? 'ring-2 ring-gold -translate-y-1' : 'opacity-75'} ${dead ? 'grayscale' : ''}`}>
            <div className="flex items-center gap-2">
              <img src={portraits[id]} className="h-10 w-10 rounded-full border-2" style={{ borderColor: HERO_COLORS[id] }} alt="" />
              <div className="flex-1">
                <div className="font-kai text-base text-paper">
                  <span className="mr-1 text-gold">{i + 1}</span>
                  {HERO_NAME[id]}
                </div>
                <Bar v={h.hp} max={h.maxHp} color={dead ? '#555' : 'linear-gradient(90deg,#3a9a4a,#a8e07a)'} h={7} />
              </div>
            </div>
            <div className="mt-1.5 flex items-center justify-between text-xs">
              <span className="font-kai text-paper/85">E · {HERO_ULT[id]}</span>
              <span className={cdK > 0 ? 'text-paper/60' : 'font-bold text-gold'}>{cdK > 0 ? `${h.cd.toFixed(1)}s` : '就绪'}</span>
            </div>
            {cdK > 0 && <div className="absolute bottom-0 left-0 h-[3px] bg-gold/70" style={{ width: `${(1 - cdK) * 100}%` }} />}
          </div>
        );
      })}
    </div>
  );
}

function Combo() {
  const combo = useHud((s) => s.combo);
  if (combo < 3) return null;
  return (
    <div className="absolute right-10 top-[38%] z-10 select-none text-right">
      <div className="font-kai text-6xl text-gold drop-shadow-[2px_2px_0_#7a1a10]">{combo}</div>
      <div className="font-kai text-xl text-paper">连 击</div>
    </div>
  );
}

function Hints() {
  const camMode = useHud((s) => s.camMode);
  const locked = useHud((s) => s.locked);
  const muted = useHud((s) => s.muted);
  const paused = useHud((s) => s.paused);
  return (
    <>
      <div className="absolute bottom-5 right-4 z-10 select-none text-right text-xs leading-5 text-paper/80 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
        <div>WASD 移动 · Space 跳 · Shift/右键 翻滚 · P/Esc 暂停</div>
        <div>左键 连招 · E 绝招 · 1/2/3 切人</div>
        <div>
          V 视角：<span className="text-gold">{camMode === 'chase' ? '第三人称追尾' : '斜 45° 俯视'}</span> · M {muted ? '已静音' : '音效开'}
        </div>
      </div>
      {!locked && !paused && (
        <div className="pointer-events-none absolute bottom-24 left-1/2 z-10 -translate-x-1/2 rounded bg-black/45 px-4 py-1.5 text-sm text-paper/90">
          点击画面锁定鼠标（Esc 释放并暂停）· 也可按住拖拽旋转镜头
        </div>
      )}
    </>
  );
}

/** 右上角古风暂停按钮 */
function PauseButton() {
  const paused = useHud((s) => s.paused);
  const result = useHud((s) => s.result);
  if (result) return null;
  return (
    <button
      type="button"
      onClick={() => setGamePaused(!paused)}
      className="hud-panel pointer-events-auto absolute right-4 top-4 z-20 flex items-center gap-2 border border-gold/50 px-4 py-2 font-kai text-base text-paper transition hover:border-gold hover:bg-[#3a2618]/95 active:scale-95"
      title="暂停游戏（P / Esc）"
    >
      <span className="inline-block h-3 w-3 rounded-[2px] border border-gold/80 bg-cinnabar/85" />
      <span>{paused ? '继续' : '暂停'}</span>
      <span className="rounded bg-black/40 px-1.5 py-0.5 font-sans text-[11px] text-gold/90">P</span>
    </button>
  );
}

/** 暂停遮罩：宣纸 + 深木边框，提供继续 / 重开 / 视角 / 画质阴影 / 静音 / 完整操作说明 */
function PauseMenu() {
  const paused = useHud((s) => s.paused);
  const result = useHud((s) => s.result);
  const camMode = useHud((s) => s.camMode);
  const shadows = useHud((s) => s.shadows);
  const highQuality = useHud((s) => s.highQuality);
  const muted = useHud((s) => s.muted);
  const set = useHud((s) => s.set);

  if (!paused || result) return null;

  const resume = () => {
    setGamePaused(false);
    requestLock();
  };
  const restart = () => {
    startGame();
    requestLock();
  };
  const toggleCam = () => {
    R.camMode = R.camMode === 'chase' ? 'iso' : 'chase';
    set({ camMode: R.camMode });
  };
  const toggleQuality = () => {
    const next = !highQuality;
    set({ highQuality: next, shadows: next });
  };
  const toggleShadows = () => set({ shadows: !shadows });
  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    set({ muted: next });
  };

  return (
    <div className="pointer-events-auto absolute inset-0 z-40 flex items-center justify-center bg-[#120b07]/70 backdrop-blur-[3px]">
      <div className="paper-card relative w-[min(640px,92vw)] border-[3px] border-[#4e3422] px-9 py-7 text-ink shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
        <div className="flex items-center justify-between border-b border-ink/20 pb-3">
          <div>
            <div className="font-kai text-xs tracking-[0.4em] text-ink/60">同 福 客 栈 · 暂 歇 片 刻</div>
            <h2 className="mt-1 font-kai text-4xl tracking-[0.2em] text-cinnabar">客栈打烊暂歇</h2>
          </div>
          <div className="seal">暂歇</div>
        </div>

        {/* 主操作按钮 */}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button type="button" onClick={resume} className="btn-red w-full py-2.5 text-xl">
            继 续 游 戏
          </button>
          <button
            type="button"
            onClick={restart}
            className="w-full rounded border-2 border-[#5b3b24] bg-[#3a2618] px-5 py-2.5 font-kai text-xl tracking-widest text-paper shadow transition hover:bg-[#4e3320]"
          >
            重 新 开 张
          </button>
        </div>

        {/* 快捷开关项 */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 text-sm">
          <button
            type="button"
            onClick={toggleCam}
            className="flex items-center justify-between rounded border border-ink/20 bg-white/55 px-3.5 py-2 transition hover:bg-white/80"
          >
            <span className="font-kai text-base text-ink/90">镜头视角</span>
            <span className="rounded bg-[#3a2618] px-2 py-0.5 text-xs text-gold">
              {camMode === 'chase' ? '第三人称追尾' : '斜 45° 俯视'}
            </span>
          </button>
          <button
            type="button"
            onClick={toggleMute}
            className="flex items-center justify-between rounded border border-ink/20 bg-white/55 px-3.5 py-2 transition hover:bg-white/80"
          >
            <span className="font-kai text-base text-ink/90">音效与锣鼓</span>
            <span className={`rounded px-2 py-0.5 text-xs ${muted ? 'bg-ink/20 text-ink/70' : 'bg-[#2f6b3a] text-paper'}`}>
              {muted ? '已静音' : '开启中'}
            </span>
          </button>
          <button
            type="button"
            onClick={toggleQuality}
            className="flex items-center justify-between rounded border border-ink/20 bg-white/55 px-3.5 py-2 transition hover:bg-white/80"
          >
            <span className="font-kai text-base text-ink/90">渲染画质</span>
            <span className={`rounded px-2 py-0.5 text-xs ${highQuality ? 'bg-[#8f2a1e] text-paper' : 'bg-ink/20 text-ink/80'}`}>
              {highQuality ? '精致（后期全开）' : '流畅（省电模式）'}
            </span>
          </button>
          <button
            type="button"
            onClick={toggleShadows}
            className="flex items-center justify-between rounded border border-ink/20 bg-white/55 px-3.5 py-2 transition hover:bg-white/80"
          >
            <span className="font-kai text-base text-ink/90">实时柔和阴影</span>
            <span className={`rounded px-2 py-0.5 text-xs ${shadows ? 'bg-[#2f6b3a] text-paper' : 'bg-ink/20 text-ink/70'}`}>
              {shadows ? '已开启' : '已关闭'}
            </span>
          </button>
        </div>

        {/* 完整操作说明 */}
        <div className="mt-4 rounded-md border border-ink/15 bg-[#efe3c8]/70 px-4 py-3 text-xs leading-6 text-ink/85">
          <div className="mb-1 font-kai text-sm font-bold text-cinnabar">完整键鼠操作</div>
          <div className="grid grid-cols-2 gap-x-6">
            <div><span className="font-bold text-ink">W / A / S / D</span>：相对镜头 8 方向移动</div>
            <div><span className="font-bold text-ink">Space</span>：跳跃（白展堂二段跳）</div>
            <div><span className="font-bold text-ink">Shift / 右键</span>：翻滚闪避（0.35s 无敌）</div>
            <div><span className="font-bold text-ink">鼠标左键</span>：三段连招（空中=下劈 AoE）</div>
            <div><span className="font-bold text-ink">E</span>：招牌绝招（点穴 / 排山倒海 / 子曰）</div>
            <div><span className="font-bold text-ink">1 / 2 / 3</span>：无缝切人（后台缓慢回血）</div>
            <div><span className="font-bold text-ink">V</span>：追尾 / 斜 45° 切换 · <span className="font-bold text-ink">M</span>：静音</div>
            <div><span className="font-bold text-ink">P / Esc</span>：暂停与继续 · 鼠标拖拽转镜头</div>
          </div>
        </div>
        <div className="mt-3 text-center text-xs text-ink/65">按 P / Esc 或点击「继续游戏」返回战局（暂停时物理与计时已完全冻结）</div>
      </div>
    </div>
  );
}

function Banner() {
  const banner = useHud((s) => s.banner);
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!banner) return;
    setShow(true);
    const t = setTimeout(() => setShow(false), 3600);
    return () => clearTimeout(t);
  }, [banner]);
  if (!banner || !show) return null;
  return (
    <div className="pointer-events-none absolute left-1/2 top-[22%] z-20 -translate-x-1/2 animate-[bannerIn_0.5s_ease-out] select-none text-center">
      <div className="banner-scroll px-14 py-4">
        <div className="font-kai text-5xl tracking-[0.2em] text-cinnabar">{banner.text}</div>
        {banner.sub && <div className="mt-2 font-kai text-lg text-ink/85">{banner.sub}</div>}
      </div>
    </div>
  );
}

function Result() {
  const result = useHud((s) => s.result);
  if (!result) return null;
  const restart = () => {
    startGame();
    requestLock();
  };
  const row = (k: string, v: string | number) => (
    <div className="flex justify-between border-b border-dashed border-ink/25 py-1.5">
      <span>{k}</span>
      <span className="font-bold">{v}</span>
    </div>
  );
  const silver = (result.coins / 100).toFixed(2);
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/55">
      <div className="paper-card relative w-[min(520px,92vw)] px-10 py-8 font-kai text-ink">
        <div className="text-center text-sm tracking-[0.4em] text-ink/70">同 福 客 栈 · 流 水 账</div>
        <div className="mt-2 text-center text-4xl tracking-widest">{result.win ? '打烊收工' : '关门歇业'}</div>
        <div className={`grade-stamp ${result.grade === 'S' ? 'text-cinnabar' : 'text-cinnabar/85'}`}>{result.grade}</div>
        <div className="mt-1 text-center text-xl text-cinnabar">「{result.title}」</div>
        <div className="mt-5 text-lg">
          {row('客栈完好度', `${result.integrity}%`)}
          {row('进账铜钱', `${result.coins} 文（约 ${silver} 两）`)}
          {row('砸坏家什', `${result.propsBroken} 件`)}
          {row('造成伤害', result.damageDealt)}
          {row('挨揍', result.damageTaken)}
          {row('最高连击', result.maxCombo)}
          {row('用时', `${Math.floor(result.time / 60)} 分 ${result.time % 60} 秒`)}
        </div>
        <div className="mt-3 text-center text-sm text-ink/70">
          {result.win ? (result.grade === 'S' ? '掌柜批注：桌椅俱全，今晚加菜！' : '掌柜批注：赢是赢了，赔偿从工钱里扣。') : '掌柜批注：额错了，额从一开始就不应该开这个客栈……'}
        </div>
        <div className="mt-6 flex justify-center">
          <button onClick={restart} className="btn-red">
            再 开 张（重开）
          </button>
        </div>
      </div>
    </div>
  );
}

export function HUD() {
  const started = useHud((s) => s.started);
  const muted = useHud((s) => s.muted);
  const set = useHud((s) => s.set);
  const load = useLoadProgress();
  // M 静音
  useEffect(() => {
    const t = setInterval(() => {
      if (consume('KeyM')) {
        const m = !useHud.getState().muted;
        setMuted(m);
        set({ muted: m });
      }
    }, 50);
    return () => clearInterval(t);
  }, [set]);
  void muted;
  const shot = R.debugShot;
  const showFullLoader = !shot && !load.physicsReady;
  const isPortraitShot = shot === 'heroes' || shot === 'closeup' || shot === 'bosses';
  return (
    <div className="pointer-events-none absolute inset-0 text-paper">
      <div id="floats" className="absolute inset-0 overflow-hidden" />
      {(started || shot) && !isPortraitShot && (
        <>
          <TopLeft />
          <BossBar />
          <PauseButton />
          <HeroCards />
          <Combo />
          <Hints />
        </>
      )}
      <Banner />
      <div className="pointer-events-auto">
        {showFullLoader && <LoadingOverlay pct={load.pct} statusText={load.statusText} />}
        {!showFullLoader && !started && !shot && <Title loadingTex={!load.settled} pct={load.pct} statusText={load.statusText} />}
        <PauseMenu />
        <Result />
      </div>
    </div>
  );
}
