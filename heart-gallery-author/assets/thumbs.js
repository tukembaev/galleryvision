import { scene } from "./art.js";
import { genArt } from "./gen.js";
const cache = {};
export function thumb(w) {
  if (cache[w.id]) return cache[w.id];
  const [k, v] = w.th.split(":");
  return (cache[w.id] = k === "img" ? "assets/img/starry.webp" : k === "s" ? scene(v, w.id, "", 320, 220) : genArt("gen:" + v + ":" + w.id));
}
