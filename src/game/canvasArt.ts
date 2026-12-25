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

/** 糊纸木格窗（步步锦），可当发光贴图 */
export function latticeTex() {
  return make('lattice', 512, 512, (g, W, H) => {
    g.fillStyle = '#f2e3c2';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = '#3d2e22';
    g.lineWidth = 12;
    g.strokeRect(6, 6, W - 12, H - 12);
    g.lineWidth = 8;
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

/** 吕秀才折扇扇面 */
export function fanTex() {
  return make('fan', 512, 256, (g, W, H) => {
    g.fillStyle = '#f4ecd6';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(80,60,40,0.35)';
    for (let i = 0; i <= 14; i++) {
      g.beginPath();
      g.moveTo((i * W) / 14, 0);
      g.lineTo((i * W) / 14, H);
      g.stroke();
    }
    g.font = `700 92px ${KAI}`;
    g.fillStyle = '#1c140e';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('子曰', W / 2 - 40, H / 2);
    g.fillStyle = '#b3261e';
    g.fillRect(W / 2 + 70, H / 2 - 22, 40, 40);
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
    g.rotate(-Math.PI / 4);
    g.font = `900 70px ${KAI}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#140c07';
    g.fillText('酒', 0, 4);
  });
}

// ---------------- 五官表情 ----------------
export type FaceStyle = 'bai' | 'guo' | 'lv' | 'tong' | 'ji' | 'gongsun' | 'minion';
export type Expr = 'normal' | 'angry' | 'hurt' | 'dizzy' | 'happy';

/** 画在头部前方球面贴片上的五官（512² 高清、透明背景） */
export function faceTex(style: FaceStyle, expr: Expr) {
  return make(`face|${style}|${expr}`, 512, 512, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    const cx = W / 2;
    const eyeY = H * 0.52;
    const dx = style === 'gongsun' ? 82 : 92;
    g.lineCap = 'round';
    g.lineJoin = 'round';

    // 腮红
    if (style !== 'ji' && style !== 'minion' && style !== 'gongsun') {
      g.fillStyle = style === 'guo' || style === 'tong' ? 'rgba(240,110,110,0.38)' : 'rgba(230,120,100,0.22)';
      for (const s of [-1, 1]) {
        g.beginPath();
        g.ellipse(cx + s * 125, eyeY + 70, 40, 20, 0, 0, Math.PI * 2);
        g.fill();
      }
    }

    // 眉毛
    g.strokeStyle = style === 'gongsun' ? '#e8e8e8' : '#1d140e';
    g.lineWidth = style === 'gongsun' ? 20 : style === 'ji' || style === 'guo' ? 13 : 11;
    for (const s of [-1, 1]) {
      g.beginPath();
      const inner = cx + s * 40;
      const outer = cx + s * 140;
      let yi = eyeY - 70,
        yo = eyeY - 78;
      if (expr === 'angry' || style === 'ji' || style === 'gongsun') {
        yi = eyeY - 50;
        yo = eyeY - 95;
      }
      if (expr === 'hurt' || expr === 'dizzy') {
        yi = eyeY - 90;
        yo = eyeY - 66;
      }
      if (style === 'lv' && expr === 'normal') {
        yi = eyeY - 82;
        yo = eyeY - 70;
      }
      g.moveTo(inner, yi);
      g.quadraticCurveTo((inner + outer) / 2, Math.min(yi, yo) - 14, outer, yo);
      g.stroke();
    }

    // 眼睛
    const drawEye = (x: number, s: number) => {
      if (expr === 'hurt') {
        g.strokeStyle = '#1d140e';
        g.lineWidth = 10;
        g.beginPath();
        g.moveTo(x - 30, eyeY - 22);
        g.lineTo(x + 6 * s, eyeY);
        g.lineTo(x - 30, eyeY + 22);
        g.stroke();
        return;
      }
      if (expr === 'dizzy') {
        g.strokeStyle = '#1d140e';
        g.lineWidth = 7;
        g.beginPath();
        for (let a = 0; a < Math.PI * 5; a += 0.2) {
          const r = 4 + a * 2.4;
          g.lineTo(x + Math.cos(a) * r, eyeY + Math.sin(a) * r);
        }
        g.stroke();
        return;
      }
      if (expr === 'happy') {
        g.strokeStyle = '#1d140e';
        g.lineWidth = 10;
        g.beginPath();
        g.arc(x, eyeY + 10, 30, Math.PI * 1.1, Math.PI * 1.9);
        g.stroke();
        return;
      }
      let rw = 34,
        rh = 40;
      if (style === 'bai') {
        rw = 32;
        rh = 34;
      } // 机灵小眼
      if (style === 'ji' || style === 'minion') {
        rw = 36;
        rh = 18;
      }
      if (style === 'gongsun') {
        rw = 28;
        rh = 16;
      }
      if (style === 'tong' || style === 'guo') {
        rw = 34;
        rh = 44;
      }
      if (expr === 'angry') rh *= 0.75;
      // 眼白
      g.fillStyle = '#fffaf2';
      g.beginPath();
      g.ellipse(x, eyeY, rw, rh, 0, 0, Math.PI * 2);
      g.fill();
      // 瞳孔
      const irisCol = style === 'ji' ? '#5b2a6e' : style === 'gongsun' ? '#5a1a14' : '#2b1a10';
      g.fillStyle = irisCol;
      g.beginPath();
      g.ellipse(x + s * 2, eyeY + 3, rw * 0.62, rh * 0.82, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#0d0805';
      g.beginPath();
      g.ellipse(x + s * 2, eyeY + 5, rw * 0.32, rh * 0.45, 0, 0, Math.PI * 2);
      g.fill();
      // 高光
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(x - 9 + s * 2, eyeY - rh * 0.35, Math.max(5, rw * 0.22), 0, Math.PI * 2);
      g.fill();
      // 上眼线
      g.strokeStyle = '#120b07';
      g.lineWidth = style === 'tong' || style === 'guo' ? 11 : 9;
      g.beginPath();
      g.ellipse(x, eyeY, rw + 2, rh + 2, 0, Math.PI * 1.05, Math.PI * 1.95);
      g.stroke();
      if (style === 'tong' || style === 'guo') {
        g.beginPath();
        g.moveTo(x + s * (rw - 2), eyeY - rh * 0.6);
        g.lineTo(x + s * (rw + 16), eyeY - rh * 0.95);
        g.stroke();
      }
    };
    drawEye(cx - dx, -1);
    drawEye(cx + dx, 1);

    // 鼻子
    g.strokeStyle = 'rgba(120,70,50,0.6)';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(cx + 4, eyeY + 50);
    g.lineTo(cx - 6, eyeY + 70);
    g.stroke();

    // 嘴
    const my = eyeY + 118;
    g.strokeStyle = '#4a1a12';
    g.fillStyle = '#8c2a22';
    g.lineWidth = 8;
    g.beginPath();
    if (style === 'gongsun') {
      // 胡须遮挡嘴部，只画一条
      g.moveTo(cx - 26, my);
      g.lineTo(cx + 26, my);
      g.stroke();
    } else if (expr === 'angry') {
      g.ellipse(cx, my + 4, 34, 20, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#fff';
      g.fillRect(cx - 26, my - 10, 52, 8);
    } else if (expr === 'hurt' || expr === 'dizzy') {
      g.ellipse(cx, my + 6, 18, 24, 0, 0, Math.PI * 2);
      g.fill();
    } else if (expr === 'happy' || style === 'bai' || style === 'tong') {
      g.moveTo(cx - 38, my - 6);
      g.quadraticCurveTo(cx, my + 34, cx + 38, my - 6);
      g.closePath();
      g.fill();
      if (style === 'bai') {
        // 白展堂招牌坏笑：嘴角一边上挑
        g.beginPath();
        g.moveTo(cx + 38, my - 6);
        g.lineTo(cx + 50, my - 18);
        g.stroke();
      }
    } else if (style === 'ji' || style === 'minion') {
      g.moveTo(cx - 30, my + 6);
      g.quadraticCurveTo(cx, my - 6, cx + 30, my + 6);
      g.stroke();
    } else {
      g.moveTo(cx - 26, my);
      g.quadraticCurveTo(cx, my + 16, cx + 26, my);
      g.stroke();
    }

    // 喽啰蒙面巾
    if (style === 'minion') {
      g.fillStyle = '#16141a';
      g.beginPath();
      g.moveTo(0, eyeY + 40);
      g.quadraticCurveTo(cx, eyeY + 20, W, eyeY + 40);
      g.lineTo(W, H);
      g.lineTo(0, H);
      g.fill();
    }
    // 姬无命：眼下暗紫阴影
    if (style === 'ji') {
      g.fillStyle = 'rgba(80,30,100,0.35)';
      for (const s of [-1, 1]) {
        g.beginPath();
        g.ellipse(cx + s * dx, eyeY + 30, 40, 12, 0, 0, Math.PI * 2);
        g.fill();
      }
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
