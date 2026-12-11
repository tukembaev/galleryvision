// Прогресс маршрута в localStorage: пройденные узлы, награды, просмотренные картины, интервальное повторение (Лейтнер).
import { NODES, NBY, SECTIONS } from "./data.js";
const KEY = "hg-path-v1";
const DAY = 864e5;
export const BOXES = [0, 0, 1, 3, 7, 16]; // интервалы в днях для коробок 1–5
export const BOX_NAMES = ["", "Новая", "Знакомая", "Уверенно", "Хорошо", "Мастер"];
const fresh = () => ({ v: 1, done: {}, attempts: {}, xp: 0, coins: 120, seen: {}, boxes: {}, unlockAll: false, log: [], days: {} });
export let S = load();
export function load() { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 1) return Object.assign(fresh(), s); } catch (e) {} return fresh(); }
export function save() { localStorage.setItem(KEY, JSON.stringify(S)); }
export function reset() { S = fresh(); save(); return S; }
export const isDone = (id) => !!S.done[id];
export function current() { return NODES.find((n) => !S.done[n.id]) || null; }
export function status(n) {
  if (S.done[n.id]) return "done"; const c = current(); if (c && c.id === n.id) return "current";
  return S.unlockAll ? "available" : "locked";
}
export function lockReason(n) {
  const sec = SECTIONS[n.si]; const prevSec = SECTIONS[n.si - 1];
  if (prevSec && !S.done[prevSec.nodes[prevSec.nodes.length - 1].id]) return "Откроется после испытания раздела " + prevSec.n;
  const prev = sec.nodes[n.i - 1]; return prev ? "Сначала пройдите «" + prev.title + "»" : "";
}
export function secProgress(sec) { const d = sec.nodes.filter((n) => S.done[n.id]).length; return { done: d, total: sec.nodes.length, pct: d / sec.nodes.length }; }
export function secStatus(sec) {
  if (S.done[sec.nodes[sec.nodes.length - 1].id]) return "done";
  const c = current(); if (c && c.si === SECTIONS.indexOf(sec)) return "active";
  return S.unlockAll ? "open" : "locked";
}
export function overall() { const d = NODES.filter((n) => S.done[n.id]).length; return { done: d, total: NODES.length, pct: d / NODES.length }; }
export function canOpen(n) { const st = status(n); return st !== "locked"; }
const today = () => new Date().toISOString().slice(0, 10);
function touchDay() { S.days[today()] = (S.days[today()] || 0) + 1; }
export function streak() { let k = 0; const d = new Date(); for (;;) { const key = d.toISOString().slice(0, 10); if (!S.days[key]) break; k++; d.setDate(d.getDate() - 1); } return k; }

export function introduce(pids, nodeId, now = Date.now(), ok) {
  for (const pid of pids) {
    if (!S.seen[pid]) S.seen[pid] = { first: now, hist: [] };
    S.seen[pid].hist.push(ok === false ? { t: now, k: "lesson", node: nodeId, ok: false } : { t: now, k: "lesson", node: nodeId });
    if (!S.boxes[pid]) S.boxes[pid] = { box: 1, due: now };
  }
}
export function complete(nodeId, res) {
  const n = NBY[nodeId]; const first = !S.done[nodeId]; const now = Date.now();
  const xp = first ? (n.type === "challenge" ? 40 : 15) : 5, coins = first ? (n.type === "challenge" ? 30 : 10) : 2;
  S.done[nodeId] = { at: (S.done[nodeId] && S.done[nodeId].at) || now, last: now, score: res.score, total: res.total, count: ((S.done[nodeId] && S.done[nodeId].count) || 0) + 1 };
  S.xp += xp; S.coins += coins; introduce(res.pids || [], nodeId, now); touchDay();
  S.log.unshift({ t: now, node: nodeId, ok: true, score: res.score, total: res.total }); S.log.length = Math.min(S.log.length, 60);
  save();
  const sectionDone = n.last && first; const next = SECTIONS[n.si + 1];
  return { xp, coins, first, sectionDone, nextSection: sectionDone && next ? next : null };
}
export function fail(nodeId, res) {
  S.attempts[nodeId] = (S.attempts[nodeId] || 0) + 1; introduce(res.pids || [], nodeId, Date.now(), false); touchDay();
  S.log.unshift({ t: Date.now(), node: nodeId, ok: false, score: res.score, total: res.total }); save();
}
export function bumpAttempt(nodeId) { S.attempts[nodeId] = (S.attempts[nodeId] || 0) + 1; save(); }
export function due(now = Date.now()) { return Object.entries(S.boxes).filter(([, b]) => b.due <= now).sort((a, b) => a[1].due - b[1].due).map(([pid]) => pid); }
export function nextDue() { const d = Object.values(S.boxes).map((b) => b.due).filter((t) => t > Date.now()); return d.length ? Math.min(...d) : null; }
export function grade(pid, ok, kind, now = Date.now()) {
  const b = S.boxes[pid] || (S.boxes[pid] = { box: 1, due: now });
  b.box = ok ? Math.min(5, b.box + 1) : 1; b.due = now + Math.max(BOXES[b.box] * DAY, ok ? 0 : 0) + (ok && BOXES[b.box] === 0 ? 10 * 6e4 : 0);
  if (!S.seen[pid]) S.seen[pid] = { first: now, hist: [] };
  S.seen[pid].hist.push({ t: now, k: kind || "review", ok }); touchDay();
  if (ok) S.xp += 2; save(); return b;
}
// --- dev ---
export function devUnlock(on) { S.unlockAll = on; save(); }
export function devCompleteThrough(si, picker) {
  for (const n of NODES) { if (n.si > si) break; if (!S.done[n.id]) complete(n.id, { score: n.type === "challenge" ? 8 : 3, total: n.type === "challenge" ? 8 : 3, pids: picker ? picker(n) : [] }); }
}
export function devAgeReviews(days) { for (const b of Object.values(S.boxes)) b.due -= days * DAY; for (const s of Object.values(S.seen)) s.first -= days * DAY; save(); }
