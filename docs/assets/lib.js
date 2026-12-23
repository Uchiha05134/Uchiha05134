// Shared helpers: sliders, line charts, and the arm's kinematics.
export const $ = s => document.querySelector(s);
export const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
export const C = {main:'#1f5a96', light:'#6f9cc9', mark:'#c8470f', grey:'#878d94', ink:'#1d1f21', soft:'#5c6166', line:'#e3e5e7'};

// sliders([[id,label,min,max,step,value,unit]], onChange) -> object of live values
export function sliders(box, defs, fn) {
  const v = {}, set = {};
  for (const [id, label, min, max, step, val, unit = ''] of defs) {
    const l = document.createElement('label'); l.className = 'sl';
    l.innerHTML = `<span>${label}<output></output></span><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}">`;
    const i = l.querySelector('input'), o = l.querySelector('output'), d = (String(step).split('.')[1] || '').length;
    const show = () => { v[id] = +i.value; o.textContent = (+i.value).toFixed(d) + unit; };
    set[id] = x => { i.value = x; show(); };
    i.addEventListener('input', () => { show(); fn(v, id); });
    box.append(l); show();
  }
  v.set = o => { for (const k in o) set[k](o[k]); fn(v); };
  return v;
}

// Canvas set up for sharp drawing at its CSS size. draw(ctx,w,h) runs on every resize.
export function canvas(el, ratio, draw, fixed) {
  const g = el.getContext('2d'); let w = 0, h = 0;
  const paint = () => { if (!w) return; g.clearRect(0, 0, w, h); draw(g, w, h); };
  new ResizeObserver(() => {
    const nw = el.clientWidth; if (!nw || nw === w) return;
    const k = Math.min(devicePixelRatio || 1, 2); w = nw; h = Math.round(w * (w < 520 && !fixed ? Math.max(ratio, .72) : ratio));
    el.style.height = h + 'px'; el.width = w * k; el.height = h * k; g.setTransform(k, 0, 0, k, 0, 0); paint();
  }).observe(el);
  return paint;
}

const nice = r => { const p = 10 ** Math.floor(Math.log10(r)), m = r / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; };
// chart(el, ratio, () => ({x:[a,b], y:[a,b], xl, yl, lines:[{p:[[x,y]],c,w,dash}], dots, marks}))
export function chart(el, ratio, spec) {
  return canvas(el, ratio, (g, w, h) => {
    const s = spec(), L = 58, R = 14, T = 30, B = 44, [x0, x1] = s.x, [y0, y1] = s.y;
    const X = x => L + (x - x0) / (x1 - x0) * (w - L - R), Y = y => h - B - (y - y0) / (y1 - y0) * (h - T - B);
    g.font = '14px "Libre Franklin",Arial,sans-serif'; g.lineWidth = 1; g.strokeStyle = C.line; g.fillStyle = C.soft;
    const sx = nice((x1 - x0) / (w < 520 ? 4 : 7)), sy = nice((y1 - y0) / 5), dec = q => Math.max(0, -Math.floor(Math.log10(q) + 1e-9));
    g.textAlign = 'center'; for (let x = Math.ceil(x0 / sx - 1e-9) * sx; x <= x1 + 1e-9; x += sx) { g.beginPath(); g.moveTo(X(x), T); g.lineTo(X(x), h - B); g.stroke(); g.fillText(x.toFixed(dec(sx)), X(x), h - B + 18); }
    g.textAlign = 'right'; for (let y = Math.ceil(y0 / sy - 1e-9) * sy; y <= y1 + 1e-9; y += sy) { g.beginPath(); g.moveTo(L, Y(y)); g.lineTo(w - R, Y(y)); g.stroke(); g.fillText(y.toFixed(dec(sy)), L - 8, Y(y) + 5); }
    g.fillStyle = C.ink; g.fillText(s.xl, w - R, h - 6); g.textAlign = 'left'; g.fillText(s.yl, 10, 18);
    g.save(); g.beginPath(); g.rect(L, T - 3, w - L - R, h - T - B + 6); g.clip();
    for (const l of s.lines) { g.strokeStyle = l.c; g.lineWidth = l.w || 2.5; g.setLineDash(l.dash || []); g.beginPath(); l.p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](X(x), Y(y))); g.stroke(); }
    g.setLineDash([]); for (const d of s.dots || []) { g.fillStyle = d.c; g.beginPath(); g.arc(X(d.x), Y(d.y), d.r || 5, 0, 7); g.fill(); }
    g.restore();
  });
}

// ---- 6-DOF arm. Link lengths, D-H rows and joint limits are the ones in matlab/workspace_definition.m (cm).
const PI = Math.PI;
export const ARM = {l: [6.5, 35, 5.5, 29.8, 3.8, 23], min: [0, 0, -PI/2, 0, -PI/2, 0], max: [2*PI, PI, .6108, 2*PI, 1.30899, 2*PI]};
const dh = (a, al, d, t) => { const c = Math.cos(t), s = Math.sin(t), k = Math.cos(al), q = Math.sin(al); return [c, -s*k, s*q, a*c, s, c*k, -c*q, a*s, 0, q, k, d, 0, 0, 0, 1]; };
const mul = (A, B) => { const r = Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += A[i*4+k] * B[k*4+j]; r[i*4+j] = s; } return r; };
// Returns every frame along the arm. The last frame's x axis points out along the hand; joint 6 rolls it.
export function fk(q) {
  const [l1, l2, l3, l4, l5, l6] = ARM.l, F = [];
  let T = dh(0, 0, l1, 0); F.push(T);
  for (const r of [[0, PI/2, 0, q[0]], [l2, 0, 0, q[1]], [l3, PI/2, 0, q[2]], [0, 0, l4, 0], [0, -PI/2, 0, q[3]], [l5, -PI/2, 0, q[4]]]) F.push(T = mul(T, dh(...r)));
  F.tip = [T[3] + l6*T[0], T[7] + l6*T[4], T[11] + l6*T[8]]; return F;
}
// Damped least squares on tip position, clamped to the joint limits. Moves q in place, returns the remaining error (cm).
export function ik(q, goal, steps = 6, maxStep = .12) {
  let e;
  for (let n = 0; n < steps; n++) {
    const p = fk(q).tip; e = goal.map((g, i) => g - p[i]); const len = Math.hypot(...e); if (len < .05) return len;
    const k = Math.min(1, 8 / len), J = [];
    for (let j = 0; j < 5; j++) { const r = q.slice(); r[j] += 1e-4; const s = fk(r).tip; J.push(s.map((v, i) => (v - p[i]) / 1e-4)); }
    const A = [0, 1, 2].map(i => [0, 1, 2].map(m => J.reduce((s, c) => s + c[i]*c[m], i === m ? 30 : 0))), b = e.map(v => v * k);
    const det = (a, b, c) => a[0]*(b[1]*c[2]-b[2]*c[1]) - a[1]*(b[0]*c[2]-b[2]*c[0]) + a[2]*(b[0]*c[1]-b[1]*c[0]);
    const D = det(...A), y = [0, 1, 2].map(m => det(...A.map((r, i) => r.map((v, c) => c === m ? b[i] : v))) / D);
    for (let j = 0; j < 5; j++) {
      let d = J[j].reduce((s, v, i) => s + v*y[i], 0); d = Math.max(-maxStep, Math.min(maxStep, d));
      q[j] += d; if (j === 0 || j === 3) q[j] = (q[j] + 2*PI) % (2*PI); else q[j] = Math.max(ARM.min[j], Math.min(ARM.max[j], q[j]));
    }
  }
  return Math.hypot(...e);
}
