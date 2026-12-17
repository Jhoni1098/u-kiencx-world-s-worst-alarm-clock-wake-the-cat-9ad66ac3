// World's Worst Alarm Clock: Wake the Cat
// One caption-free funny picture, drawn entirely in code (Node stdlib only).
// A hopeless little alarm clock — bells clanging, megaphone blasting,
// kept upright only by a coffee drip — tries everything on an orange cat
// who is wearing earmuffs and could not care less.

import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const OUT = process.env.OUTPUT_PATH || "/output/entry.png";
const W = 1024;
const SS = 2; // supersample, then box-downsample for smooth edges
const CW = W * SS;

// ---------- tiny raster canvas ----------
type RGB = [number, number, number];
type Paint = RGB | [RGB, RGB]; // solid, or vertical gradient top->bottom

const buf = new Uint8ClampedArray(CW * CW * 4);

// Optional clip region (1024-space test), e.g. to keep the sunrise
// inside the window frame.
let clipFn: ((x: number, y: number) => boolean) | null = null;

function hex(h: string): RGB {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function blend(x: number, y: number, c: RGB, a: number) {
  if (x < 0 || y < 0 || x >= CW || y >= CW || a <= 0) return;
  const i = (y * CW + x) * 4;
  const ia = 1 - a;
  buf[i] = c[0] * a + buf[i] * ia;
  buf[i + 1] = c[1] * a + buf[i + 1] * ia;
  buf[i + 2] = c[2] * a + buf[i + 2] * ia;
  buf[i + 3] = 255;
}

// Fill every supersampled pixel inside bbox (in 1024-space) where test() holds.
// test receives coordinates in 1024-space.
function fill(
  x0: number, y0: number, x1: number, y1: number,
  paint: Paint, alpha: number,
  test: (x: number, y: number) => boolean,
) {
  const sx0 = Math.max(0, Math.floor(x0 * SS)), sx1 = Math.min(CW - 1, Math.ceil(x1 * SS));
  const sy0 = Math.max(0, Math.floor(y0 * SS)), sy1 = Math.min(CW - 1, Math.ceil(y1 * SS));
  const grad = Array.isArray(paint[0]);
  const top = (grad ? paint[0] : paint) as RGB;
  const bot = (grad ? paint[1] : paint) as RGB;
  const span = Math.max(1, y1 - y0);
  for (let sy = sy0; sy <= sy1; sy++) {
    const y = (sy + 0.5) / SS;
    const t = Math.min(1, Math.max(0, (y - y0) / span));
    const c: RGB = [
      top[0] + (bot[0] - top[0]) * t,
      top[1] + (bot[1] - top[1]) * t,
      top[2] + (bot[2] - top[2]) * t,
    ];
    for (let sx = sx0; sx <= sx1; sx++) {
      const x = (sx + 0.5) / SS;
      if (test(x, y) && (!clipFn || clipFn(x, y))) blend(sx, sy, c, alpha);
    }
  }
}

const INK = hex("#4a2c1a"); // warm cartoon outline

function ellipse(cx: number, cy: number, rx: number, ry: number, paint: Paint, alpha = 1, rot = 0, outline = 0) {
  if (outline > 0) ellipse(cx, cy, rx + outline, ry + outline, INK, alpha, rot, 0);
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const ext = Math.max(rx, ry) + 2;
  fill(cx - ext, cy - ext, cx + ext, cy + ext, paint, alpha, (x, y) => {
    const dx = x - cx, dy = y - cy;
    const u = (dx * cos + dy * sin) / rx;
    const v = (-dx * sin + dy * cos) / ry;
    return u * u + v * v <= 1;
  });
}

function circle(cx: number, cy: number, r: number, paint: Paint, alpha = 1, outline = 0) {
  ellipse(cx, cy, r, r, paint, alpha, 0, outline);
}

// Thick round-capped line.
function capsule(x1: number, y1: number, x2: number, y2: number, w: number, paint: Paint, alpha = 1, outline = 0) {
  if (outline > 0) capsule(x1, y1, x2, y2, w + outline * 2, INK, alpha, 0);
  const r = w / 2;
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;
  fill(Math.min(x1, x2) - r - 2, Math.min(y1, y2) - r - 2,
       Math.max(x1, x2) + r + 2, Math.max(y1, y2) + r + 2, paint, alpha, (x, y) => {
    let t = ((x - x1) * dx + (y - y1) * dy) / len2;
    t = Math.min(1, Math.max(0, t));
    const px = x1 + dx * t - x, py = y1 + dy * t - y;
    return px * px + py * py <= r * r;
  });
}

function poly(points: [number, number][], paint: Paint, alpha = 1, outline = 0) {
  if (outline > 0) {
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length];
      capsule(a[0], a[1], b[0], b[1], outline * 2, INK, alpha);
    }
  }
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  fill(Math.min(...xs) - 2, Math.min(...ys) - 2, Math.max(...xs) + 2, Math.max(...ys) + 2,
    paint, alpha, (x, y) => {
      let inside = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [xi, yi] = points[i], [xj, yj] = points[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
      return inside;
    });
}

function roundRect(x: number, y: number, w: number, h: number, r: number, paint: Paint, alpha = 1, outline = 0) {
  if (outline > 0) roundRect(x - outline, y - outline, w + outline * 2, h + outline * 2, r + outline, INK, alpha, 0);
  fill(x - 2, y - 2, x + w + 2, y + h + 2, paint, alpha, (px, py) => {
    const qx = Math.max(x + r - px, px - (x + w - r), 0);
    const qy = Math.max(y + r - py, py - (y + h - r), 0);
    return px >= x && px <= x + w && py >= y && py <= y + h && qx * qx + qy * qy <= r * r;
  });
}

// Stroked arc (angles in radians, 0 = east, positive clockwise on screen).
function arc(cx: number, cy: number, r: number, a0: number, a1: number, w: number, paint: Paint, alpha = 1) {
  fill(cx - r - w, cy - r - w, cx + r + w, cy + r + w, paint, alpha, (x, y) => {
    const dx = x - cx, dy = y - cy;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (Math.abs(d - r) > w / 2) return false;
    let a = Math.atan2(dy, dx);
    let s = a0, e = a1;
    while (a < s) a += Math.PI * 2;
    while (e < s) e += Math.PI * 2;
    return a <= e;
  });
}

// Curved thick stroke through points. All outline passes first, then all
// fill passes, so segment joints don't paint dark bands over the fill.
function curve(pts: [number, number][], w: number, paint: Paint, alpha = 1, outline = 0) {
  if (outline > 0) {
    for (let i = 0; i < pts.length - 1; i++) {
      capsule(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], w + outline * 2, INK, alpha);
    }
  }
  for (let i = 0; i < pts.length - 1; i++) {
    capsule(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], w, paint, alpha);
  }
}

function bezier(p0: [number, number], p1: [number, number], p2: [number, number], n = 24): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push([
      u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
      u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
    ]);
  }
  return out;
}

// Teardrop (sweat / drool), tip pointing up, rotated by rot.
function drop(cx: number, cy: number, s: number, paint: Paint, alpha = 1, rot = 0) {
  const cos = Math.cos(rot), sin = Math.sin(rot);
  fill(cx - s * 1.6, cy - s * 1.6, cx + s * 1.6, cy + s * 1.6, paint, alpha, (x, y) => {
    const dx = x - cx, dy = y - cy;
    const u = (dx * cos + dy * sin) / s;
    const v = (-dx * sin + dy * cos) / s;
    // circle bottom + tapering cone to a tip at v = -1.5
    if (v > 0) return u * u + v * v <= 1;
    const half = Math.max(0, 1 + v / 1.5);
    return Math.abs(u) <= half * Math.sqrt(Math.max(0, 1 - (v + 0.4) * (v + 0.4) * 0.4));
  });
}

// ---------- palette ----------
const WALL: Paint = [hex("#ffe9c9"), hex("#ffd9a3")];
const FLOOR: Paint = [hex("#c98a52"), hex("#a96a38")];
const RED: Paint = [hex("#f0564a"), hex("#c93327")];
const GOLD: Paint = [hex("#ffd968"), hex("#eda62b")];
const CREAM: Paint = [hex("#fff8ea"), hex("#ffeecb")];
const ORANGE: Paint = [hex("#ffa53d"), hex("#f07f1d")];
const ORANGE_D = hex("#d96a12");
const BELLY: Paint = [hex("#fff1d6"), hex("#ffe0ae")];
const TEAL: Paint = [hex("#3fb8a6"), hex("#2a8f80")];
const PLUM: Paint = [hex("#7a5fb0"), hex("#5b4390")];
const SKY: Paint = [hex("#ffb35c"), hex("#ff7e67")];
const BLUE = hex("#7ec8e8");

// ---------- room ----------
fill(0, 0, W, W, WALL, 1, () => true);
// soft sun glow from the window side
ellipse(830, 230, 430, 340, hex("#fff3c4"), 0.35);
ellipse(830, 230, 300, 240, hex("#fff8d8"), 0.3);
// floor
fill(0, 786, W, W, FLOOR, 1, (_x, y) => y >= 786);
capsule(0, 788, W, 788, 7, hex("#8a5527"));
for (const fy of [842, 898, 956]) capsule(0, fy, W, fy, 4, hex("#96602f"), 0.55);
for (const [fx, fy] of [[180, 815], [560, 815], [900, 815], [340, 870], [740, 870], [120, 928], [520, 928], [880, 928]] as [number, number][]) {
  capsule(fx, fy - 26, fx, fy + 26, 4, hex("#96602f"), 0.45);
}
// rug
ellipse(540, 902, 470, 104, TEAL, 1, 0, 5);
ellipse(540, 902, 398, 82, hex("#57c9b6"), 1);
ellipse(540, 902, 318, 60, hex("#3fb8a6"), 1);
for (let i = 0; i < 14; i++) {
  const a = (i / 14) * Math.PI * 2;
  circle(540 + Math.cos(a) * 358, 902 + Math.sin(a) * 71, 9, hex("#ffe9a8"), 0.9);
}

// ---------- window with a sun that is already well up ----------
roundRect(700, 56, 272, 330, 120, hex("#8a5a33"), 1, 5);
roundRect(722, 78, 228, 286, 100, SKY, 1);
clipFn = (x, y) => {
  const qx = Math.max(722 + 100 - x, x - (722 + 228 - 100), 0);
  const qy = Math.max(78 + 100 - y, y - (78 + 286 - 100), 0);
  return x >= 722 && x <= 950 && y >= 78 && y <= 364 && qx * qx + qy * qy <= 100 * 100;
};
// sun + rays
for (let i = 0; i < 8; i++) {
  const a = (i / 8) * Math.PI * 2 + 0.4;
  capsule(836 + Math.cos(a) * 62, 196 + Math.sin(a) * 62,
          836 + Math.cos(a) * 88, 196 + Math.sin(a) * 88, 11, hex("#ffe27a"), 0.95);
}
circle(836, 196, 56, [hex("#fff3a0"), hex("#ffd23e")], 1, 4);
// little hills + cloud in the window
ellipse(770, 372, 120, 52, hex("#e8734a"), 1);
ellipse(918, 378, 110, 58, hex("#d95f3d"), 1);
ellipse(772, 128, 46, 20, hex("#fff6e0"), 0.95);
ellipse(800, 116, 34, 18, hex("#fff6e0"), 0.95);
clipFn = null;
// frame cross
capsule(836, 82, 836, 362, 12, hex("#8a5a33"));
capsule(726, 238, 946, 238, 12, hex("#8a5a33"));
// curtains
poly([[700, 60], [772, 60], [748, 300], [712, 386], [688, 300]], [hex("#e85d75"), hex("#c93a55")], 1, 4);
poly([[972, 60], [900, 60], [924, 300], [960, 386], [984, 300]], [hex("#e85d75"), hex("#c93a55")], 1, 4);
capsule(684, 52, 988, 52, 13, hex("#8a5a33"), 1, 3);
circle(684, 52, 15, GOLD, 1, 3);
circle(988, 52, 15, GOLD, 1, 3);
// picture frame on the wall (a tiny fish, no text anywhere)
roundRect(66, 84, 168, 128, 14, hex("#8a5a33"), 1, 4);
roundRect(82, 100, 136, 96, 8, hex("#bfe6f2"), 1);
ellipse(150, 148, 42, 24, hex("#f49c3f"), 1, 0, 3);
poly([[188, 148], [214, 126], [214, 170]], hex("#e87f24"), 1, 3);
circle(132, 142, 5, INK);
arc(112, 150, 10, -0.9, 0.9, 4, INK);

// ---------- the cat's enormous cushion ----------
ellipse(640, 806, 360, 66, hex("#3d2c1e"), 0.22); // ground shadow
ellipse(648, 748, 356, 108, PLUM, 1, 0, 6);
ellipse(648, 724, 330, 92, [hex("#8d70c4"), hex("#6d52a6")], 1);
for (const [px, py] of [[420, 742], [560, 768], [720, 772], [862, 740]] as [number, number][]) {
  circle(px, py, 10, hex("#5b4390"), 0.8);
  circle(px, py, 5, hex("#4a3578"), 0.9);
}
// blanket draped over the cushion edge
poly([[846, 700], [976, 724], [962, 824], [858, 806], [836, 756]], [hex("#f2b84b"), hex("#dd9430")], 1, 4);
for (const sy of [742, 772]) capsule(852, sy, 964, sy + 12, 7, hex("#c93a55"), 0.75);

// ---------- THE CAT: sprawled, blissful, unreachable ----------
// tail curling off the cushion, tip twitching in a dream
curve(bezier([884, 668], [1010, 640], [986, 512]), 52, ORANGE, 1, 5);
curve(bezier([986, 512], [976, 462], [922, 452]), 46, ORANGE, 1, 5);
for (const [tx, ty, ta] of [[958, 590, 0.5], [978, 520, 0.2]] as [number, number, number][]) {
  capsule(tx - 24, ty - 8, tx + 24, ty + 10, 17, ORANGE_D, 0.85);
  void ta;
}
ellipse(918, 450, 30, 26, BELLY, 1, 0.4, 4); // cream tail tip

// far hind leg kicked out
capsule(806, 726, 934, 776, 74, ORANGE, 1, 5);
ellipse(952, 782, 44, 32, ORANGE, 1, 0.35, 5);
for (const toe of [-18, 0, 18]) capsule(978, 764 + toe, 990, 770 + toe, 5, INK, 0.7);

// body: one huge contented loaf, slightly on its side
ellipse(656, 646, 288, 156, ORANGE, 1, -0.06, 6);
// back stripes
for (const [sx, sy, sl] of [[560, 512, 54], [656, 498, 62], [752, 512, 54], [836, 548, 44]] as [number, number, number][]) {
  capsule(sx, sy, sx + 14, sy + sl, 20, ORANGE_D, 0.8);
}
// cream belly rising and falling (drawn mid-breath, nice and round)
ellipse(668, 682, 196, 104, BELLY, 1, -0.05, 4);
// one front paw flopped up in the air, pink toe beans on show
capsule(588, 622, 652, 548, 58, ORANGE, 1, 5);
ellipse(666, 536, 40, 36, BELLY, 1, 0.3, 5);
ellipse(666, 546, 15, 12, hex("#f2759a"), 1);
for (const [tx, ty] of [[640, 522], [664, 514], [688, 522]] as [number, number][]) {
  ellipse(tx, ty, 8, 10, hex("#f2759a"), 1);
}
// near hind paw flopped over the belly
capsule(780, 700, 884, 668, 66, ORANGE, 1, 5);
ellipse(900, 662, 42, 34, BELLY, 1, -0.3, 5);
for (const toe of [-16, 2, 20]) capsule(926, 646 + toe, 938, 650 + toe, 5, INK, 0.7);
// front paw draped over a tiny squashed snooze clock (the last one who tried)
capsule(486, 712, 420, 792, 62, ORANGE, 1, 5);
ellipse(408, 812, 48, 34, BELLY, 1, 0.2, 5);
ellipse(408, 852, 66, 20, hex("#3d2c1e"), 0.25);
ellipse(404, 844, 58, 17, RED, 1, 0, 4); // flattened little clock under the paw
ellipse(404, 838, 44, 12, CREAM, 1);
capsule(404, 838, 428, 832, 5, INK);
capsule(404, 838, 396, 830, 5, INK);

// head, resting sideways, utterly at peace
circle(442, 584, 128, ORANGE, 1, 6);
// ears (one folded flat by sleep)
poly([[356, 500], [330, 398], [432, 452]], ORANGE, 1, 5);
poly([[360, 478], [348, 424], [406, 456]], hex("#ffb3c2"), 1);
poly([[500, 478], [576, 420], [552, 526]], ORANGE, 1, 5);
poly([[508, 480], [548, 448], [536, 508]], hex("#ffb3c2"), 1);
// forehead stripes
for (const sx of [408, 442, 476]) capsule(sx, 470, sx + 4, 502, 13, ORANGE_D, 0.8);
// muzzle
ellipse(442, 646, 76, 52, BELLY, 1);
ellipse(442, 618, 17, 12, hex("#e86a8a"), 1, 0, 3); // nose
arc(420, 634, 22, 0.25, Math.PI * 0.85, 6, INK); // contented mouth curves
arc(464, 634, 22, Math.PI * 0.15, Math.PI * 0.75, 6, INK);
// tongue lolling out, drool bubble forming
ellipse(478, 678, 20, 30, [hex("#ff9db4"), hex("#f2759a")], 1, 0.25, 4);
capsule(478, 656, 482, 692, 4, hex("#d9577e"), 0.8);
circle(500, 722, 15, BLUE, 0.55, 3);
circle(495, 716, 5, hex("#ffffff"), 0.9);
// whiskers, drooping with sleep
for (const [wy, bend] of [[612, 14], [634, 26], [656, 38]] as [number, number][]) {
  curve(bezier([384, wy], [316, wy + bend * 0.4], [262, wy + bend]), 5, hex("#fff6e8"), 0.95);
  curve(bezier([500, wy], [568, wy + bend * 0.4], [622, wy + bend]), 5, hex("#fff6e8"), 0.95);
}
// rosy cheek
ellipse(366, 626, 26, 16, hex("#ff9d7a"), 0.65);
ellipse(518, 626, 26, 16, hex("#ff9d7a"), 0.65);

// earmuffs: the final insult. Band over the head, fat pads over both ears.
arc(442, 584, 138, Math.PI * 1.08, Math.PI * 1.92, 17, hex("#2a8f80"));
ellipse(316, 588, 40, 58, TEAL, 1, 0.12, 5);
ellipse(316, 588, 24, 40, hex("#57c9b6"), 1, 0.12);
ellipse(568, 588, 40, 58, TEAL, 1, -0.12, 5);
ellipse(568, 588, 24, 40, hex("#57c9b6"), 1, -0.12);
// sleep mask pushed up? No — pulled DOWN over the eyes, stars on it.
roundRect(348, 528, 188, 62, 30, [hex("#3b3f7a"), hex("#2c2f5e")], 1, 5);
capsule(348, 556, 322, 560, 10, hex("#2c2f5e"));
capsule(536, 556, 562, 560, 10, hex("#2c2f5e"));
for (const [sx, sy, sr] of [[392, 556, 13], [442, 550, 16], [492, 558, 12]] as [number, number, number][]) {
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? sr : sr * 0.45;
    pts.push([sx + Math.cos(a) * r, sy + Math.sin(a) * r]);
  }
  poly(pts, hex("#ffd968"), 1);
}
// sleep bubbles drifting up from the nose (no letters, just bubbles)
for (const [bx, by, br] of [[548, 478, 11], [592, 412, 16], [646, 338, 23]] as [number, number, number][]) {
  circle(bx, by, br, hex("#7ec8e8"), 0.55);
  circle(bx, by, br - 3, hex("#d6f0fc"), 0.55);
  circle(bx - br * 0.35, by - br * 0.35, br * 0.28, hex("#ffffff"), 0.9);
}

// ---------- THE CLOCK: exhausted, furious, on a coffee drip ----------
// coffee IV stand keeping him going
capsule(66, 250, 66, 828, 11, hex("#7a7f8a"), 1, 3);
capsule(26, 838, 106, 838, 13, hex("#7a7f8a"), 1, 3);
circle(30, 852, 11, hex("#4c5058"), 1, 3);
circle(102, 852, 11, hex("#4c5058"), 1, 3);
capsule(66, 252, 128, 252, 10, hex("#7a7f8a"), 1, 3);
// the bag: pure coffee
roundRect(104, 258, 54, 96, 20, [hex("#a5672f"), hex("#6f3f16")], 1, 4);
roundRect(104, 258, 54, 30, 14, hex("#c98a52"), 0.85);
ellipse(122, 292, 9, 22, hex("#ffffff"), 0.35, 0.2);
for (const [bx, by] of [[122, 318], [142, 334]] as [number, number][]) {
  ellipse(bx, by, 10, 13, hex("#4c2a0e"), 1, 0.4); // coffee beans in the bag
  capsule(bx - 4, by - 9, bx + 5, by + 9, 3, hex("#2e1806"));
}
capsule(131, 354, 131, 384, 8, hex("#7a7f8a"), 1, 2);
// drip tube curving down into the clock's arm
curve(bezier([131, 384], [120, 520], [196, 612]), 7, hex("#d8e6ee"), 0.95, 2);
circle(131, 404, 6, hex("#6f3f16"), 1);
circle(128, 452, 6, hex("#6f3f16"), 1);

// shadow + wobbly legs with big shoes
ellipse(212, 856, 150, 26, hex("#3d2c1e"), 0.25);
capsule(168, 716, 150, 812, 17, hex("#7a7f8a"), 1, 3);
capsule(262, 716, 292, 806, 17, hex("#7a7f8a"), 1, 3);
ellipse(140, 830, 46, 21, [hex("#5b4390"), hex("#43306e")], 1, -0.06, 4);
ellipse(308, 824, 46, 21, [hex("#5b4390"), hex("#43306e")], 1, 0.08, 4);

// left arm hanging limp, IV taped to it; right arm hoisting the megaphone
curve(bezier([104, 612], [66, 668], [92, 726]), 26, RED, 1, 4);
circle(96, 734, 21, CREAM, 1, 4); // glove hand
roundRect(76, 694, 40, 20, 8, hex("#ffe9a8"), 1, 3); // tape patch
curve(bezier([322, 600], [386, 548], [398, 472]), 26, RED, 1, 4);

// bells, mid-clang, with motion arcs
capsule(140, 470, 104, 404, 15, hex("#7a7f8a"), 1, 3);
capsule(292, 470, 330, 404, 15, hex("#7a7f8a"), 1, 3);
ellipse(96, 392, 58, 42, GOLD, 1, -0.6, 5);
ellipse(338, 392, 58, 42, GOLD, 1, 0.6, 5);
ellipse(82, 378, 30, 16, hex("#ffeeb0"), 0.8, -0.6);
ellipse(324, 378, 30, 16, hex("#ffeeb0"), 0.8, 0.6);
capsule(217, 448, 217, 398, 13, hex("#7a7f8a"), 1, 3); // hammer stem
circle(217, 388, 21, RED, 1, 4); // hammer ball
for (const r of [86, 116]) {
  arc(96, 392, r, Math.PI * 0.95, Math.PI * 1.55, 9, hex("#e8873a"), 0.9);
  arc(338, 392, r, Math.PI * 1.45, Math.PI * 2.05, 9, hex("#e8873a"), 0.9);
}
// one bell already gave up and fell off (on the floor, dented)
ellipse(420, 884, 40, 26, GOLD, 1, 0.5, 4);
capsule(396, 866, 428, 890, 6, INK, 0.55);
capsule(448, 866, 470, 850, 9, hex("#7a7f8a"), 1, 2); // its snapped stem

// body: leaning toward the cat with effort
circle(216, 592, 148, RED, 1, 6);
circle(216, 592, 122, CREAM, 1, 4);
// tick dots only — no numerals, no text
for (let i = 0; i < 12; i++) {
  const a = (i / 12) * Math.PI * 2;
  const big = i % 3 === 0;
  circle(216 + Math.cos(a) * 104, 592 + Math.sin(a) * 104, big ? 8 : 5, hex("#8a5a33"), 1);
}
// hands drooping like a moustache of defeat (it is well past seven)
capsule(216, 592, 156, 640, 13, INK);
capsule(216, 592, 282, 636, 10, INK);
circle(216, 592, 13, RED, 1, 3);

// exhausted face: heavy lids, eye bags, one eye twitching
ellipse(166, 540, 27, 24, hex("#ffffff"), 1, 0, 4);
ellipse(268, 540, 27, 24, hex("#ffffff"), 1, 0, 4);
circle(176, 546, 9, INK); // pupils straining toward the cat
circle(278, 546, 9, INK);
circle(179, 542, 3, hex("#ffffff"));
circle(281, 542, 3, hex("#ffffff"));
// lids at half mast
fill(132, 508, 200, 548, hex("#f7d9a8"), 1, (x, y) => {
  const u = (x - 166) / 27, v = (y - 540) / 24;
  return u * u + v * v <= 1 && y < 540 - (x - 166) * 0.18;
});
fill(234, 508, 302, 548, hex("#f7d9a8"), 1, (x, y) => {
  const u = (x - 268) / 27, v = (y - 540) / 24;
  return u * u + v * v <= 1 && y < 536 + (x - 268) * 0.18;
});
arc(166, 556, 26, Math.PI * 0.15, Math.PI * 0.85, 5, hex("#c9a06a")); // eye bags
arc(268, 556, 26, Math.PI * 0.15, Math.PI * 0.85, 5, hex("#c9a06a"));
// angry-tired brows
capsule(138, 504, 192, 520, 11, INK);
capsule(296, 504, 244, 520, 11, INK);
// wide shouting mouth
ellipse(217, 668, 40, 34, hex("#7a2430"), 1, 0, 4);
ellipse(217, 688, 26, 15, hex("#e86a8a"), 1);
roundRect(188, 638, 58, 15, 6, hex("#ffffff"), 1, 3); // gritted top teeth
capsule(217, 640, 217, 652, 4, INK, 0.6);
// flushed cheeks + sweat flying off
ellipse(140, 618, 22, 14, hex("#ff9d7a"), 0.7);
ellipse(296, 618, 22, 14, hex("#ff9d7a"), 0.7);
drop(96, 486, 15, BLUE, 0.95, -0.7);
drop(344, 472, 13, BLUE, 0.95, 0.7);
drop(70, 556, 12, BLUE, 0.9, -1.1);
drop(366, 548, 11, BLUE, 0.9, 1.1);
drop(216, 420, 12, BLUE, 0.9, 0.15);

// megaphone hoisted high and blasting down at the earmuff, so the
// cat's masked, unbothered face stays fully visible underneath it
poly([[386, 438], [386, 492], [472, 548], [472, 384]], [hex("#f0564a"), hex("#c93327")], 1, 5);
ellipse(472, 466, 22, 84, hex("#8f1f16"), 1, 0, 5);
ellipse(472, 466, 12, 65, hex("#5e130d"), 1);
roundRect(362, 446, 30, 40, 10, GOLD, 1, 4); // mouthpiece block
circle(398, 466, 21, CREAM, 1, 4); // gripping glove
for (const [r, a] of [[46, 0.95], [80, 0.75], [114, 0.5]] as [number, number][]) {
  arc(482, 466, r, -0.62, 0.62, 11, hex("#e8873a"), a);
}
// the sound rings bounce off the earmuff: little impact stars
for (const [sx, sy] of [[556, 430], [592, 540], [560, 648]] as [number, number][]) {
  const pts: [number, number][] = [];
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const r = i % 2 === 0 ? 17 : 7;
    pts.push([sx + Math.cos(ang) * r, sy + Math.sin(ang) * r]);
  }
  poly(pts, hex("#ffd968"), 0.95, 2);
}

// IV tube in front of everything, from the coffee bag to the taped glove,
// with a little drip chamber so the gag reads at a glance
curve(bezier([131, 384], [96, 520], [94, 700]), 8, hex("#eaf4fa"), 0.97, 2);
roundRect(85, 470, 26, 46, 10, hex("#eaf4fa"), 0.95, 3);
ellipse(98, 500, 9, 11, hex("#6f3f16"), 1);
circle(98, 482, 5, hex("#6f3f16"), 1);

// a few feathers drifting from the cushion (he tried a pillow fight too):
// pointed leaf shapes with a centre shaft, not pills
for (const [fx, fy, fr] of [[292, 316, -0.6], [648, 286, 0.5]] as [number, number, number][]) {
  const cos = Math.cos(fr), sin = Math.sin(fr);
  const rot = (u: number, v: number): [number, number] =>
    [fx + u * cos - v * sin, fy + u * sin + v * cos];
  const top = bezier(rot(-34, 0), rot(-6, -17), rot(36, -2), 12);
  const bot = bezier(rot(36, -2), rot(2, 15), rot(-34, 0), 12);
  poly([...top, ...bot], hex("#ffffff"), 0.94, 3);
  capsule(...rot(-36, 2), ...rot(38, -3), 3.5, hex("#b9c9d4"));
  for (const u of [-18, -4, 10]) {
    capsule(...rot(u, 0), ...rot(u + 9, -10), 2.5, hex("#d3e0e8"));
    capsule(...rot(u, 0), ...rot(u + 9, 9), 2.5, hex("#d3e0e8"));
  }
}

// ---------- downsample + PNG encode ----------
const px = new Uint8Array(W * W * 4);
for (let y = 0; y < W; y++) {
  for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4;
    for (let c = 0; c < 4; c++) {
      let s = 0;
      for (let dy = 0; dy < SS; dy++)
        for (let dx = 0; dx < SS; dx++)
          s += buf[((y * SS + dy) * CW + x * SS + dx) * 4 + c];
      px[o + c] = s / (SS * SS);
    }
  }
}

const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), Buffer.from(data)]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(W, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // RGBA
const raw = Buffer.alloc(W * (W * 4 + 1));
for (let y = 0; y < W; y++) {
  raw[y * (W * 4 + 1)] = 0; // filter: none
  raw.set(px.subarray(y * W * 4, (y + 1) * W * 4), y * (W * 4 + 1) + 1);
}
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", new Uint8Array(0)),
]);

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, png);
console.log(`wrote ${OUT} (${png.length} bytes, ${W}x${W})`);
