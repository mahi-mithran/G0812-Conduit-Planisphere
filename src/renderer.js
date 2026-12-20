// All canvas drawing: trench, wheels, fog, arcs, particles, shake. Reads state; contains no rules.
import { RINGS, SPAN } from './wheels.js';
import { HOLD, sameSet, targetOf } from './constellations.js';
import { coverOf } from './fog.js';

const TAU = Math.PI * 2, BAND = 0.11, MAX_PARTS = 280;
const rad = (d) => (d * Math.PI) / 180;
const rnd = (a, b) => a + Math.random() * (b - a);
const polar = (r, a) => [r * Math.cos(rad(a - 90)), r * Math.sin(rad(a - 90))];

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
    this.systemReduced = !!(mq && mq.matches);
    this.reducedOverride = null;
    this.reduced = this.systemReduced;
    if (mq && typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', (e) => {
        this.systemReduced = !!e.matches;
        this.reduced = this.reducedOverride !== null ? this.reducedOverride : this.systemReduced;
      });
    }
    this.parts = []; this.shake = 0; this.t = 0; this.lay = []; this.strip = 90; this.sky = null; this.skyId = -1;
    this.starGlow = new Map();
    this.visFogFront = null;
    this.flushWave = 0;
    this.layKey = '';
    this.bgKey = '';
    this.bgGrad = null;
    this.shareKey = -1;
    this.shareCounts = new Map();
    this.resize();
  }
  resize() {
    const d = Math.min(globalThis.devicePixelRatio || 1, 2);
    this.w = this.canvas.clientWidth || 900; this.h = this.canvas.clientHeight || 600; this.d = d;
    this.canvas.width = Math.round(this.w * d); this.canvas.height = Math.round(this.h * d);
    this.layKey = '';
    this.bgKey = '';
  }
  reset() { this.parts.length = 0; this.shake = 0; this.starGlow.clear(); this.visFogFront = null; this.flushWave = 0; }
  setReducedMotionOverride(flag) {
    this.reducedOverride = flag === null || flag === undefined ? null : !!flag;
    this.reduced = this.reducedOverride !== null ? this.reducedOverride : this.systemReduced;
  }

  layout(def) {
    const key = `${def.id}:${this.w}x${this.h}`;
    if (this.layKey === key) return;
    this.layKey = key;
    const strip = Math.max(70, Math.min(130, this.h * 0.2)), cw = this.w / def.cols, ch = (this.h - strip - 26) / def.rows;
    this.strip = strip;
    this.lay = def.assemblies.map((a) => ({ cx: (a.col + 0.5) * cw, cy: strip + (a.row + 0.5) * ch, R: Math.max(40, 0.47 * Math.min(cw, ch)) }));
    if (this.shareKey !== def.id) {
      this.shareKey = def.id;
      this.shareCounts.clear();
      for (const a of def.assemblies) {
        for (const m of a.masks) this.shareCounts.set(m.wheel, (this.shareCounts.get(m.wheel) || 0) + 1);
      }
    }
  }
  wheelCenter(s, id) {
    this.layout(s.def);
    const i = s.def.assemblies.findIndex((a) => a.masks.some((m) => m.wheel === id));
    return i < 0 ? { cx: this.w / 2, cy: this.h / 2, R: 60, k: 0 } : { ...this.lay[i], k: s.def.assemblies[i].masks.findIndex((m) => m.wheel === id) };
  }
  hitWheel(s, x, y) {
    this.layout(s.def);
    for (let i = 0; i < this.lay.length; i++) {
      const { cx, cy, R } = this.lay[i], d = Math.hypot(x - cx, y - cy);
      if (d > R * 1.04) continue;
      const masks = s.def.assemblies[i].masks;
      for (let k = 0; k < masks.length; k++) if (d <= R * (1 - BAND * k) && d > R * (1 - BAND * (k + 1))) return { wheel: masks[k].wheel, cx, cy };
    }
    return null;
  }

  spark(x, y, color, n, speed = 130) {
    for (let i = 0; i < n && this.parts.length < MAX_PARTS; i++) {
      const a = rnd(0, TAU), v = rnd(speed * 0.3, speed);
      this.parts.push({ k: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.4, 0.9), max: 0.9, r: rnd(1.5, 3), color });
    }
  }
  text(x, y, str, color) { this.parts.push({ k: 'text', x, y, vx: 0, vy: -36, life: 1.4, max: 1.4, str, color }); }
  ring(x, y, r0, r1, color, life = 0.55, lw = 3) {
    if (this.parts.length >= MAX_PARTS) return;
    this.parts.push({ k: 'ring', x, y, vx: 0, vy: 0, r0, r1, lw, life, max: life, color });
  }

  handle(e, s) {
    const g = s.def.theme.glow, n = this.reduced ? 0.4 : 1;
    const A = e.asm !== undefined ? this.lay[e.asm] : null;
    const W = e.wheel !== undefined ? this.wheelCenter(s, e.wheel) : null;
    if (e.type === 'reveal' && A) this.spark(A.cx, A.cy, g, Math.ceil(6 * n), 80);
    else if (e.type === 'constellation' && A) {
      this.text(A.cx, A.cy - A.R * 0.2, 'Constellation', g);
      this.spark(A.cx, A.cy, g, Math.ceil(24 * n));
      this.ring(A.cx, A.cy, A.R * 0.45, A.R * 1.25, g, 0.65, 3.5);
    } else if (e.type === 'portal' && A) {
      this.text(A.cx, A.cy + A.R * 0.1, 'Portal open', '#fff');
      this.spark(A.cx, A.cy, '#fff', Math.ceil(50 * n), 220);
      this.ring(A.cx, A.cy, A.R * 0.25, A.R * 1.45, '#fff', 0.85, 4);
      this.ring(A.cx, A.cy, A.R * 0.1, A.R * 1.15, g, 0.7, 2.5);
    } else if (e.type === 'snap' && W) {
      const wr = W.R * (1 - BAND * W.k);
      if (e.exact) {
        this.text(W.cx, W.cy - W.R * 0.5, 'Exact snap +25', '#9dffb0');
        this.spark(W.cx, W.cy - W.R * 0.9, '#9dffb0', Math.ceil(8 * n));
        this.ring(W.cx, W.cy, wr * 0.92, wr * 1.16, '#9dffb0', 0.45, 3);
      } else {
        this.ring(W.cx, W.cy, wr * 0.96, wr * 1.08, g, 0.28, 1.8);
      }
    } else if (e.type === 'surgeWarn' && W) this.text(W.cx, W.cy - W.R * 1.08, 'Surge incoming', '#ff9a5c');
    else if (e.type === 'surgeHit' && W) {
      this.text(W.cx, W.cy, e.kind === 'damage' ? 'Conduit hit  -1' : e.kind === 'jam' ? 'Wheel jammed' : 'Wheel kicked', '#ff5050');
      this.spark(W.cx, W.cy, '#ffd27a', Math.ceil(30 * n), 220);
      this.ring(W.cx, W.cy, W.R * 0.3, W.R * 1.25, '#ff5050', 0.45, 4);
      if (!this.reduced) this.shake = e.kind === 'damage' ? 14 : 8;
    } else if (e.type === 'fizzle' && W) {
      this.text(W.cx, W.cy - W.R * 0.4, 'Dodged', '#9fe4ff');
      this.ring(W.cx, W.cy, W.R * 0.55, W.R * 1.12, '#9fe4ff', 0.42, 2.2);
    } else if (e.type === 'flush') {
      this.text(this.w / 2, this.strip + 18, 'Fog flushed back', g);
      this.flushWave = 1;
    } else if (e.type === 'fogBack') {
      this.flushWave = Math.max(this.flushWave, 0.7);
    } else if (e.type === 'lose' && !this.reduced) this.shake = 10;
  }

  update(dt, s) {
    this.t += dt; this.shake = Math.max(0, this.shake - dt * 30);
    if (s.scene === 'win' && !this.reduced && Math.random() < 0.7) {
      const c = ['#fff3b0', '#ffb347', '#9fe4ff', '#c58bff', '#5dff8f'];
      this.spark(rnd(0, this.w), rnd(0, this.h * 0.5), c[(Math.random() * c.length) | 0], 3, 170);
    }
    let write = 0;
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.k === 'spark') p.vy += 110 * dt;
      this.parts[write++] = p;
    }
    this.parts.length = write;
    if (s.fog && s.fog.on) {
      if (this.visFogFront === null || this.reduced) this.visFogFront = s.fog.front;
      else this.visFogFront += (s.fog.front - this.visFogFront) * Math.min(1, dt * 6);
    } else this.visFogFront = null;
    if (this.flushWave > 0) this.flushWave = Math.max(0, this.flushWave - dt * 1.9);
    if (s.asms) {
      const rate = this.reduced ? 20 : 8;
      for (const asm of s.asms) {
        const rev = new Set(asm.revealed);
        const stars = s.def.assemblies[asm.idx].stars;
        for (const st2 of stars) {
          const key = `${asm.idx}:${st2.id}`;
          const cur = this.starGlow.get(key) || 0;
          const target = rev.has(st2.id) ? 1 : 0;
          const next = cur + (target - cur) * Math.min(1, dt * rate);
          if (next < 0.01 && target === 0) this.starGlow.delete(key);
          else this.starGlow.set(key, next);
        }
      }
    }
  }

  draw(s) {
    const { ctx, w, h, d } = this, def = s.def, th = def.theme;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    const bgKey = `${def.id}:${w}x${h}`;
    if (this.bgKey !== bgKey) {
      this.bgKey = bgKey;
      const bg = ctx.createRadialGradient(w / 2, h * 0.55, 20, w / 2, h / 2, Math.max(w, h) * 0.8);
      bg.addColorStop(0, th.bg[1]); bg.addColorStop(1, th.bg[0]);
      this.bgGrad = bg;
    }
    ctx.fillStyle = this.bgGrad; ctx.fillRect(0, 0, w, h);
    this.layout(def);
    if (this.skyId !== def.id) { this.skyId = def.id; this.sky = Array.from({ length: 70 }, (_, i) => [((i * 97) % 100) / 100, ((i * 53 + 17) % 100) / 100, 0.6 + (i % 4) * 0.4, (i * 1.37) % TAU]); }
    ctx.fillStyle = th.star;
    for (const [x, y, r, ph] of this.sky) {
      ctx.globalAlpha = this.reduced ? 0.24 : 0.16 + 0.18 * (0.5 + 0.5 * Math.sin(this.t * 1.6 + ph));
      ctx.beginPath(); ctx.arc(x * w, y * h, r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.save();
    if (this.shake > 0) ctx.translate(rnd(-1, 1) * this.shake, rnd(-1, 1) * this.shake);
    this.trench(s, th);
    s.asms.forEach((st, i) => this.asm(s, i, th));
    this.arcs(s, th);
    this.indicators(s, th);
    ctx.restore();
    this.drawParts();
    if (s.scene === 'paused') {
      ctx.save();
      ctx.fillStyle = 'rgba(2, 5, 12, 0.45)';
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    if (this.canvas.style) this.canvas.style.cursor = s.drag ? 'grabbing' : (s.hover !== null && s.hover !== undefined ? 'grab' : 'default');
  }

  trench(s, th) {
    const { ctx, w, h } = this, by = h - 14;
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, h - 28, w, 28);
    ctx.lineCap = 'round';
    const pipe = (x1, y1, x2, y2, lw) => {
      ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = lw + 4; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = th.pipe; ctx.lineWidth = lw; ctx.stroke();
      ctx.strokeStyle = th.glow; ctx.globalAlpha = 0.8; ctx.lineWidth = lw * 0.35; ctx.setLineDash([10, 14]); ctx.lineDashOffset = this.reduced ? 0 : -this.t * 40; ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    };
    pipe(10, by, w - 10, by, 8);
    for (const { cx, cy, R } of this.lay) pipe(cx, cy + R * 1.04, cx, by, 5);
    ctx.fillStyle = th.pipe;
    for (let x = 18; x < w; x += 46) { ctx.beginPath(); ctx.arc(x, h - 26, 1.8, 0, TAU); ctx.fill(); }
  }

  asm(s, i, th) {
    const { ctx } = this, { cx, cy, R } = this.lay[i], a = s.def.assemblies[i], st = s.asms[i];
    const W = a.masks.length, Z = R * (1 - BAND * W);
    const hasSel = a.masks.some((m) => m.wheel === s.sel);
    const selSharedCount = this.shareCounts.get(s.sel) || 0;
    ctx.save(); ctx.translate(cx, cy);
    ctx.fillStyle = '#05070b'; ctx.strokeStyle = hasSel && selSharedCount > 1 ? th.glow : th.pipe; ctx.lineWidth = hasSel && selSharedCount > 1 ? 4 : 3;
    ctx.beginPath(); ctx.arc(0, 0, R * 1.04, 0, TAU); ctx.fill(); ctx.stroke();
    const sky = ctx.createRadialGradient(0, 0, 2, 0, 0, Z); sky.addColorStop(0, '#0b1626'); sky.addColorStop(1, '#02050a');
    ctx.fillStyle = sky; ctx.beginPath(); ctx.arc(0, 0, R * (1 - BAND * (W - 1)), 0, TAU); ctx.fill();
    // every star is drawn under the masks; only those seen through all windows remain visible
    ctx.fillStyle = th.star;
    for (const st2 of a.stars) { const [x, y] = polar(R * RINGS[st2.ring], st2.a); ctx.beginPath(); ctx.arc(x, y, Math.max(2, R * 0.025), 0, TAU); ctx.fill(); }
    a.masks.forEach((m, k) => {
      const wh = s.wheels[m.wheel], rk = R * (1 - BAND * k), sel = s.sel === m.wheel, hov = s.hover === m.wheel && !sel;
      ctx.save(); ctx.rotate(rad(wh.angle));
      ctx.fillStyle = th.mask; ctx.beginPath(); ctx.arc(0, 0, rk, 0, TAU);
      for (const win of m.windows) {
        const ro = R * (RINGS[win.ring] + 0.05), ri = R * (RINGS[win.ring] - 0.05), a0 = rad(win.c - SPAN / 2 - 90), a1 = rad(win.c + SPAN / 2 - 90);
        ctx.moveTo(Math.cos(a0) * ro, Math.sin(a0) * ro); ctx.arc(0, 0, ro, a0, a1); ctx.arc(0, 0, ri, a1, a0, true); ctx.closePath();
      }
      ctx.fill('evenodd');
      ctx.strokeStyle = th.pipe; ctx.lineWidth = 1.5;
      for (let n = 0; n < 24; n++) { const [x1, y1] = polar(rk - 1, n * 15), [x2, y2] = polar(rk - R * BAND * (n % 6 === 0 ? 0.75 : 0.4), n * 15); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
      ctx.fillStyle = th.glow; ctx.beginPath(); ctx.arc(0, -(rk - R * BAND * 0.5), Math.max(2, R * 0.03), 0, TAU); ctx.fill(); // zero marker
      ctx.restore();
      ctx.lineWidth = sel ? 3.5 : hov ? 2.5 : 1.5;
      ctx.strokeStyle = sel ? '#fff' : hov ? th.glow : th.pipe;
      if (sel) { ctx.shadowColor = th.glow; ctx.shadowBlur = 12; }
      else if (hov) { ctx.shadowColor = th.glow; ctx.shadowBlur = 6; }
      ctx.beginPath(); ctx.arc(0, 0, rk, 0, TAU); ctx.stroke(); ctx.shadowBlur = 0;
      if (wh.jam > 0) { ctx.strokeStyle = '#ff5050'; ctx.lineWidth = 4; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.arc(0, 0, rk - R * BAND * 0.5, 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
      if (s.surges.list.some((u) => u.wheel === m.wheel)) { ctx.strokeStyle = `rgba(255,90,60,${this.reduced ? 0.9 : 0.5 + 0.5 * Math.sin(this.t * 16)})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, rk - 2, 0, TAU); ctx.stroke(); }
    });
    // revealed stars glow; a matching pattern draws its constellation energy lines
    const match = !st.open && !st.locked && sameSet(st.revealed, targetOf(s.def, st));
    if ((match || st.open) && st.revealed.length > 0) {
      const pts = st.revealed.map((id) => { const q = a.stars[id]; return polar(R * RINGS[q.ring], q.a); });
      const holdP = st.open ? 1 : Math.max(0, Math.min(1, st.hold / HOLD));
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); pts.forEach(([x, y], n) => (n ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.strokeStyle = th.glow; ctx.globalAlpha = 0.25 + holdP * 0.35; ctx.lineWidth = 5 + holdP * 3; ctx.stroke();
      ctx.strokeStyle = holdP > 0.65 ? '#fff' : th.glow; ctx.globalAlpha = 0.85 + holdP * 0.15; ctx.lineWidth = 1.6 + holdP * 0.9; ctx.stroke();
      if (!this.reduced && pts.length > 1) {
        const seg = pts.length - 1;
        const f = ((this.t * (st.open ? 0.9 : 1.8)) % 1) * seg;
        const si = Math.min(seg - 1, Math.floor(f)), frac = f - si;
        const px = pts[si][0] + (pts[si + 1][0] - pts[si][0]) * frac;
        const py = pts[si][1] + (pts[si + 1][1] - pts[si][1]) * frac;
        ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.95;
        ctx.beginPath(); ctx.arc(px, py, Math.max(2.5, R * 0.032), 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
    for (const id of st.revealed) {
      const q = a.stars[id], [x, y] = polar(R * RINGS[q.ring], q.a);
      const gl = Math.max(0.45, this.starGlow.get(`${i}:${id}`) ?? 1);
      const pulse = this.reduced ? 1 : 0.92 + 0.12 * Math.sin(this.t * 4.5 + id * 1.4);
      const hr = R * 0.115 * gl * pulse;
      const g = ctx.createRadialGradient(x, y, 0, x, y, hr);
      g.addColorStop(0, '#fff'); g.addColorStop(0.28, th.glow); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, hr, 0, TAU); ctx.fill();
      ctx.save();
      ctx.strokeStyle = '#fff'; ctx.globalAlpha = 0.55 * gl; ctx.lineWidth = Math.max(1, R * 0.012);
      const fl = R * (match ? 0.085 : 0.06) * gl * pulse;
      ctx.beginPath();
      ctx.moveTo(x - fl, y); ctx.lineTo(x + fl, y);
      ctx.moveTo(x, y - fl); ctx.lineTo(x, y + fl);
      ctx.stroke();
      ctx.restore();
    }
    if (st.hold > 0) {
      const p = Math.min(1, st.hold / HOLD);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, 0, R * 1.09, -Math.PI / 2, -Math.PI / 2 + TAU * p); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = '700 11px ui-monospace, Menlo, Consolas, monospace'; ctx.textAlign = 'center';
      ctx.fillText(`HOLD ${Math.round(p * 100)}%`, 0, -R * 1.14);
    }
    if (st.open) {
      ctx.strokeStyle = th.glow; ctx.lineWidth = 3; ctx.shadowColor = th.glow; ctx.shadowBlur = 18;
      for (let n = 0; n < 3; n++) {
        const ph = this.reduced ? n * 1.1 : this.t * (1 + n);
        const rr = R * (0.2 + n * 0.12) + (this.reduced ? 0 : Math.sin(this.t * 2 + n) * 2);
        ctx.beginPath(); ctx.arc(0, 0, rr, ph, ph + 4); ctx.stroke();
      }
      ctx.shadowBlur = 0;
    }
    if (st.locked) {
      ctx.fillStyle = 'rgba(4,4,8,0.55)'; ctx.beginPath(); ctx.arc(0, 0, R * 1.04, 0, TAU); ctx.fill();
      ctx.strokeStyle = th.glow; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, -R * 0.06, R * 0.07, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = th.glow; ctx.fillRect(-R * 0.1, -R * 0.06, R * 0.2, R * 0.14);
    }
    if (hasSel && s.scene === 'playing') {
      const sw = s.wheels[s.sel];
      const deg = String(Math.round(sw.angle) % 360).padStart(3, '0');
      const label = selSharedCount > 1 ? `W${s.sel + 1} · ${deg}° · SHARED` : `W${s.sel + 1} · ${deg}°`;
      ctx.font = '600 12px ui-monospace, Menlo, Consolas, monospace';
      const tw = ctx.measureText(label).width + 14;
      const by = Math.min(R * 1.04 + 14, this.h - cy - 32);
      ctx.fillStyle = 'rgba(4, 8, 16, 0.85)';
      ctx.strokeStyle = selSharedCount > 1 ? th.glow : th.pipe;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-tw / 2, by - 9, tw, 18, 9);
      else ctx.rect(-tw / 2, by - 9, tw, 18);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = selSharedCount > 1 ? th.glow : '#e9f2f8';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, by);
      ctx.textBaseline = 'alphabetic';
    }
    ctx.restore();
  }

  arcs(s, th) {
    const { ctx, h } = this, by = h - 14, calm = this.reduced;
    const KIND_META = {
      kick: { label: 'KICK', color: '#ffaa44' },
      jam: { label: 'JAM', color: '#ff5c99' },
      damage: { label: 'DMG', color: '#ff4242' },
    };
    for (const u of s.surges.list) {
      const { cx, cy, R, k } = this.wheelCenter(s, u.wheel);
      const hit = Math.max(0, Math.min(1, u.t / u.warn));
      const rem = 1 - hit;
      const meta = KIND_META[u.kind] || KIND_META.kick;
      const wr = R * (1 - BAND * k);
      const ex = cx, ey = cy + R * (1 - BAND * (k + 0.5));
      ctx.save();
      ctx.strokeStyle = `rgba(255,${Math.round(120 + 100 * hit)},80,${0.45 + 0.4 * Math.sin(calm ? 0 : this.t * 18)})`;
      ctx.lineWidth = 2 + hit * 2; ctx.shadowColor = meta.color; ctx.shadowBlur = 10; ctx.setLineDash([8, 6]);
      ctx.beginPath(); ctx.moveTo(ex, by);
      for (let n = 1; n < 8; n++) ctx.lineTo(ex + (calm ? 0 : rnd(-12, 12)) * (1 - n / 8), by + ((ey - by) * n) / 8);
      ctx.lineTo(ex, ey); ctx.stroke(); ctx.setLineDash([]); ctx.shadowBlur = 0;

      // Radial countdown arc around the warned wheel
      ctx.strokeStyle = meta.color; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(cx, cy, wr + 6, -Math.PI / 2, -Math.PI / 2 + TAU * rem); ctx.stroke();

      // Compact hazard badge showing surge type & dodge state
      const atRisk = s.sel === u.wheel;
      const txt = atRisk ? `⚡ ${meta.label} · DODGE` : `⚡ ${meta.label}`;
      ctx.font = '700 11px ui-monospace, Menlo, Consolas, monospace';
      const tw = ctx.measureText(txt).width + 14;
      const bx = Math.max(tw / 2 + 6, Math.min(this.w - tw / 2 - 6, cx));
      const by2 = Math.max(this.strip + 14, cy - wr - 18);
      ctx.fillStyle = atRisk ? 'rgba(60, 10, 10, 0.92)' : 'rgba(10, 10, 18, 0.85)';
      ctx.strokeStyle = meta.color; ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(bx - tw / 2, by2 - 9, tw, 18, 9);
      else ctx.rect(bx - tw / 2, by2 - 9, tw, 18);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = atRisk ? '#fff' : meta.color;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(txt, bx, by2);
      ctx.textBaseline = 'alphabetic';
      ctx.restore();
    }
  }

  indicators(s, th) {
    const { ctx, w } = this, n = s.asms.length, pw = w / n, size = Math.min(pw * 0.8, this.strip * 0.86), cy = this.strip / 2;
    const f = s.fog;
    const visFront = f.on && this.visFogFront !== null ? this.visFogFront : f.front;
    const visCover = (i) => (!f.on ? 0 : Math.max(0, Math.min(1, ((visFront - i / n) * n) / f.spread)));
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, w, this.strip);
    ctx.fillStyle = th.pipe; ctx.fillRect(0, this.strip - 2, w, 2);
    s.asms.forEach((st, i) => {
      const cx = (i + 0.5) * pw, a = s.def.assemblies[i], cover = coverOf(s, i), vCover = visCover(i);
      ctx.save(); ctx.translate(cx, cy);
      ctx.strokeStyle = st.open ? th.glow : cover >= 0.7 ? '#ff6a4a' : th.pipe;
      ctx.lineWidth = !st.open && cover >= 0.7 ? 3 : 2;
      ctx.fillStyle = '#04070c';
      ctx.beginPath(); ctx.arc(0, 0, size / 2, 0, TAU); ctx.fill(); ctx.stroke();
      const k = (size / 2) * 0.82 / RINGS[2];
      if (st.open) { ctx.fillStyle = th.glow; ctx.globalAlpha = 0.35 + 0.2 * Math.sin(this.t * 3); ctx.beginPath(); ctx.arc(0, 0, size * 0.4, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
      const ids = targetOf(s.def, st).map((id) => a.stars[id]);
      ctx.strokeStyle = th.glow; ctx.globalAlpha = 0.6; ctx.lineWidth = 1.2; ctx.beginPath();
      ids.forEach((q, j) => { const [x, y] = polar(k * RINGS[q.ring], q.a); j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.fillStyle = '#fff';
      for (const q of ids) { const [x, y] = polar(k * RINGS[q.ring], q.a); ctx.beginPath(); ctx.arc(x, y, Math.max(1.8, size * 0.03), 0, TAU); ctx.fill(); }
      if (vCover > 0) { // smooth fog obscures the indicator
        ctx.beginPath(); ctx.arc(0, 0, size / 2 + 1, 0, TAU); ctx.clip();
        ctx.fillStyle = th.fog; ctx.globalAlpha = Math.min(0.97, vCover * 0.97); ctx.fillRect(-size / 2, -size / 2, size, size);
        ctx.globalAlpha = vCover * 0.5;
        for (let j = 0; j < 4; j++) { ctx.beginPath(); ctx.arc(Math.sin((this.reduced ? 0 : this.t * 0.5) + j * 1.7) * size * 0.3, (j - 1.5) * size * 0.22, size * 0.28, 0, TAU); ctx.fill(); }
        ctx.globalAlpha = 1;
      }
      if (!st.open && cover >= 0.7) { // danger pulse ring when indicator is nearly obscured
        const p = this.reduced ? 0.85 : 0.45 + 0.5 * Math.sin(this.t * 10);
        ctx.strokeStyle = `rgba(255, 90, 60, ${p})`; ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.arc(0, 0, size / 2 + 4, 0, TAU); ctx.stroke();
      }
      if (a.constellations.length > 1) { // sequence progress pips for multi-step charts
        const total = a.constellations.length;
        const gap = 10, startX = -((total - 1) * gap) / 2, py = Math.min(size / 2 + 9, this.strip / 2 - 5);
        for (let p = 0; p < total; p++) {
          ctx.beginPath();
          ctx.arc(startX + p * gap, py, 3, 0, TAU);
          ctx.fillStyle = p < st.step ? th.glow : 'rgba(255,255,255,0.22)';
          ctx.fill();
        }
      }
      ctx.restore();
    });
    if (f.on && visFront > 0 && visFront < 1) { // visible fog front edge
      const x = visFront * w, g = ctx.createLinearGradient(x - 60, 0, x + 6, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, th.fog);
      ctx.globalAlpha = 0.24; ctx.fillStyle = g; ctx.fillRect(x - 60, 0, 66, this.strip); ctx.globalAlpha = 1;
    }
    if (this.flushWave > 0) { // retreating luminous flush wave
      const wx = this.flushWave * w;
      const wg = ctx.createLinearGradient(wx - 48, 0, wx + 48, 0);
      wg.addColorStop(0, 'rgba(255,255,255,0)');
      wg.addColorStop(0.5, th.glow);
      wg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = Math.min(0.65, this.flushWave * 0.75);
      ctx.fillStyle = wg; ctx.fillRect(wx - 48, 0, 96, this.strip);
      ctx.globalAlpha = 1;
    }
  }

  drawParts() {
    const { ctx } = this;
    for (const p of this.parts) {
      const a = Math.max(0, Math.min(1, p.life / p.max));
      ctx.globalAlpha = a;
      if (p.k === 'text') { ctx.fillStyle = p.color; ctx.font = '700 15px ui-monospace, Menlo, Consolas, monospace'; ctx.textAlign = 'center'; ctx.fillText(p.str, p.x, p.y); }
      else if (p.k === 'ring') {
        const prog = 1 - a;
        const r = p.r0 + (p.r1 - p.r0) * (1 - (1 - prog) * (1 - prog));
        ctx.strokeStyle = p.color; ctx.lineWidth = Math.max(0.8, p.lw * a);
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.stroke();
      } else { ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
  }
}
