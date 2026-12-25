#!/usr/bin/env node
/**
 * scripts/snapshot.mjs —— 视觉自检截图
 *   用 Playwright 打开 vite preview（需先 npm run build），按固定机位截图到 .tmp-shots/（不入库）
 *   用法：npm run build && npm run snapshot [-- hall facade roof heroes yard]
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';

const PORT = 4173;
const URL = `http://localhost:${PORT}/`;
const shots = process.argv.slice(2).length ? process.argv.slice(2) : ['closeup', 'bosses', 'hall', 'pause', 'facade', 'roof'];
mkdirSync('.tmp-shots', { recursive: true });

async function up() {
  try {
    const r = await fetch(URL, { signal: AbortSignal.timeout(2000) });
    return r.ok;
  } catch {
    return false;
  }
}

let server = null;
if (!(await up())) {
  server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
  for (let i = 0; i < 40 && !(await up()); i++) await sleep(250);
}

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'],
});
const logs = [];

for (const s of shots) {
  const t0 = Date.now();
  // 每个机位一个新页面：软件渲染（SwiftShader）下长时间复用同一页面容易导致 GPU 进程内存耗尽
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') logs.push(`[${s}][${m.type()}] ${m.text()}`);
  });
  page.on('pageerror', (e) => logs.push(`[${s}][pageerror] ${e.message}`));
  page.on('crash', () => logs.push(`[${s}][crash] page crashed`));
  try {
  if (s === 'play') {
    // 实机：标题页 → 开张 → 跑几步 → 截图
    await page.goto(URL, { waitUntil: 'load' });
    await sleep(2500);
    await page.screenshot({ path: `.tmp-shots/title.png` });
    await page.click('button.btn-red').catch(() => {});
    await sleep(1500);
    await page.keyboard.down('KeyD');
    await sleep(900);
    await page.keyboard.up('KeyD');
    await sleep(5000);
    await page.screenshot({ path: `.tmp-shots/play.png` });
    await page.keyboard.press('KeyV');
    await sleep(1200);
    await page.screenshot({ path: `.tmp-shots/play_iso.png` });
  } else {
    await page.goto(`${URL}?shot=${s}`, { waitUntil: 'load' });
    await page.waitForFunction(() => Boolean(window.__wulin?.useHud?.getState?.().physicsReady), { timeout: 25000 }).catch(() => {});
    await sleep(s === 'roof' ? 5000 : 4500);
    await page.screenshot({ path: `.tmp-shots/${s}.png`, timeout: 90000 });
  }
  console.log(`shot ${s} ok (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  } catch (err) {
    console.log(`shot ${s} FAILED: ${String(err).split('\n')[0]}`);
  }
  await page.close().catch(() => {});
}
console.log(logs.slice(0, 40).join('\n') || '(no console errors)');
await browser.close();
server?.kill();
