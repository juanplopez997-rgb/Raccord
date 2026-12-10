/* Verlet rope: a chain of points pulled by gravity and held together by fixed distances,
   the same technique game engines use for ropes and cloth. Drawn into an SVG with four paths:
   [shadow, trail, base, twist]. Coordinates are SVG units (1 unit = 1px). */

type Pt = { x: number; y: number; px: number; py: number };
type XY = { x: number; y: number };

const G = 900; // gravity, px/s²
const DAMP = 0.991; // velocity kept per sub-step: waves still travel, but the rope feels heavy
const ITER = 16; // constraint passes per sub-step
const SUB = 2; // sub-steps per frame
const LP = 55; // pendulum length of a hanging poster, px

export type RopeOptions = {
  svg: SVGSVGElement;
  points: number;
  from: XY; // tied end
  to?: XY; // second tied end; omit for a loose end
  slack?: number; // tied ropes: length / span at rest
  loadedSlack?: number; // tied ropes: length / span with a poster hanging
  length?: number; // loose ends: rope length
  lean?: 1 | -1; // loose ends: which way the rope starts before it falls
  wind?: number; // strength of a light breeze that keeps the rope alive at rest (px/s²)
  stiffness?: number; // loose ends: resistance to bending, 0..1, so the end arcs out instead of hanging straight
  gravity?: number; // gravity multiplier
  onHang?: (mid: XY, angle: number) => void; // called while a poster hangs from the middle
};

const f1 = (n: number) => n.toFixed(1);

/** Smooth curve through the points (Catmull-Rom converted to cubic Béziers). */
function curve(p: XY[]) {
  let d = `M${f1(p[0].x)} ${f1(p[0].y)}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] ?? p[i], b = p[i], c = p[i + 1], e = p[i + 2] ?? c;
    d += ` C${f1(b.x + (c.x - a.x) / 6)} ${f1(b.y + (c.y - a.y) / 6)} ${f1(c.x - (e.x - b.x) / 6)} ${f1(c.y - (e.y - b.y) / 6)} ${f1(c.x)} ${f1(c.y)}`;
  }
  return d;
}

export class RopeSim {
  private p: Pt[] = [];
  private seg: number;
  private segRest: number;
  private segLoaded: number;
  private tied: boolean;
  private paths: SVGPathElement[];
  private knot: SVGGElement | null; // the small knot in the middle, where a poster hangs from
  private trail: XY[][] = [];
  private raf = 0;
  private last = 0;
  private running = false;
  private t = 0;
  private energy = 1;
  private loaded = false;
  private mouse: { x: number; y: number; vx: number; vy: number } | null = null;
  private theta = 0;
  private omega = 0;
  private prevMx = 0;
  private midVx = 0;
  private reduced: boolean;
  private phase = Math.random() * Math.PI * 2;

  constructor(private o: RopeOptions) {
    this.paths = Array.from(o.svg.querySelectorAll("path"));
    this.knot = o.svg.querySelector(".t-knot");
    this.reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.tied = !!o.to;
    const n = o.points;
    if (o.to) {
      const span = Math.hypot(o.to.x - o.from.x, o.to.y - o.from.y);
      this.segRest = (span * (o.slack ?? 1.015)) / (n - 1);
      this.segLoaded = (span * (o.loadedSlack ?? 1.075)) / (n - 1);
      // starts taut, then drops into its curve: a small settle when the rope first appears
      for (let i = 0; i < n; i++) {
        const k = i / (n - 1);
        const x = o.from.x + (o.to.x - o.from.x) * k, y = o.from.y + (o.to.y - o.from.y) * k;
        this.p.push({ x, y, px: x, py: y });
      }
    } else {
      this.segRest = this.segLoaded = (o.length ?? 24) / (n - 1);
      // starts pointing sideways, then falls and swings
      for (let i = 0; i < n; i++) {
        const x = o.from.x + (o.lean ?? 1) * i * this.segRest, y = o.from.y;
        this.p.push({ x, y, px: x, py: y });
      }
    }
    this.seg = this.segRest;
  }

  start() {
    if (this.reduced) {
      for (let i = 0; i < 600; i++) this.step(1 / 120);
      this.draw();
      return;
    }
    this.wake();
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.running = false;
  }

  /** Hang (or remove) a poster from the middle of the rope. */
  setLoad(on: boolean) {
    if (on === this.loaded) return;
    this.loaded = on;
    if (on) {
      this.theta = (Math.random() > 0.5 ? 1 : -1) * 0.26;
      this.omega = 0;
      this.kick(2.5);
      this.prevMx = this.mid().x;
      this.midVx = 0;
    }
    if (this.reduced) {
      for (let i = 0; i < 600; i++) this.step(1 / 120);
      this.draw();
    }
    this.wake();
  }

  /** Pointer moving over the rope, in SVG units, with how far it moved since the last event. */
  brush(x: number, y: number, dx: number, dy: number) {
    this.mouse = { x, y, vx: dx * 0.35, vy: dy * 0.35 };
    this.wake();
  }

  release() {
    this.mouse = null;
  }

  /** A downward tug on the middle, e.g. to celebrate a win. */
  kick(v: number) {
    const m = (this.p.length - 1) >> 1;
    for (const i of [m, m + 1]) if (this.p[i]) this.p[i].py -= v;
    this.wake();
  }

  private mid(): XY {
    const m = (this.p.length - 1) >> 1;
    const a = this.p[m], b = this.p[m + 1] ?? a;
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }

  private wake = () => {
    if (this.running || this.reduced) return;
    this.running = true;
    this.last = 0;
    this.raf = requestAnimationFrame(this.tick);
  };

  private tick = (now: number) => {
    const dt = this.last ? Math.min((now - this.last) / 1000, 1 / 30) : 1 / 60;
    this.last = now;
    for (let s = 0; s < SUB; s++) this.step(dt / SUB);
    this.draw();
    const target = this.loaded ? this.segLoaded : this.segRest;
    const alive =
      this.o.wind ||
      this.energy > 1e-4 ||
      Math.abs(this.seg - target) > 1e-3 ||
      (this.loaded && Math.abs(this.omega) + Math.abs(this.theta) > 2e-3) ||
      !!this.mouse;
    if (alive) this.raf = requestAnimationFrame(this.tick);
    else this.running = false;
  };

  private step(h: number) {
    const p = this.p, n = p.length, m = (n - 1) >> 1;
    this.t += h;
    // a poster unspools the rope a little, so it sinks progressively instead of snapping
    const target = this.loaded ? this.segLoaded : this.segRest;
    this.seg += (target - this.seg) * Math.min(1, h * 1.8);

    let e = 0;
    for (let i = 1; i < n; i++) {
      if ((this.tied && i === n - 1) || (!this.tied && i === 1)) continue;
      const q = p[i];
      let vx = (q.x - q.px) * DAMP, vy = (q.y - q.py) * DAMP;
      let ay = G * (this.o.gravity ?? 1);
      const w = this.o.wind ?? 0;
      const ax = w * Math.sin(this.t * 1.1 + i * 0.4 + this.phase);
      if (w) ay += w * 0.6 * Math.sin(this.t * 0.7 + i * 0.3 + this.phase);
      if (this.loaded && (i === m || i === m + 1)) ay += G * 2.5;
      if (this.mouse) {
        const d = Math.hypot(q.x - this.mouse.x, q.y - this.mouse.y);
        if (d < 16) {
          const f = (1 - d / 16) * 0.5;
          vx += this.mouse.vx * f;
          vy += this.mouse.vy * f;
        }
      }
      q.px = q.x;
      q.py = q.y;
      q.x += vx + ax * h * h;
      q.y += vy + ay * h * h;
      e += vx * vx + vy * vy;
    }
    this.energy = e / n;
    if (this.mouse) {
      this.mouse.vx *= 0.7;
      this.mouse.vy *= 0.7;
    }

    for (let k = 0; k < ITER; k++) {
      for (let i = 0; i < n - 1; i++) {
        const a = p[i], b = p[i + 1];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1e-6;
        const wa = i === 0 ? 0 : 1, wb = this.tied && i + 1 === n - 1 ? 0 : 1;
        if (!wa && !wb) continue;
        const s = (d - this.seg) / d / (wa + wb);
        a.x += dx * s * wa;
        a.y += dy * s * wa;
        b.x -= dx * s * wb;
        b.y -= dy * s * wb;
      }
      p[0].x = this.o.from.x;
      p[0].y = this.o.from.y;
      if (!this.tied) {
        // a loose end leaves its knot horizontally, then bends down under its own weight
        p[1].x = this.o.from.x + (this.o.lean ?? 1) * this.seg;
        p[1].y = this.o.from.y;
        const st = this.o.stiffness ?? 0;
        if (st) {
          for (let i = 0; i < n - 2; i++) {
            const a = p[i], c = p[i + 2];
            const dx = c.x - a.x, dy = c.y - a.y;
            const d = Math.hypot(dx, dy) || 1e-6;
            const wa = i < 2 ? 0 : 1;
            const s = ((d - 2 * this.seg * 0.995) / d) * st / (wa + 1);
            a.x += dx * s * wa;
            a.y += dy * s * wa;
            c.x -= dx * s;
            c.y -= dy * s;
          }
        }
      }
      if (this.o.to) {
        p[n - 1].x = this.o.to.x;
        p[n - 1].y = this.o.to.y;
      }
    }

    // the hanging poster is a pendulum driven by the sideways acceleration of its hook
    if (this.loaded) {
      const mx = this.mid().x;
      const vx = (mx - this.prevMx) / h;
      const acc = Math.max(-4000, Math.min(4000, (vx - this.midVx) / h));
      this.prevMx = mx;
      this.midVx = vx;
      const alpha = -(G / LP) * Math.sin(this.theta) - (acc / LP) * Math.cos(this.theta) - 2.2 * this.omega;
      this.omega += alpha * h;
      this.theta += this.omega * h;
    }
  }

  private draw() {
    const pts = this.p.map(({ x, y }) => ({ x, y }));
    const d = curve(pts);
    this.trail.push(pts);
    if (this.trail.length > 7) this.trail.shift();
    const [shadow, trail, base, twist] = this.paths;
    shadow?.setAttribute("d", d);
    base?.setAttribute("d", d);
    twist?.setAttribute("d", d);
    if (trail) {
      trail.setAttribute("d", curve(this.trail[0]));
      trail.setAttribute("opacity", Math.min(0.4, Math.sqrt(this.energy) * 1.2).toFixed(3));
    }
    if (this.knot) {
      const m = this.mid();
      this.knot.setAttribute("transform", `translate(${m.x.toFixed(2)} ${m.y.toFixed(2)})`);
    }
    if (this.loaded) this.o.onHang?.(this.mid(), this.theta);
  }
}
