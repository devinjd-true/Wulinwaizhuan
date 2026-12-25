/** combat.ts —— 伤害结算、连击、投射物、拾取物、女儿红加速区、佟湘玉吐槽 */
import * as THREE from 'three';
import {
  R,
  fx,
  floatText,
  hitstop,
  shake,
  nid,
  heroOrder,
  type EnemyState,
  type PropState,
  type Projectile,
  type Pickup,
} from './runtime';
import { sfx } from './audio';
import { say } from './store';
import { inHallXZ } from './layout';

const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();

// ---------------- 佟湘玉小剧场 ----------------
const LINES: Record<string, string[]> = {
  prop: ['额滴神啊！那张桌子三两银子！', '打架就打架，别拿我家具出气！', '这个月的工钱……扣！', '我不活了！我的八仙桌啊！', '展堂！你给我管管！', '一张凳子八十文，记账上！'],
  jar: ['女儿红！二十年的女儿红啊！', '酒钱谁出？！谁出？！', '哎呀妈呀，满地都是酒！'],
  bossHit: ['打得好！往死里打——哦不，别打死，赔钱！', '好！就这么打！', '这一下，有内味儿了！', '再来一个！'],
  low: ['再拆下去，额就只能去要饭了！', '客栈要塌了！都给我住手！', '额错了，额从一开始就不应该开这个客栈……'],
  street: ['对对对，把他引到街上去打！', '街上随便打，那是衙门的地儿！'],
  bai: ['展堂的葵花点穴手，还是这么帅~', '定住了！快打快打！'],
  guo: ['小郭！收着点！我的桌子！！', '排山倒海……排的是我的钱啊！'],
  lv: ['秀才又开始念经了……', '子曾经曰过——额也不知道曰过啥。'],
  hurt: ['小心啊！医药费可不报销！', '哎哟，看着都疼！'],
  drum: ['大嘴的鸡腿出锅咯！趁热吃！'],
  switch: ['换人换人，车轮战！'],
};
const lineCd: Record<string, number> = {};

export function tongSay(kind: keyof typeof LINES | string, mood?: 'facepalm' | 'stomp' | 'cheer', force = false) {
  const now = R.time;
  if (!force && (lineCd[kind] ?? -99) > now) return;
  lineCd[kind] = now + (kind === 'prop' ? 3.5 : 2.5);
  const pool = LINES[kind] ?? [kind];
  const text = pool[Math.floor(Math.random() * pool.length)];
  say('佟湘玉', text);
  if (mood) {
    R.tongMood.state = mood;
    R.tongMood.t = 0;
  }
  floatText(text, new THREE.Vector3(-9.3, 2.3, 0.6), 'bubble', 2.6);
}

// ---------------- 敌人 ----------------
export function damageEnemy(e: EnemyState, amount: number, knock?: THREE.Vector3, opts: { heavy?: boolean; quiet?: boolean; color?: string } = {}) {
  if (!e.alive) return 0;
  let dmg = amount;
  const crit = e.vuln > 0;
  if (crit) dmg *= 2;
  if (e.ai === 'roofIdle' && !R.onRoof) dmg *= 0.3; // 屋顶伏击时从地面打很难打到
  dmg = Math.round(dmg);
  e.hp -= dmg;
  e.hitFlash = 0.15;
  R.damageDealt += dmg;
  R.combo++;
  R.comboT = 2.2;
  R.maxCombo = Math.max(R.maxCombo, R.combo);
  if (knock && e.kind !== 'gongsun') e.vel.add(knock);
  else if (knock) e.vel.addScaledVector(knock, 0.35);
  floatText(crit ? `${dmg}!` : `${dmg}`, v1.copy(e.pos).setY(e.pos.y + e.height + 0.2), crit ? 'crit' : 'dmg');
  fx(opts.heavy ? 'spark' : 'spark', v1.copy(e.pos).setY(e.pos.y + 1.0), opts.heavy ? 14 : 7, opts.heavy ? 1.4 : 1);
  if (!opts.quiet) {
    sfx.hit(opts.heavy);
    hitstop(opts.heavy ? 0.07 : 0.04);
    shake(opts.heavy ? 0.35 : 0.15);
  }
  if (Math.random() < 0.35) spawnPickup('copper', e.pos, 1 + Math.floor(Math.random() * 2));
  if (e.kind !== 'minion' && Math.random() < 0.12) tongSay('bossHit', 'cheer');
  if (e.hp <= 0) killEnemy(e);
  else if (e.kind === 'minion' && e.ai !== 'stunned' && e.ai !== 'dizzy') {
    e.ai = 'hit';
    e.aiT = 0;
    e.anim.state = 'hit';
    e.anim.t = 0;
    e.anim.face = 'hurt';
  }
  return dmg;
}

export function killEnemy(e: EnemyState) {
  e.hp = 0;
  e.alive = false;
  e.ai = 'dead';
  e.anim.state = 'dead';
  e.anim.t = 0;
  e.anim.face = 'dizzy';
  if (e.telegraph) {
    const t = R.telegraphs.find((x) => x.id === e.telegraph);
    if (t) t.alive = false;
  }
  spawnPickup('copper', e.pos, e.kind === 'minion' ? 4 : 12);
  spawnPickup('silver', e.pos, e.kind === 'minion' ? 1 : 5);
  fx('gold', v1.copy(e.pos).setY(1), 30, 2);
  shake(0.5);
  hitstop(0.12);
  R.slowmo = e.kind === 'minion' ? 0 : 0.8;
  sfx.gong();
  if (e.kind === 'ji') floatText('我姬无命……竟然……', v1.copy(e.pos).setY(e.pos.y + 2.4), 'shout', 2.5);
  if (e.kind === 'gongsun') floatText('乌龙……真是乌龙啊……', v1.copy(e.pos).setY(e.pos.y + 3), 'shout', 2.5);
}

// ---------------- 玩家 ----------------
export function damagePlayer(amount: number, from: THREE.Vector3, knockPower = 6) {
  if (R.playerInvuln > 0 || R.stage === 'victory' || R.stage === 'defeat' || R.stage === 'title') return false;
  const h = R.heroes[R.active];
  const dmg = Math.round(amount);
  h.hp = Math.max(0, h.hp - dmg);
  R.damageTaken += dmg;
  R.playerInvuln = 0.5;
  R.combo = 0;
  v1.copy(R.playerPos).sub(from).setY(0);
  if (v1.lengthSq() < 1e-4) v1.set(0, 0, 1);
  v1.normalize().multiplyScalar(knockPower);
  R.playerVel.x += v1.x;
  R.playerVel.z += v1.z;
  R.playerVel.y = Math.max(R.playerVel.y, 3);
  R.playerAnim.state = 'hit';
  R.playerAnim.t = 0;
  R.playerAnim.face = 'hurt';
  floatText(`-${dmg}`, v2.copy(R.playerPos).setY(R.playerPos.y + 2), 'heal');
  fx('crimson', v2.copy(R.playerPos).setY(R.playerPos.y + 1), 10);
  sfx.hurt();
  shake(0.3);
  if (Math.random() < 0.25) tongSay('hurt');
  if (h.hp <= 0) {
    const next = heroOrder.map((_, i) => heroOrder[(heroOrder.indexOf(R.active) + 1 + i) % 3]).find((id) => R.heroes[id].hp > 0);
    if (next) {
      floatText('撤！换人！', v2.copy(R.playerPos).setY(R.playerPos.y + 2.4), 'shout', 1.4);
      switchHero(next, true);
    }
  }
  return true;
}

export function switchHero(id: typeof R.active, forced = false) {
  if (id === R.active || R.heroes[id].hp <= 0) return false;
  R.active = id;
  R.playerAnim.state = 'idle';
  R.playerAnim.t = 0;
  R.playerAnim.face = 'normal';
  R.playerInvuln = Math.max(R.playerInvuln, forced ? 1.0 : 0.3);
  fx('dust', R.playerPos, 18, 1.2);
  sfx.drum();
  return true;
}

// ---------------- 家具 ----------------
export function damageProp(p: PropState, amount: number, impulse?: THREE.Vector3) {
  if (!p.alive || !p.body) return;
  if (impulse) {
    p.body.applyImpulse({ x: impulse.x, y: impulse.y, z: impulse.z }, true);
    p.flungT = 2.5;
  }
  if (amount <= 0) return;
  p.hp -= amount;
  if (p.hp <= 0) breakProp(p);
}

export function breakProp(p: PropState) {
  if (!p.alive) return;
  const t = p.body?.translation();
  const pos = t ? new THREE.Vector3(t.x, t.y, t.z) : new THREE.Vector3();
  p.alive = false;
  R.ver.props++;
  R.propsBroken++;
  const inside = inHallXZ(pos.x, pos.z);
  if (inside) R.integrity = Math.max(0, R.integrity - p.value);
  if (p.kind === 'jar') {
    fx('wine', pos, 26, 1.2);
    sfx.jar();
    R.puddles.push({ id: nid(), pos: new THREE.Vector3(pos.x, 0.02, pos.z), radius: 1.6, life: 14 });
    if (inside) tongSay('jar', 'stomp');
  } else {
    fx('splinter', pos, p.kind === 'table' ? 34 : 20, 1.3);
    fx('dust', pos, 10, 1);
    sfx.wood();
    if (inside) tongSay('prop', Math.random() < 0.5 ? 'facepalm' : 'stomp');
  }
  spawnPickup('silver', pos, p.kind === 'table' ? 2 : 1);
  if (inside) floatText(`完好度 -${p.value}%`, pos.clone().setY(pos.y + 1.2), 'heal', 1.2);
  if (R.integrity <= 30 && R.integrity + p.value > 30) tongSay('low', 'stomp', true);
}

/** 扇形近战 / 气浪判定：敌人 + 家具 */
export function areaHit(o: {
  origin: THREE.Vector3;
  yaw: number;
  range: number;
  arc: number; // 全角（弧度），>= 2π 为圆形
  dmg: number;
  knock: number;
  lift?: number;
  propImpulse: number;
  propDmg: number;
  heavy?: boolean;
  onHit?: (e: EnemyState) => void;
  yRange?: number;
}) {
  const fwdX = Math.sin(o.yaw);
  const fwdZ = Math.cos(o.yaw);
  let hits = 0;
  const yR = o.yRange ?? 2.2;
  for (const e of R.enemies) {
    if (!e.alive) continue;
    v1.copy(e.pos).sub(o.origin);
    const dy = v1.y;
    v1.y = 0;
    const d = v1.length();
    if (d > o.range + e.radius || Math.abs(dy) > yR + e.height * 0.5) continue;
    if (o.arc < Math.PI * 2 && d > 0.3) {
      const dot = (v1.x * fwdX + v1.z * fwdZ) / d;
      if (dot < Math.cos(o.arc / 2)) continue;
    }
    const n = d > 0.01 ? v1.clone().divideScalar(d) : new THREE.Vector3(fwdX, 0, fwdZ);
    const knock = n.multiplyScalar(o.knock).setY(o.lift ?? 0);
    damageEnemy(e, o.dmg, knock, { heavy: o.heavy, quiet: hits > 0 });
    o.onHit?.(e);
    hits++;
  }
  for (const p of R.props.values()) {
    if (!p.alive || !p.body) continue;
    const t = p.body.translation();
    v1.set(t.x - o.origin.x, 0, t.z - o.origin.z);
    const dy = t.y - o.origin.y;
    const d = v1.length();
    if (d > o.range + 0.5 || Math.abs(dy) > yR) continue;
    if (o.arc < Math.PI * 2 && d > 0.3) {
      const dot = (v1.x * fwdX + v1.z * fwdZ) / d;
      if (dot < Math.cos(o.arc / 2)) continue;
    }
    const n = d > 0.01 ? v1.divideScalar(d) : v1.set(fwdX, 0, fwdZ);
    const mass = p.body.mass();
    const imp = new THREE.Vector3(n.x * o.propImpulse * mass, (o.lift ?? 2) * 0.4 * mass + o.propImpulse * 0.25 * mass, n.z * o.propImpulse * mass);
    p.body.applyTorqueImpulse({ x: (Math.random() - 0.5) * mass * 2, y: (Math.random() - 0.5) * mass * 2, z: (Math.random() - 0.5) * mass * 2 }, true);
    p.hitCd = 0;
    damageProp(p, o.propDmg, imp);
  }
  return hits;
}

// ---------------- 投射物 ----------------
export function spawnProjectile(p: Omit<Projectile, 'id' | 'hitSet' | 'alive' | 'spin'>) {
  R.projectiles.push({ ...p, id: nid(), hitSet: new Set(), alive: true, spin: 0 });
}

export function updateProjectiles(dt: number) {
  for (const p of R.projectiles) {
    if (!p.alive) continue;
    p.life -= dt;
    if (p.life <= 0) {
      p.alive = false;
      continue;
    }
    if (p.kind === 'drumstick') p.vel.y -= 14 * dt;
    p.pos.addScaledVector(p.vel, dt);
    p.spin += dt * 12;
    if (p.kind === 'drumstick') {
      if (p.pos.y <= 0.15) {
        p.alive = false;
        R.pickups.push({ id: nid(), kind: 'drumstick', pos: p.pos.clone().setY(0.3), vel: new THREE.Vector3(), t: 0, alive: true, fixed: true });
      }
      continue;
    }
    if (p.owner === 'player') {
      for (const e of R.enemies) {
        if (!e.alive || p.hitSet.has(e.id)) continue;
        v1.copy(e.pos).setY(e.pos.y + e.height * 0.5).sub(p.pos);
        if (v1.length() < e.radius + p.radius + 0.3) {
          p.hitSet.add(e.id);
          damageEnemy(e, p.dmg, p.vel.clone().setY(0).normalize().multiplyScalar(1.5), { quiet: false });
          if (p.glyph) {
            e.philosophy = Math.min(100, e.philosophy + (p.dmg > 20 ? 9 : 5));
            if (e.philosophy >= 100 && e.dizzy <= 0 && e.kind !== 'minion') triggerPhilosophy(e);
          }
          if (p.kind !== 'palm') p.alive = false;
          break;
        }
      }
      // 字弹打到家具：轻微推动
      if (p.alive) {
        for (const pr of R.props.values()) {
          if (!pr.alive || !pr.body) continue;
          const t = pr.body.translation();
          if (Math.abs(t.x - p.pos.x) < 0.6 && Math.abs(t.z - p.pos.z) < 0.6 && Math.abs(t.y - p.pos.y) < 1) {
            damageProp(pr, 4, p.vel.clone().normalize().multiplyScalar(pr.body.mass() * 1.2));
            p.alive = false;
            break;
          }
        }
      }
    } else {
      v1.copy(R.playerPos).setY(R.playerPos.y + 0.9).sub(p.pos);
      if (!p.hitSet.has(0) && v1.length() < 0.55 + p.radius) {
        p.hitSet.add(0);
        damagePlayer(p.dmg, p.pos.clone().sub(p.vel), p.kind === 'palm' ? 12 : 4);
        if (p.kind === 'knife') p.alive = false;
      }
      if (p.kind === 'palm') {
        // 隔空掌风：一路轰飞家具
        for (const pr of R.props.values()) {
          if (!pr.alive || !pr.body || p.hitSet.has(-pr.body.handle - 1)) continue;
          const t = pr.body.translation();
          v2.set(t.x - p.pos.x, t.y - p.pos.y, t.z - p.pos.z);
          if (v2.length() < p.radius + 0.7) {
            p.hitSet.add(-pr.body.handle - 1);
            const m = pr.body.mass();
            const dir = p.vel.clone().normalize();
            damageProp(pr, 30, new THREE.Vector3(dir.x * m * 12, m * 5, dir.z * m * 12));
          }
        }
      }
    }
    if (p.pos.y < -1 || Math.abs(p.pos.x) > 40 || Math.abs(p.pos.z) > 40) p.alive = false;
  }
  if (R.projectiles.length > 80) R.projectiles = R.projectiles.filter((p) => p.alive);
}

export function triggerPhilosophy(e: EnemyState) {
  e.dizzy = 3;
  e.philosophy = 0;
  e.ai = 'dizzy';
  e.aiT = 0;
  e.anim.state = 'dizzy';
  e.anim.face = 'dizzy';
  if (e.telegraph) {
    const t = R.telegraphs.find((x) => x.id === e.telegraph);
    if (t) t.alive = false;
  }
  floatText('是谁杀了我，而我又杀了谁？', v1.copy(e.pos).setY(e.pos.y + e.height + 0.6), 'shout', 2.8);
  const self = Math.round(e.maxHp * 0.12);
  e.hp -= self;
  R.damageDealt += self;
  floatText(`哲学宕机 -${self}`, v1.copy(e.pos).setY(e.pos.y + e.height + 0.1), 'crit', 1.6);
  sfx.chant();
  shake(0.3);
  if (e.hp <= 0) killEnemy(e);
}

// ---------------- 拾取物 ----------------
export function spawnPickup(kind: Pickup['kind'], at: THREE.Vector3, n = 1) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 1.5 + Math.random() * 2.5;
    R.pickups.push({
      id: nid(),
      kind,
      pos: new THREE.Vector3(at.x, Math.max(at.y, 0) + 0.8, at.z),
      vel: new THREE.Vector3(Math.cos(a) * s, 4 + Math.random() * 3, Math.sin(a) * s),
      t: 0,
      alive: true,
      fixed: false,
    });
  }
}

const VALUE = { copper: 1, silver: 5, yuanbao: 50, drumstick: 0 };

export function updatePickups(dt: number) {
  const pp = R.playerPos;
  for (const c of R.pickups) {
    if (!c.alive) continue;
    c.t += dt;
    if (!c.fixed) {
      c.vel.y -= 18 * dt;
      c.pos.addScaledVector(c.vel, dt);
      const floor = c.pos.y > 2.9 && inHallXZ(c.pos.x, c.pos.z) && c.pos.z < -5.6 ? 3.25 : 0.12;
      if (c.pos.y < floor) {
        c.pos.y = floor;
        c.vel.y *= -0.35;
        c.vel.x *= 0.6;
        c.vel.z *= 0.6;
        if (Math.abs(c.vel.y) < 0.6) c.fixed = c.t > 0.6;
      }
    }
    v1.copy(pp).setY(pp.y + 0.6).sub(c.pos);
    const d = v1.length();
    const magnet = c.kind === 'drumstick' ? 1.4 : c.kind === 'yuanbao' ? 2.2 : 3.6;
    if (c.t > 0.45 && d < magnet) {
      // 自动磁吸
      c.fixed = true;
      c.pos.addScaledVector(v1.normalize(), Math.min(d, dt * (8 + (magnet - d) * 6)));
      if (d < 0.5) {
        c.alive = false;
        if (c.kind === 'drumstick') {
          const h = R.heroes[R.active];
          const heal = Math.min(35, h.maxHp - h.hp);
          h.hp += heal;
          floatText(`+${Math.round(heal)} 鸡腿`, pp.clone().setY(pp.y + 2.1), 'heal', 1.2);
          sfx.pickup();
        } else {
          R.coins += VALUE[c.kind];
          if (c.kind === 'yuanbao') {
            floatText('+50 大元宝！', pp.clone().setY(pp.y + 2.2), 'coin', 1.4);
            fx('gold', c.pos, 20, 1.4);
          }
          sfx.coin();
        }
      }
    }
  }
  if (R.pickups.length > 160) R.pickups = R.pickups.filter((c) => c.alive);
}

export function updatePuddles(dt: number) {
  R.speedBuff = 0;
  for (const p of R.puddles) {
    p.life -= dt;
    if (p.life > 0 && Math.abs(R.playerPos.y - p.pos.y) < 0.6 && v1.copy(R.playerPos).setY(p.pos.y).distanceTo(p.pos) < p.radius) R.speedBuff = 1;
  }
  R.puddles = R.puddles.filter((p) => p.life > 0);
}

export function updateTelegraphs(dt: number) {
  for (const t of R.telegraphs) t.t += dt;
  R.telegraphs = R.telegraphs.filter((t) => t.alive && t.t < t.dur + 0.1);
}
