// Экономика магазина: монеты, осколки, коллекция, очки стиля по направлениям, открытые пути. Всё в localStorage.
import { WORKS, BY_ID, RAR, MOVE, MOVES, PATH_POINTS, PATH_PRICE, PACK, packPool, RORDER, ACH, EPOCHS } from "./data.js";
const KEY = "hg-store-v2";
const START_OWNED = ["pearl", "milkmaid", "starry", "sunrise", "galette", "waterlilies", "parasol", "pissarro", "rainyday", "folies", "gris", "vollard", "braque",
  "demoiselles", "musicians", "guernica", "bee", "elephants", "son", "treachery", "wanderer", "ermine", "kandinsky"];
const DAY = 864e5;
function fresh() {
  const t0 = Date.now() - 21 * DAY;
  const owned = {}; const pts = {};
  START_OWNED.forEach((id, i) => { owned[id] = { n: 1, t: t0 + i * 3600e3 }; const w = BY_ID[id]; pts[w.mov] = (pts[w.mov] || 0) + w.pts; });
  owned.pearl.n = 2; owned.sunrise.n = 3;
  return { v: 2, coins: 3200, shards: 180, owned, pts, paths: { cubism: { t: t0 + 2 * DAY } }, hist: [], packs: 2, shardsEarned: 35, noteSeen: false, ach: { path1: t0 + 2 * DAY } };
}
export let S = load();
function load() { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 2) return Object.assign(fresh(), s); } catch (e) {} return fresh(); }
export function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
export function reset() { S = fresh(); initAch(); save(); return S; }

export const owns = (id) => !!S.owned[id];
export const ptsOf = (m) => S.pts[m] || 0;
export const pathOpen = (m) => !!S.paths[m];
export const pathReady = (m) => !MOVE[m].noPath && !pathOpen(m) && ptsOf(m) >= PATH_POINTS;
export const ownedIn = (m) => WORKS.filter((w) => w.mov === m && S.owned[w.id]).length;
export const totalIn = (m) => WORKS.filter((w) => w.mov === m).length;
function log(kind, text) { S.hist.unshift({ t: Date.now(), kind, text }); S.hist = S.hist.slice(0, 40); }

// Выдать картину: новая — очки стиля её направления, повтор — осколки (автоматически)
function grant(w) {
  const o = S.owned[w.id];
  if (o) { o.n++; const sh = RAR[w.rarity].dup; S.shards += sh; S.shardsEarned = (S.shardsEarned || 0) + sh; return { isNew: false, shards: sh, w }; }
  S.owned[w.id] = { n: 1, t: Date.now() }; S.pts[w.mov] = (S.pts[w.mov] || 0) + w.pts;
  return { isNew: true, pts: w.pts, mov: MOVE[w.mov].short, movKey: w.mov, w };
}
// Покупка конкретной картины монетами или осколками
export function buyWork(id, cur, price) {
  const w = BY_ID[id]; if (!w || S.owned[id]) return { ok: false, err: "Уже в коллекции" };
  if (cur === "coins" ? S.coins < price : S.shards < price) return { ok: false, err: "Не хватает " + (cur === "coins" ? "монет" : "осколков") };
  if (cur === "coins") S.coins -= price; else S.shards -= price;
  const res = grant(w); log("buy", "«" + w.title + "» за " + price + (cur === "coins" ? " монет" : " осколков")); save(); checkAch(); return { ok: true, res };
}
// Реальные шансы пака: если в пуле нет какой-то редкости, её шанс переходит к ближайшей доступной
function byRarity(p) { const by = {}; packPool(p).forEach((w) => (by[w.rarity] ||= []).push(w)); return by; }
function nearest(by, r) { if (by[r]) return r; const i = RORDER.indexOf(r); for (let d = 1; d < 5; d++) { if (by[RORDER[i - d]]) return RORDER[i - d]; if (by[RORDER[i + d]]) return RORDER[i + d]; } return null; }
export function effOdds(p) { const by = byRarity(p); const e = {}; for (const r of RORDER) { const n = nearest(by, r); if (n) e[n] = (e[n] || 0) + p.odds[r]; } return e; }
export function guaranteeOk(p) { if (!p.guarantee) return null; const by = byRarity(p); const gi = RORDER.indexOf(p.guarantee); return RORDER.some((r) => RORDER.indexOf(r) >= gi && by[r]) ? p.guarantee : null; }
export function roll(p) {
  const by = byRarity(p); const pick = (arr, out) => { const c = arr.filter((w) => !out.includes(w)); const a = c.length ? c : arr; return a[(Math.random() * a.length) | 0]; };
  const out = [];
  for (let i = 0; i < p.count; i++) { let x = Math.random() * 100, r = "common"; for (const k of RORDER) { x -= p.odds[k]; if (x <= 0) { r = k; break; } } out.push(pick(by[nearest(by, r)], out)); }
  const g = guaranteeOk(p);
  if (g) { const gi = RORDER.indexOf(g); if (!out.some((w) => RORDER.indexOf(w.rarity) >= gi)) { const r = RORDER.find((k) => RORDER.indexOf(k) >= gi && by[k]); out[out.length - 1] = pick(by[r], out); } }
  return out.sort((a, b) => RORDER.indexOf(a.rarity) - RORDER.indexOf(b.rarity));
}
export function buyPack(id) {
  const p = PACK[id]; if (S.coins < p.price) return { ok: false, err: "Не хватает монет" };
  S.coins -= p.price; const list = roll(p); const results = list.map(grant); S.packs = (S.packs || 0) + 1;
  const fresh = results.filter((r) => r.isNew).length;
  log("pack", "Пак «" + p.name + "»: новых " + fresh + " из " + results.length); save(); const ach = checkAch(); return { ok: true, results, ach };
}
export function unlockPath(m) {
  if (!pathReady(m)) return { ok: false, err: "Нужно " + PATH_POINTS + " очков стиля" };
  if (S.coins < PATH_PRICE) return { ok: false, err: "Не хватает монет" };
  S.coins -= PATH_PRICE; S.paths[m] = { t: Date.now() }; // очки стиля не тратятся
  log("path", "Открыт учебный путь «" + MOVE[m].name + "»"); save(); const ach = checkAch(); return { ok: true, ach };
}
export function stats() {
  const ids = Object.keys(S.owned); const ws = ids.map((id) => BY_ID[id]).filter(Boolean);
  const byMov = {}; ws.forEach((w) => (byMov[w.mov] = (byMov[w.mov] || 0) + 1));
  const arts = {}; WORKS.forEach((w) => { const a = (arts[w.artist] ||= [0, 0]); a[1]++; if (S.owned[w.id]) a[0]++; });
  const multi = Object.entries(arts).filter(([, v]) => v[1] >= 3);
  const best = multi.map(([, v]) => v).sort((a, b) => b[0] / b[1] - a[0] / a[1])[0] || [0, 3];
  return { owned: ws.length, byMov, movs: Object.keys(byMov).length, leg: ws.filter((w) => w.rarity === "legendary").length,
    epochs: new Set(ws.map((w) => w.epoch)).size, paths: Object.keys(S.paths).length, fullArtist: multi.some(([, v]) => v[0] === v[1]), bestArtist: best };
}
// Возвращает список только что полученных достижений
export function checkAch() { const x = stats(); const got = []; for (const a of ACH) if (!S.ach[a.id] && a.test(S, x)) { S.ach[a.id] = Date.now(); got.push(a); } if (got.length) save(); return got; }
export function dev(kind, arg) {
  if (kind === "coins") S.coins += 1000;
  if (kind === "shards") S.shards += 300;
  if (kind === "pts") S.pts[arg] = (S.pts[arg] || 0) + 25;
  save();
}

// Достижения, выполненные стартовой (мок) коллекцией, считаются полученными заранее — без всплывающих уведомлений
function initAch() { if (S.achInit) return; const x = stats(); for (const a of ACH) if (!S.ach[a.id] && a.test(S, x)) S.ach[a.id] = Date.now() - 20 * DAY; S.achInit = true; save(); }
initAch();
