#!/usr/bin/env node
/**
 * scripts/fetch-assets.mjs
 * ------------------------------------------------------------
 * 免 API Key 拉取 CC0 写实素材（Poly Haven 主源，ambientCG 兜底）：
 *   - 1 张暖色黄昏 1k HDRI（天空盒 + 环境光）
 *   - 4 套 1k PBR 贴图（diffuse / normal / roughness）
 *       stone  古旧青石板（门外七侠镇主街、后院、大堂地面拼花）
 *       wood   深褐明式旧木（梁柱 / 楼板 / 八仙桌 / 长条凳）
 *       roof   青灰筒瓦（飞檐屋顶）
 *       plaster 关中米白旧灰墙
 * 所有请求均携带 User-Agent: WulinWaizhuan/1.0，单请求超时 15 秒，
 * 受阻立即切换候选 / 兜底源；落盘后写出 manifest.json 记录来源与许可。
 *
 * 用法：npm run fetch-assets   （已存在的文件会跳过，加 --force 强制重下）
 */
import { mkdir, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public/assets/textures');
const UA = { 'User-Agent': 'WulinWaizhuan/1.0' };
const TIMEOUT = 15000;
const FORCE = process.argv.includes('--force');

/** 每个槽位按优先级排列的 Poly Haven 资产 id（均已人工挑选为东方/关中质感最接近者） */
const TEXTURE_SLOTS = {
  stone: {
    label: '古旧青石板',
    polyhaven: ['large_grey_tiles', 'monastery_stone_floor', 'grey_stone_path', 'square_cobblestone'],
    ambientcg: 'PavingStones',
  },
  wood: {
    label: '深褐明式旧木',
    polyhaven: ['weathered_brown_planks', 'dark_wooden_planks', 'old_wood_floor', 'brown_planks_03'],
    ambientcg: 'Wood',
  },
  roof: {
    label: '青灰筒瓦',
    polyhaven: ['roof_09', 'grey_roof_tiles', 'grey_roof_tiles_02', 'roof_tiles'],
    ambientcg: 'RoofingTiles',
  },
  plaster: {
    label: '关中米白旧灰墙',
    polyhaven: ['white_rough_plaster', 'white_plaster_rough_01', 'worn_plaster_wall', 'grey_plaster'],
    ambientcg: 'Plaster',
  },
};
const HDRI_CANDIDATES = ['belfast_sunset_puresky', 'evening_road_01_puresky', 'kiara_1_dawn', 'venice_sunset', 'aarfontein_dusk'];

async function fetchT(url, asJson = false) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIMEOUT);
  try {
    const res = await fetch(url, { headers: UA, signal: ctl.signal, redirect: 'follow' });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
    return asJson ? await res.json() : Buffer.from(await res.arrayBuffer());
  } finally {
    clearTimeout(t);
  }
}

async function exists(p) {
  try {
    const s = await stat(p);
    return s.size > 1024;
  } catch {
    return false;
  }
}

async function download(url, dest) {
  if (!FORCE && (await exists(dest))) {
    console.log(`  ✓ 已存在 ${path.relative(ROOT, dest)}`);
    return;
  }
  const buf = await fetchT(url);
  if (buf.length < 1024) throw new Error(`文件过小，疑似错误页: ${url}`);
  await writeFile(dest, buf);
  console.log(`  ↓ ${path.relative(ROOT, dest)}  (${(buf.length / 1024).toFixed(0)} KB)`);
}

function pickMap(files, keys) {
  for (const k of keys) {
    const entry = files[k]?.['1k'];
    if (!entry) continue;
    const f = entry.jpg ?? entry.png;
    if (f?.url) return f.url;
  }
  return null;
}

async function fetchPolyhavenTexture(slot, cfg, catalog) {
  for (const id of cfg.polyhaven) {
    if (!catalog[id]) continue;
    try {
      const files = await fetchT(`https://api.polyhaven.com/files/${id}`, true);
      const diff = pickMap(files, ['Diffuse', 'diffuse', 'diff']);
      const nor = pickMap(files, ['nor_gl', 'Normal', 'nor_dx']);
      const rough = pickMap(files, ['Rough', 'rough', 'roughness']);
      if (!diff || !nor || !rough) throw new Error('缺少 1k 贴图通道');
      await download(diff, path.join(OUT, `${slot}_diff.jpg`));
      await download(nor, path.join(OUT, `${slot}_nor.jpg`));
      await download(rough, path.join(OUT, `${slot}_rough.jpg`));
      return { slot, label: cfg.label, source: 'Poly Haven', id, license: 'CC0', page: `https://polyhaven.com/a/${id}` };
    } catch (e) {
      console.warn(`  ! Poly Haven ${id} 失败：${e.message}，尝试下一个候选`);
    }
  }
  return null;
}

/** ambientCG 兜底：取 1K-JPG zip 内的贴图需要解压，这里改用其公开的单图预览接口 */
async function fetchAmbientCG(slot, cfg) {
  try {
    const q = `https://ambientcg.com/api/v2/full_json?type=Material&q=${encodeURIComponent(cfg.ambientcg)}&limit=1&include=downloadData`;
    const data = await fetchT(q, true);
    const asset = data.foundAssets?.[0];
    if (!asset) throw new Error('无结果');
    const id = asset.assetId;
    const base = `https://acg-media.struffelproductions.com/file/ambientCG-Web/media/thumbnail/1024-JPG-242424/${id}.jpg`;
    await download(base, path.join(OUT, `${slot}_diff.jpg`));
    return { slot, label: cfg.label, source: 'ambientCG (fallback diffuse only)', id, license: 'CC0', page: `https://ambientcg.com/view?id=${id}` };
  } catch (e) {
    console.warn(`  ! ambientCG 兜底失败：${e.message}`);
    return null;
  }
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const manifest = { generatedAt: new Date().toISOString(), textures: [], hdri: null };

  console.log('▶ 读取 Poly Haven 资产目录 …');
  let texCatalog = {};
  let hdrCatalog = {};
  try {
    texCatalog = await fetchT('https://api.polyhaven.com/assets?t=textures', true);
    hdrCatalog = await fetchT('https://api.polyhaven.com/assets?t=hdris', true);
  } catch (e) {
    console.warn(`  ! 目录读取失败：${e.message}（将直接尝试候选 id）`);
    for (const c of Object.values(TEXTURE_SLOTS)) for (const id of c.polyhaven) texCatalog[id] = {};
    for (const id of HDRI_CANDIDATES) hdrCatalog[id] = {};
  }

  for (const [slot, cfg] of Object.entries(TEXTURE_SLOTS)) {
    console.log(`▶ [${slot}] ${cfg.label}`);
    const r = (await fetchPolyhavenTexture(slot, cfg, texCatalog)) ?? (await fetchAmbientCG(slot, cfg));
    if (!r) console.error(`  ✗ ${slot} 全部来源失败，游戏会自动使用程序化 Canvas 贴图兜底`);
    else manifest.textures.push(r);
  }

  console.log('▶ [hdri] 暖色关中黄昏天空');
  for (const id of HDRI_CANDIDATES) {
    if (!hdrCatalog[id]) continue;
    try {
      const files = await fetchT(`https://api.polyhaven.com/files/${id}`, true);
      const url = files.hdri?.['1k']?.hdr?.url;
      if (!url) throw new Error('无 1k hdr');
      await download(url, path.join(OUT, 'sky_dusk_1k.hdr'));
      manifest.hdri = { id, source: 'Poly Haven', license: 'CC0', page: `https://polyhaven.com/a/${id}` };
      break;
    } catch (e) {
      console.warn(`  ! HDRI ${id} 失败：${e.message}`);
    }
  }
  if (!manifest.hdri) console.error('  ✗ HDRI 拉取失败，游戏将使用程序化渐变天空兜底');

  await writeFile(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(`\n✔ 完成：${manifest.textures.length}/4 套 PBR，HDRI=${manifest.hdri?.id ?? '无'}`);
  console.log(`  清单已写入 ${path.relative(ROOT, path.join(OUT, 'manifest.json'))}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
