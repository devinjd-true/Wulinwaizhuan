#!/usr/bin/env node
/**
 * scripts/smoke.mjs —— 玩法与资源零 404 冒烟测试（Playwright）
 *   等待物理与贴图加载 → 检查零 404 与零报错 → 开张 → 键鼠操作（移动 / 连招 / 翻滚 / 切人 / 三大绝招 / 跳跃 / 切视角）→ 推进关卡
 *   用法：npm run build && node scripts/smoke.mjs
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';

const PORT = 4173;
const URL = `http://localhost:${PORT}/`;
mkdirSync('.tmp-shots', { recursive: true });
const up = async () => {
  try {
    return (await fetch(URL, { signal: AbortSignal.timeout(2000) })).ok;
  } catch {
    return false;
  }
};
let server = null;
if (!(await up())) {
  server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
  for (let i = 0; i < 40 && !(await up()); i++) await sleep(250);
}
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
const failedReqs = [];
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
page.on('console', (m) => m.type() === 'error' && errors.push(`[console] ${m.text()}`));
page.on('response', (res) => {
  if (res.status() >= 400) failedReqs.push(`[HTTP ${res.status()}] ${res.url()}`);
});
const state = () =>
  page.evaluate(() => {
    const { R, useHud } = window.__wulin;
    const h = useHud.getState();
    return {
      physicsReady: h.physicsReady,
      stage: R.stage,
      integrity: Math.round(R.integrity),
      enemies: R.enemies.filter((e) => e.alive).map((e) => `${e.kind}:${Math.round(e.hp)}`),
      hero: R.active,
      pos: R.playerPos.toArray().map((v) => +v.toFixed(2)),
      result: h.result ? h.result.grade : null,
    };
  });

await page.goto(URL, { waitUntil: 'load' });
await page.waitForSelector('button.btn-red', { timeout: 25000 });
await sleep(1500);
await page.evaluate(() => document.querySelector('button.btn-red')?.click());
await sleep(2000);
const st0 = await state();
console.log('start', st0);
const tap = async (k, ms = 120) => {
  await page.keyboard.down(k);
  await sleep(ms);
  await page.keyboard.up(k);
};
await tap('KeyD', 1000);
await tap('KeyW', 700);
for (let i = 0; i < 3; i++) {
  await page.mouse.down();
  await sleep(60);
  await page.mouse.up();
  await sleep(220);
}
await tap('ShiftLeft');
await tap('Space');
await sleep(150);
await tap('Space');
await tap('KeyE');
await sleep(1200);
await tap('Digit2');
await sleep(400);
await tap('KeyE');
await sleep(1200);
await tap('Digit3');
await sleep(400);
await tap('KeyE');
await sleep(2000);
await tap('KeyV');
// 验证 P 键暂停与继续
await tap('KeyP');
await sleep(400);
const pausedSt = await page.evaluate(() => ({ paused: window.__wulin.useHud.getState().paused, t: window.__wulin.R.time }));
await sleep(600);
const pausedSt2 = await page.evaluate(() => ({ paused: window.__wulin.useHud.getState().paused, t: window.__wulin.R.time }));
await tap('KeyP');
await sleep(400);
const resumedSt = await page.evaluate(() => ({ paused: window.__wulin.useHud.getState().paused }));
console.log('pause check', { paused: pausedSt.paused, frozen: Math.abs(pausedSt2.t - pausedSt.t) < 0.001, resumed: !resumedSt.paused });

const st1 = await state();
console.log('after inputs', st1);
await page.screenshot({ path: '.tmp-shots/smoke_fight.png' });
// 速通：击杀第一回敌人，验证阶段流转
for (let round = 0; round < 24; round++) {
  const s = await state();
  if (s.stage !== 'stage1') break;
  await page.evaluate(() => {
    const { R, damageEnemy } = window.__wulin;
    for (const e of R.enemies) if (e.alive) damageEnemy(e, 500);
  });
  await sleep(900);
}
await sleep(1500);
const fin = await state();
console.log('final', fin);
console.log(failedReqs.length ? failedReqs.join('\n') : '(zero HTTP 4xx/5xx)');
console.log(errors.length ? errors.slice(0, 30).join('\n') : '(no runtime errors)');
await browser.close();
server?.kill();
const ok =
  failedReqs.length === 0 &&
  errors.length === 0 &&
  st0.physicsReady &&
  st0.stage === 'stage1' &&
  st0.integrity === 100 &&
  pausedSt.paused &&
  Math.abs(pausedSt2.t - pausedSt.t) < 0.001 &&
  !resumedSt.paused &&
  (fin.stage !== 'stage1' || fin.enemies.length === 0);
process.exit(ok ? 0 : 1);
