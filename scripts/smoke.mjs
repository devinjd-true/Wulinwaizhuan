#!/usr/bin/env node
/**
 * scripts/smoke.mjs —— 玩法冒烟测试（Playwright）
 *   开张 → 键鼠操作（移动 / 连招 / 翻滚 / 切人 / 三大绝招 / 跳跃）→ 调试钩子速通两阶段 Boss → 检查结算卡与运行时报错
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
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
page.on('console', (m) => m.type() === 'error' && errors.push(`[console] ${m.text()}`));
const state = () =>
  page.evaluate(() => {
    const { R, useHud } = window.__wulin;
    const h = useHud.getState();
    return { stage: R.stage, integrity: Math.round(R.integrity), enemies: R.enemies.filter((e) => e.alive).map((e) => `${e.kind}:${Math.round(e.hp)}`), hero: R.active, pos: R.playerPos.toArray().map((v) => +v.toFixed(2)), result: h.result ? h.result.grade : null };
  });

await page.goto(URL, { waitUntil: 'load' });
await sleep(3000);
await page.evaluate(() => document.querySelector('button.btn-red')?.click());
await sleep(2000);
console.log('start', await state());
const tap = async (k, ms = 120) => {
  await page.keyboard.down(k);
  await sleep(ms);
  await page.keyboard.up(k);
};
await tap('KeyD', 1200);
await tap('KeyW', 800);
for (let i = 0; i < 3; i++) {
  await page.mouse.down();
  await sleep(60);
  await page.mouse.up();
  await sleep(250);
}
await tap('ShiftLeft');
await tap('Space');
await sleep(150);
await tap('Space');
await tap('KeyE');
await sleep(1500);
await tap('Digit2');
await sleep(400);
await tap('KeyE');
await sleep(1500);
await tap('Digit3');
await sleep(400);
await tap('KeyE');
await sleep(3000);
await tap('KeyV');
console.log('after inputs', await state());
await page.screenshot({ path: '.tmp-shots/smoke_fight.png' });
// 速通：逐个击杀
for (let round = 0; round < 40; round++) {
  const s = await state();
  if (s.result || s.stage === 'victory' || s.stage === 'defeat') break;
  await page.evaluate(() => {
    const { R, damageEnemy } = window.__wulin;
    for (const e of R.enemies) if (e.alive) damageEnemy(e, 400);
  });
  await sleep(800);
}
await sleep(4000);
const fin = await state();
console.log('final', fin);
await page.screenshot({ path: '.tmp-shots/smoke_result.png' });
console.log(errors.length ? errors.slice(0, 30).join('\n') : '(no runtime errors)');
await browser.close();
server?.kill();
process.exit(fin.result ? 0 : 1);
