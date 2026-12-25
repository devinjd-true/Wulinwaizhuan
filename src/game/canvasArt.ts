/** canvasArt.ts —— Canvas 绘制的高清牌匾 / 对联 / 菜牌 / 幌子 / 五官表情 / 古文字弹 */
import * as THREE from 'three';

export const KAI = '"Kaiti SC","STKaiti","KaiTi","楷体","Noto Serif CJK SC","Noto Sans CJK SC","Songti SC","SimSun",serif';

const cache = new Map<string, THREE.CanvasTexture>();

function make(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  cache.set(key, t);
  return t;
}

function grain(g: CanvasRenderingContext2D, w: number, h: number, alpha = 0.08, n = 1400) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,240,210'},${Math.random() * alpha})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1);
  }
}

/** 黑漆金字横匾：同福客栈 */
export function plaqueTex(text: string, o: { bg?: string; fg?: string; border?: string; w?: number; h?: number } = {}) {
  const W = o.w ?? 1536;
  const H = o.h ?? 420;
  return make(`plaque|${text}|${JSON.stringify(o)}`, W, H, (g) => {
    const bg = o.bg ?? '#17110c';
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    grain(g, W, H, 0.12, 3000);
    // 金边双框 + 回纹角
    g.strokeStyle = o.border ?? '#c99a3a';
    g.lineWidth = 22;
    g.strokeRect(14, 14, W - 28, H - 28);
    g.lineWidth = 5;
    g.strokeRect(46, 46, W - 92, H - 92);
    for (const [x, y] of [
      [46, 46],
      [W - 46, 46],
      [46, H - 46],
      [W - 46, H - 46],
    ]) {
      g.beginPath();
      g.arc(x, y, 18, 0, Math.PI * 2);
      g.fillStyle = o.border ?? '#c99a3a';
      g.fill();
    }
    const n = [...text].length;
    const size = Math.min((W - 180) / n, H * 0.62);
    g.font = `900 ${size}px ${KAI}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const step = (W - 200) / n;
    const fg = o.fg ?? '#e8c25a';
    [...text].forEach((ch, i) => {
      const x = 100 + step * (i + 0.5);
      g.fillStyle = 'rgba(0,0,0,0.6)';
      g.fillText(ch, x + 5, H / 2 + 7);
      const grd = g.createLinearGradient(0, H * 0.2, 0, H * 0.8);
      grd.addColorStop(0, '#fff1b8');
      grd.addColorStop(0.45, fg);
      grd.addColorStop(1, '#9c6d1e');
      g.fillStyle = grd;
      g.fillText(ch, x, H / 2);
    });
  });
}

/** 竖排红纸对联 / 黑字 */
export function coupletTex(text: string, o: { bg?: string; fg?: string } = {}) {
  const n = [...text].length;
  const W = 220;
  const H = 200 * n + 60;
  return make(`couplet|${text}|${JSON.stringify(o)}`, W, H, (g) => {
    g.fillStyle = o.bg ?? '#b3261e';
    g.fillRect(0, 0, W, H);
    grain(g, W, H, 0.1, 1500);
    g.strokeStyle = 'rgba(232,194,90,0.8)';
    g.lineWidth = 6;
    g.strokeRect(10, 10, W - 20, H - 20);
    g.font = `700 160px ${KAI}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = o.fg ?? '#140d08';
    [...text].forEach((ch, i) => g.fillText(ch, W / 2, 30 + 200 * (i + 0.5)));
  });
}

/** 红底木菜牌（剧中满墙一串串红色竖牌） */
export function menuTagTex(text: string) {
  const n = [...text].length;
  const W = 120;
  const H = 110 * n + 70;
  return make(`menu|${text}`, W, H, (g) => {
    g.fillStyle = '#a3221b';
    g.fillRect(0, 0, W, H);
    grain(g, W, H, 0.14, 500);
    g.fillStyle = '#5a1410';
    g.fillRect(0, 0, W, 16);
    g.fillRect(0, H - 16, W, 16);
    g.font = `700 92px ${KAI}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#f6e3b0';
    [...text].forEach((ch, i) => g.fillText(ch, W / 2, 35 + 110 * (i + 0.5)));
  });
}

/** 黄底红字价目板 */
export function priceBoardTex() {
  return make('priceboard', 900, 560, (g, W, H) => {
    g.fillStyle = '#d9a52b';
    g.fillRect(0, 0, W, H);
    grain(g, W, H, 0.12, 2500);
    g.strokeStyle = '#7a1d14';
    g.lineWidth = 14;
    g.strokeRect(12, 12, W - 24, H - 24);
    g.fillStyle = '#9b1c14';
    g.textAlign = 'center';
    g.font = `900 84px ${KAI}`;
    g.fillText('本店价目', W / 2, 110);
    g.font = `700 50px ${KAI}`;
    const rows = ['羊肉泡馍 八文', '油泼扯面 五文', '肉夹馍　 三文', '女儿红　 一两'];
    rows.forEach((r, i) => g.fillText(r, W / 2, 210 + i * 82));
  });
}

/** 菱形红斗方 */
export function doufangTex(ch = '福') {
  return make(`doufang|${ch}`, 400, 400, (g, W, H) => {
    g.translate(W / 2, H / 2);
    g.rotate(Math.PI / 4);
    g.fillStyle = '#c1271d';
    g.fillRect(-135, -135, 270, 270);
    g.strokeStyle = '#e8c25a';
    g.lineWidth = 6;
    g.strokeRect(-122, -122, 244, 244);
    g.rotate(-Math.PI / 4);
    g.font = `900 190px ${KAI}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#120a06';
    g.fillText(ch, 0, 8);
  });
}

/** “酒”字幌子：米白布 + 红牙边 */
export function wineFlagTex() {
  return make('wineflag', 360, 720, (g, W, H) => {
    g.fillStyle = '#efe4c8';
    g.fillRect(0, 0, W, H);
    grain(g, W, H, 0.1, 2000);
    g.fillStyle = '#b3261e';
    g.fillRect(0, 0, W, 34);
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.moveTo((i * W) / 6, H - 70);
      g.lineTo(((i + 0.5) * W) / 6, H);
      g.lineTo(((i + 1) * W) / 6, H - 70);
      g.fill();
    }
    g.fillRect(0, H - 80, W, 14);
    g.font = `900 270px ${KAI}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#16100b';
    g.fillText('酒', W / 2, H * 0.45);
  });
}

/** 中堂山水画（程序化水墨） */
export function paintingTex() {
  return make('painting', 512, 1024, (g, W, H) => {
    g.fillStyle = '#e9dcc0';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#5c4a32';
    g.fillRect(0, 0, W, 60);
    g.fillRect(0, H - 60, W, 60);
    g.fillStyle = '#efe6d2';
    g.fillRect(40, 90, W - 80, H - 180);
    for (let layer = 0; layer < 4; layer++) {
      const base = 380 + layer * 150;
      g.fillStyle = `rgba(30,30,30,${0.18 + layer * 0.15})`;
      g.beginPath();
      g.moveTo(40, base + 120);
      for (let x = 40; x <= W - 40; x += 16) {
        const y = base - Math.abs(Math.sin(x * 0.02 + layer * 2.1)) * (110 - layer * 15) - Math.random() * 14;
        g.lineTo(x, y);
      }
      g.lineTo(W - 40, base + 120);
      g.fill();
    }
    g.fillStyle = '#b3261e';
    g.fillRect(W - 120, 140, 46, 46);
    g.font = `700 54px ${KAI}`;
    g.fillStyle = '#1b130d';
    g.textAlign = 'center';
    ['关', '中', '烟', '雨'].forEach((c, i) => g.fillText(c, 100, 170 + i * 64));
  });
}

/** 糊纸木格窗（步步锦 + 暖黄透光纸纹），可当发光贴图 */
export function latticeTex() {
  return make('lattice', 512, 512, (g, W, H) => {
    const bg = g.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, W * 0.72);
    bg.addColorStop(0, '#faebc8');
    bg.addColorStop(0.65, '#f0dbb0');
    bg.addColorStop(1, '#d8be8e');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    // 宣纸细纤维感
    grain(g, W, H, 0.08, 2200);
    g.strokeStyle = 'rgba(130,90,45,0.12)';
    g.lineWidth = 1.5;
    for (let i = 0; i < 24; i++) {
      const y = (i / 24) * H;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(W, y + ((i % 3) - 1) * 4);
      g.stroke();
    }
    // 窗棂暗影 + 深木格条
    g.strokeStyle = 'rgba(40,24,14,0.25)';
    g.lineWidth = 16;
    g.strokeRect(10, 10, W - 20, H - 20);
    g.strokeStyle = '#3b281c';
    g.lineWidth = 13;
    g.strokeRect(6, 6, W - 12, H - 12);
    g.lineWidth = 9;
    const n = 6;
    for (let i = 1; i < n; i++) {
      g.beginPath();
      g.moveTo((i * W) / n, 0);
      g.lineTo((i * W) / n, H);
      g.stroke();
      g.beginPath();
      g.moveTo(0, (i * H) / n);
      g.lineTo(W, (i * H) / n);
      g.stroke();
    }
    g.lineWidth = 6;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        if ((i + j) % 2) continue;
        const x = (i * W) / n,
          y = (j * H) / n;
        g.strokeRect(x + 14, y + 14, W / n - 28, H / n - 28);
      }
  });
}

/** 房门小牌：天字一号房 */
export function roomPlateTex(text: string) {
  return make(`room|${text}`, 160, 560, (g, W, H) => {
    g.fillStyle = '#2a1d14';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = '#c99a3a';
    g.lineWidth = 8;
    g.strokeRect(8, 8, W - 16, H - 16);
    g.font = `700 92px ${KAI}`;
    g.fillStyle = '#e8c25a';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    [...text].forEach((c, i) => g.fillText(c, W / 2, 60 + i * 96));
  });
}

/** 公告墙：通缉令 / 告示 */
export function noticeTex(title: string, body: string) {
  return make(`notice|${title}|${body}`, 320, 440, (g, W, H) => {
    g.fillStyle = '#e8d9b0';
    g.fillRect(0, 0, W, H);
    grain(g, W, H, 0.15, 1500);
    g.fillStyle = '#7a1d14';
    g.font = `900 72px ${KAI}`;
    g.textAlign = 'center';
    g.fillText(title, W / 2, 90);
    g.strokeStyle = '#3a2a1c';
    g.lineWidth = 3;
    g.strokeRect(70, 120, W - 140, 170);
    g.fillStyle = '#3a2a1c';
    g.beginPath();
    g.arc(W / 2, 190, 42, 0, Math.PI * 2);
    g.fill();
    g.font = `700 34px ${KAI}`;
    g.fillText(body, W / 2, 340);
    g.fillStyle = '#b3261e';
    g.fillRect(W - 90, H - 90, 50, 50);
  });
}

/** 吕秀才折扇扇面（宣纸肌理 + 淡墨山水 + 扇骨折痕 + 子曰 + 印章） */
export function fanTex() {
  return make('fan', 512, 256, (g, W, H) => {
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#f5ebd3');
    bg.addColorStop(1, '#e6d7b4');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    grain(g, W, H, 0.1, 1800);
    // 淡墨远山
    g.fillStyle = 'rgba(42,38,34,0.16)';
    g.beginPath();
    g.moveTo(0, H);
    g.quadraticCurveTo(W * 0.25, H * 0.45, W * 0.55, H * 0.72);
    g.quadraticCurveTo(W * 0.78, H * 0.35, W, H * 0.65);
    g.lineTo(W, H);
    g.closePath();
    g.fill();
    // 折痕阴影
    for (let i = 0; i <= 14; i++) {
      const x = (i * W) / 14;
      g.strokeStyle = i % 2 ? 'rgba(70,50,30,0.28)' : 'rgba(255,250,235,0.35)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, H);
      g.stroke();
    }
    g.font = `700 88px ${KAI}`;
    g.fillStyle = '#1d150f';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('子曰', W / 2 - 42, H * 0.48);
    g.fillStyle = '#b3261e';
    g.fillRect(W / 2 + 64, H * 0.42, 36, 36);
    g.strokeStyle = '#f5ebd3';
    g.lineWidth = 2;
    g.strokeRect(W / 2 + 68, H * 0.42 + 4, 28, 28);
  });
}

/** 金色古文字弹 */
export function glyphTex(ch: string) {
  return make(`glyph|${ch}`, 128, 128, (g, W, H) => {
    const grd = g.createRadialGradient(W / 2, H / 2, 4, W / 2, H / 2, 64);
    grd.addColorStop(0, 'rgba(255,230,150,0.9)');
    grd.addColorStop(0.5, 'rgba(255,190,60,0.35)');
    grd.addColorStop(1, 'rgba(255,160,40,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
    g.font = `900 84px ${KAI}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#fff6d0';
    g.shadowColor = '#ffb030';
    g.shadowBlur = 14;
    g.fillText(ch, W / 2, H / 2 + 4);
  });
}

/** 酒坛红纸封条 */
export function jarLabelTex() {
  return make('jarlabel', 256, 256, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    g.translate(W / 2, H / 2);
    g.rotate(Math.PI / 4);
    g.fillStyle = '#c1271d';
    g.fillRect(-80, -80, 160, 160);
    g.strokeStyle = '#e5b85c';
    g.lineWidth = 5;
    g.strokeRect(-70, -70, 140, 140);
    g.rotate(-Math.PI / 4);
    g.font = `900 72px ${KAI}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#140c07';
    g.fillText('酒', 0, 4);
  });
}

// ---------------- 角色布料织纹 / 暗纹 ----------------
export type ClothPattern = 'linen' | 'silk' | 'scholar' | 'brocade' | 'twill' | 'towel';

/** 生成可平铺的哑光古风布料贴图（粗布织纹 / 暗纹 / 毛巾织带） */
export function clothTex(baseHex: string, pattern: ClothPattern, accentHex?: string) {
  const t = make(`cloth|${baseHex}|${pattern}|${accentHex ?? ''}`, 256, 256, (g, W, H) => {
    g.fillStyle = baseHex;
    g.fillRect(0, 0, W, H);

    // 经纬织纹底
    const step = pattern === 'linen' || pattern === 'towel' ? 4 : 3;
    for (let y = 0; y < H; y += step) {
      g.fillStyle = y % (step * 2) === 0 ? 'rgba(255,248,235,0.065)' : 'rgba(18,12,8,0.075)';
      g.fillRect(0, y, W, 1);
    }
    for (let x = 0; x < W; x += step) {
      g.fillStyle = x % (step * 2) === 0 ? 'rgba(255,248,235,0.05)' : 'rgba(18,12,8,0.065)';
      g.fillRect(x, 0, 1, H);
    }
    // 细微棉麻肌理噪点
    grain(g, W, H, pattern === 'linen' ? 0.11 : 0.06, 2400);

    if (pattern === 'linen') {
      // 粗布手工杂丝 + 柔和纵向布褶
      for (let i = 0; i < 70; i++) {
        const x = (i * 37) % W;
        const y = (i * 73) % H;
        g.fillStyle = i % 2 ? 'rgba(255,245,225,0.1)' : 'rgba(20,14,10,0.1)';
        g.fillRect(x, y, 10 + (i % 14), 1.5);
      }
    } else if (pattern === 'silk') {
      // 柔和云纹/花卉暗纹（郭芙蓉 / 佟湘玉）
      g.strokeStyle = accentHex ? `${accentHex}38` : 'rgba(255,225,175,0.13)';
      g.lineWidth = 2;
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const cx = c * 64 + (r % 2 ? 32 : 0);
          const cy = r * 64 + 32;
          g.beginPath();
          g.arc(cx, cy, 14, 0, Math.PI * 1.4);
          g.stroke();
          g.beginPath();
          g.arc(cx + 10, cy + 4, 8, Math.PI * 0.3, Math.PI * 1.7);
          g.stroke();
        }
      }
    } else if (pattern === 'scholar') {
      // 淡雅竹叶暗纹（吕秀才）
      g.fillStyle = 'rgba(30,50,60,0.07)';
      for (let i = 0; i < 16; i++) {
        const cx = ((i * 53) % (W - 20)) + 10;
        const cy = ((i * 89) % (H - 20)) + 10;
        g.save();
        g.translate(cx, cy);
        g.rotate((i % 5) * 0.45 - 0.8);
        g.beginPath();
        g.ellipse(0, 0, 14, 3.5, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    } else if (pattern === 'brocade') {
      // 玄黑暗纹云雷纹（公孙乌龙）
      g.strokeStyle = accentHex ? `${accentHex}55` : 'rgba(155,45,35,0.22)';
      g.lineWidth = 2.2;
      for (let y = 16; y < H; y += 64) {
        for (let x = 16; x < W; x += 64) {
          g.strokeRect(x, y, 32, 32);
          g.strokeRect(x + 7, y + 7, 18, 18);
        }
      }
    } else if (pattern === 'twill') {
      // 斜纹夜行劲装（姬无命 / 喽啰）
      g.strokeStyle = accentHex ? `${accentHex}30` : 'rgba(130,90,170,0.11)';
      g.lineWidth = 1.5;
      for (let i = -H; i < W + H; i += 10) {
        g.beginPath();
        g.moveTo(i, 0);
        g.lineTo(i + H, H);
        g.stroke();
      }
    } else if (pattern === 'towel') {
      // 白展堂跑堂毛巾：棉布纹 + 经典靛蓝织条
      g.fillStyle = 'rgba(48,82,118,0.55)';
      g.fillRect(0, H * 0.14, W, 10);
      g.fillRect(0, H * 0.2, W, 4);
      g.fillRect(0, H * 0.8, W, 4);
      g.fillRect(0, H * 0.84, W, 10);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(pattern === 'towel' ? 1 : 2.2, pattern === 'towel' ? 1 : 2.2);
  return t;
}

/** 传统红灯笼丝绸贴图（竹骨纵纹 + 金边云纹 + 福/酒字） */
export function lanternSilkTex(ch: '福' | '酒' = '福') {
  return make(`lantern|${ch}`, 512, 256, (g, W, H) => {
    const grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#7c120d');
    grd.addColorStop(0.18, '#c22318');
    grd.addColorStop(0.5, '#e83e1f');
    grd.addColorStop(0.82, '#c22318');
    grd.addColorStop(1, '#7c120d');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
    grain(g, W, H, 0.06, 2000);
    // 纵向竹骨暗影棱
    const ribs = 16;
    for (let i = 0; i < ribs; i++) {
      const x = (i / ribs) * W;
      const rg = g.createLinearGradient(x - 6, 0, x + 6, 0);
      rg.addColorStop(0, 'rgba(60,8,4,0)');
      rg.addColorStop(0.5, 'rgba(55,6,3,0.45)');
      rg.addColorStop(1, 'rgba(60,8,4,0)');
      g.fillStyle = rg;
      g.fillRect(x - 6, 0, 12, H);
    }
    // 上下金色云纹滚边
    g.strokeStyle = 'rgba(242,196,90,0.75)';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(0, 22);
    g.lineTo(W, 22);
    g.moveTo(0, H - 22);
    g.lineTo(W, H - 22);
    g.stroke();
    // 两面印「福」或「酒」字圆章
    for (const cx of [W * 0.25, W * 0.75]) {
      g.strokeStyle = 'rgba(245,204,102,0.8)';
      g.lineWidth = 4;
      g.beginPath();
      g.arc(cx, H / 2, 54, 0, Math.PI * 2);
      g.stroke();
      g.font = `900 72px ${KAI}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#ffe596';
      g.fillText(ch, cx, H / 2 + 4);
    }
  });
}

/** 角色 / 家具接地接触阴影（柔和径向渐变） */
export function blobShadowTex() {
  return make('blobShadow', 128, 128, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    const grd = g.createRadialGradient(W / 2, H / 2, 4, W / 2, H / 2, W * 0.48);
    grd.addColorStop(0, 'rgba(18,11,6,0.58)');
    grd.addColorStop(0.45, 'rgba(18,11,6,0.28)');
    grd.addColorStop(0.78, 'rgba(18,11,6,0.08)');
    grd.addColorStop(1, 'rgba(18,11,6,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
  });
}

/** 墙脚接触暗影渐变（地面靠墙 AO 过渡） */
export function cornerShadowTex() {
  return make('cornerShadow', 64, 128, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    const grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, 'rgba(16,10,6,0.36)');
    grd.addColorStop(0.45, 'rgba(16,10,6,0.14)');
    grd.addColorStop(1, 'rgba(16,10,6,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
  });
}

/** Boss 脚底旋转气环贴图（无矩形硬边，纯径向柔和流光） */
export function bossAuraTex(colorHex: string) {
  return make(`bossAura|${colorHex}`, 256, 256, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    const cx = W / 2,
      cy = H / 2;
    const grd = g.createRadialGradient(cx, cy, 18, cx, cy, 124);
    grd.addColorStop(0, 'rgba(0,0,0,0)');
    grd.addColorStop(0.42, `${colorHex}26`);
    grd.addColorStop(0.68, `${colorHex}bb`);
    grd.addColorStop(0.84, `${colorHex}40`);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);

    // 三段流动煞气弧线
    g.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const a0 = (i * Math.PI * 2) / 3;
      g.strokeStyle = '#ffffff';
      g.globalAlpha = 0.72;
      g.lineWidth = 6;
      g.beginPath();
      g.arc(cx, cy, 82, a0, a0 + 1.15);
      g.stroke();

      g.strokeStyle = colorHex;
      g.globalAlpha = 0.9;
      g.lineWidth = 10;
      g.beginPath();
      g.arc(cx, cy, 64, a0 + 0.4, a0 + 1.45);
      g.stroke();
    }
    g.globalAlpha = 1;
  });
}

/** 翻滚/轻功水墨流光丝带贴图 */
export function inkTrailTex() {
  return make('inkTrail', 256, 128, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    const grd = g.createLinearGradient(0, 0, W, 0);
    grd.addColorStop(0, 'rgba(255,248,236,0)');
    grd.addColorStop(0.25, 'rgba(255,248,236,0.55)');
    grd.addColorStop(0.7, 'rgba(255,242,220,0.85)');
    grd.addColorStop(1, 'rgba(255,248,236,0)');
    g.fillStyle = grd;
    // 三缕错落的水墨笔触
    for (const [y, h, a] of [
      [H * 0.28, 18, 0.7],
      [H * 0.5, 28, 1.0],
      [H * 0.74, 16, 0.65],
    ] as const) {
      g.globalAlpha = a;
      g.beginPath();
      g.moveTo(8, y);
      g.quadraticCurveTo(W * 0.5, y - h * 0.9, W - 8, y);
      g.quadraticCurveTo(W * 0.5, y + h * 0.9, 8, y);
      g.fill();
    }
    g.globalAlpha = 1;
  });
}

/** 柔和径向发光粒子贴图（彻底替代硬边小方块） */
export function softGlowTex() {
  return make('softGlow', 128, 128, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    const grd = g.createRadialGradient(W / 2, H / 2, 2, W / 2, H / 2, W * 0.48);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.28, 'rgba(255,255,255,0.82)');
    grd.addColorStop(0.62, 'rgba(255,255,255,0.22)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
  });
}

// ---------------- 五官表情 ----------------
export type FaceStyle = 'bai' | 'guo' | 'lv' | 'tong' | 'ji' | 'gongsun' | 'minion';
export type Expr = 'normal' | 'angry' | 'hurt' | 'dizzy' | 'happy';

/** 画在头部前方曲面贴片上的精致国风五官（512² 高清、透明背景） */
export function faceTex(style: FaceStyle, expr: Expr) {
  return make(`face|${style}|${expr}`, 512, 512, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    const cx = W / 2;
    const eyeY = H * 0.51;
    const dx = style === 'gongsun' ? 84 : 92;
    g.lineCap = 'round';
    g.lineJoin = 'round';

    // 柔和径向腮红（自然红润，非生硬色块）
    if (style !== 'ji' && style !== 'minion' && style !== 'gongsun') {
      const alpha = style === 'guo' || style === 'tong' ? 0.38 : 0.2;
      for (const s of [-1, 1]) {
        const bx = cx + s * 124;
        const by = eyeY + 62;
        const bg = g.createRadialGradient(bx, by, 4, bx, by, 48);
        bg.addColorStop(0, `rgba(236,112,102,${alpha})`);
        bg.addColorStop(1, 'rgba(236,112,102,0)');
        g.fillStyle = bg;
        g.beginPath();
        g.ellipse(bx, by, 50, 28, 0, 0, Math.PI * 2);
        g.fill();
      }
    }

    // 姬无命：眼下淡淡暗紫倦影
    if (style === 'ji') {
      for (const s of [-1, 1]) {
        const bx = cx + s * dx;
        const by = eyeY + 26;
        const bg = g.createRadialGradient(bx, by, 4, bx, by, 44);
        bg.addColorStop(0, 'rgba(72,32,96,0.36)');
        bg.addColorStop(1, 'rgba(72,32,96,0)');
        g.fillStyle = bg;
        g.beginPath();
        g.ellipse(bx, by, 44, 18, 0, 0, Math.PI * 2);
        g.fill();
      }
    }

    // 眉毛（按角色性格差异化眉形与粗细）
    g.strokeStyle = style === 'gongsun' ? '#ecebe4' : '#241812';
    g.lineWidth = style === 'gongsun' ? 18 : style === 'ji' ? 12 : style === 'guo' || style === 'tong' ? 9 : 11;
    for (const s of [-1, 1]) {
      g.beginPath();
      const inner = cx + s * 38;
      const outer = cx + s * 142;
      let yi = eyeY - 68,
        yo = eyeY - 76;
      if (expr === 'angry' || style === 'ji' || style === 'gongsun') {
        yi = eyeY - 48;
        yo = eyeY - 92;
      }
      if (expr === 'hurt' || expr === 'dizzy') {
        yi = eyeY - 88;
        yo = eyeY - 64;
      }
      if (style === 'lv' && expr === 'normal') {
        yi = eyeY - 80;
        yo = eyeY - 68;
      }
      if (style === 'tong' && expr === 'normal') {
        yi = eyeY - 74;
        yo = eyeY - 84;
      }
      g.moveTo(inner, yi);
      g.quadraticCurveTo((inner + outer) / 2, Math.min(yi, yo) - 16, outer, yo);
      g.stroke();
    }

    // 眼睛（层次渐变虹膜 + 双高光 + 精致眼线）
    const drawEye = (x: number, s: number) => {
      if (expr === 'hurt') {
        g.strokeStyle = '#241812';
        g.lineWidth = 10;
        g.beginPath();
        g.moveTo(x - 28 * s, eyeY - 20);
        g.lineTo(x + 12 * s, eyeY);
        g.lineTo(x - 28 * s, eyeY + 20);
        g.stroke();
        return;
      }
      if (expr === 'dizzy') {
        g.strokeStyle = '#241812';
        g.lineWidth = 6.5;
        g.beginPath();
        for (let a = 0; a < Math.PI * 5; a += 0.2) {
          const r = 4 + a * 2.2;
          g.lineTo(x + Math.cos(a) * r, eyeY + Math.sin(a) * r);
        }
        g.stroke();
        return;
      }
      if (expr === 'happy') {
        g.strokeStyle = '#241812';
        g.lineWidth = 10;
        g.beginPath();
        g.arc(x, eyeY + 12, 30, Math.PI * 1.12, Math.PI * 1.88);
        g.stroke();
        return;
      }
      let rw = 34,
        rh = 38;
      if (style === 'bai') {
        rw = 33;
        rh = 32; // 机灵凤眼
      } else if (style === 'ji' || style === 'minion') {
        rw = 36;
        rh = 20;
      } else if (style === 'gongsun') {
        rw = 30;
        rh = 18;
      } else if (style === 'tong') {
        rw = 35;
        rh = 38;
      } else if (style === 'guo') {
        rw = 35;
        rh = 42;
      }
      if (expr === 'angry') rh *= 0.78;

      // 眼白（上缘略带柔和眼睑投影）
      const scl = g.createLinearGradient(x, eyeY - rh, x, eyeY + rh);
      scl.addColorStop(0, '#e5d9cc');
      scl.addColorStop(0.28, '#fffcf6');
      scl.addColorStop(1, '#fffaf2');
      g.fillStyle = scl;
      g.beginPath();
      g.ellipse(x, eyeY, rw, rh, 0, 0, Math.PI * 2);
      g.fill();

      // 渐变虹膜
      const topCol = style === 'ji' ? '#3d1952' : style === 'gongsun' ? '#4a120d' : '#1b110a';
      const botCol = style === 'ji' ? '#9a58c4' : style === 'gongsun' ? '#9a3624' : style === 'guo' || style === 'tong' ? '#6c4228' : '#4e3320';
      const ir = g.createLinearGradient(x, eyeY - rh * 0.8, x, eyeY + rh * 0.85);
      ir.addColorStop(0, topCol);
      ir.addColorStop(0.65, topCol);
      ir.addColorStop(1, botCol);
      g.fillStyle = ir;
      g.beginPath();
      g.ellipse(x + s * 2, eyeY + 2, rw * 0.64, rh * 0.84, 0, 0, Math.PI * 2);
      g.fill();

      // 瞳孔
      g.fillStyle = '#0c0705';
      g.beginPath();
      g.ellipse(x + s * 2, eyeY + 4, rw * 0.3, rh * 0.44, 0, 0, Math.PI * 2);
      g.fill();

      // 主高光 + 次高光
      g.fillStyle = 'rgba(255,255,255,0.96)';
      g.beginPath();
      g.arc(x - 9 + s * 2, eyeY - rh * 0.34, Math.max(5.5, rw * 0.22), 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(255,244,225,0.75)';
      g.beginPath();
      g.arc(x + 10 + s * 2, eyeY + rh * 0.32, Math.max(3, rw * 0.11), 0, Math.PI * 2);
      g.fill();

      // 上睫毛与眼线
      g.strokeStyle = '#18100c';
      g.lineWidth = style === 'tong' || style === 'guo' ? 11 : 8.5;
      g.beginPath();
      g.ellipse(x, eyeY, rw + 2, rh + 2, 0, Math.PI * 1.06, Math.PI * 1.94);
      g.stroke();
      // 柔和下眼睑线
      g.strokeStyle = 'rgba(40,22,14,0.35)';
      g.lineWidth = 3.5;
      g.beginPath();
      g.ellipse(x, eyeY + 1, rw, rh, 0, Math.PI * 0.18, Math.PI * 0.82);
      g.stroke();
      if (style === 'tong' || style === 'guo') {
        g.strokeStyle = '#18100c';
        g.lineWidth = 6.5;
        g.beginPath();
        g.moveTo(x + s * (rw - 2), eyeY - rh * 0.45);
        g.lineTo(x + s * (rw + 15), eyeY - rh * 0.78);
        g.stroke();
      }
    };
    drawEye(cx - dx, -1);
    drawEye(cx + dx, 1);

    // 柔和鼻影（小巧含蓄，不生硬）
    g.fillStyle = 'rgba(135,82,58,0.32)';
    g.beginPath();
    g.ellipse(cx - 2, eyeY + 58, 7, 11, 0.25, 0, Math.PI * 2);
    g.fill();

    // 嘴（区分性别、表情与性格）
    const my = eyeY + 114;
    g.strokeStyle = style === 'tong' || style === 'guo' ? '#9e2a28' : '#5a241b';
    g.fillStyle = style === 'tong' ? '#b82e2c' : '#963028';
    g.lineWidth = 7;
    g.beginPath();
    if (style === 'gongsun') {
      g.moveTo(cx - 24, my);
      g.lineTo(cx + 24, my);
      g.stroke();
    } else if (expr === 'angry') {
      g.ellipse(cx, my + 2, 32, 18, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#fff9f0';
      g.fillRect(cx - 24, my - 10, 48, 7);
    } else if (expr === 'hurt' || expr === 'dizzy') {
      g.ellipse(cx, my + 4, 15, 20, 0, 0, Math.PI * 2);
      g.fill();
    } else if (style === 'tong') {
      // 佟湘玉樱桃红唇微翘
      g.moveTo(cx - 24, my);
      g.quadraticCurveTo(cx - 10, my - 12, cx, my - 5);
      g.quadraticCurveTo(cx + 10, my - 12, cx + 24, my);
      g.quadraticCurveTo(cx, my + 18, cx - 24, my);
      g.fill();
    } else if (expr === 'happy' || style === 'bai') {
      g.moveTo(cx - 34, my - 5);
      g.quadraticCurveTo(cx, my + 24, cx + 36, my - 8);
      g.stroke();
      if (style === 'bai') {
        g.beginPath();
        g.moveTo(cx + 36, my - 8);
        g.lineTo(cx + 46, my - 18);
        g.stroke();
      }
    } else if (style === 'ji' || style === 'minion') {
      g.moveTo(cx - 28, my + 6);
      g.quadraticCurveTo(cx, my - 5, cx + 28, my + 4);
      g.stroke();
    } else {
      g.moveTo(cx - 24, my - 2);
      g.quadraticCurveTo(cx, my + 14, cx + 24, my - 2);
      g.stroke();
    }

    // 喽啰蒙面巾（带布纹）
    if (style === 'minion') {
      g.fillStyle = '#17151b';
      g.beginPath();
      g.moveTo(0, eyeY + 38);
      g.quadraticCurveTo(cx, eyeY + 18, W, eyeY + 38);
      g.lineTo(W, H);
      g.lineTo(0, H);
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.08)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(0, eyeY + 46);
      g.quadraticCurveTo(cx, eyeY + 26, W, eyeY + 46);
      g.stroke();
    }
  });
}

/** 角色头像（HUD 用）：纯 DataURL */
export function portraitDataUrl(color: string, ch: string) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = color;
  g.beginPath();
  g.arc(64, 64, 60, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#e8c25a';
  g.lineWidth = 6;
  g.stroke();
  g.font = `900 70px ${KAI}`;
  g.fillStyle = '#fff6dc';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(ch, 64, 70);
  return c.toDataURL();
}
