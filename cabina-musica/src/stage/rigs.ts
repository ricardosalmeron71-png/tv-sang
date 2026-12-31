// Los instrumentos del escenario. Cada uno es un dibujo SVG con piezas que se mueven con las notas que suenan.
import { INST_INFO, type Inst } from '../music/model';

export interface Rig { hit(n: number, v: number, d: number): void; frame(dt: number, t: number, wave: Float32Array | null): void }
export interface RigDef { box: [number, number]; svg: string; mount(root: SVGSVGElement): Rig }

const INK = '#0A2025', PAPER = '#F7F1DC', STEEL = '#C9D6D3';
const $ = <T extends SVGElement>(r: Element, id: string) => r.querySelector(`[data-p="${id}"]`) as T;
const all = (r: Element, id: string) => [...r.querySelectorAll<SVGElement>(`[data-p="${id}"]`)];
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
/** Valor que salta a un punto y regresa suavemente. */
const fall = (x: number, dt: number, k: number) => (x < 0.002 ? 0 : x * Math.exp(-k * dt));

// ───────────── Batería
const DRUM_AT: Record<number, [number, number]> = { 0: [180, 150], 1: [84, 134], 2: [42, 84], 3: [42, 84], 5: [146, 78], 7: [312, 48] };
const drums: RigDef = {
  box: [360, 236],
  svg: `
  <ellipse cx="180" cy="222" rx="172" ry="12" fill="${INK}" opacity=".35"/>
  <g stroke="${INK}" stroke-width="4" stroke-linecap="round" fill="none">
    <path d="M42 84V214M42 196l-20 24M42 196l20 24"/><path d="M312 50V214M312 194l-22 26M312 194l22 26"/>
    <path d="M84 150v56M84 190l-20 28M84 190l20 28"/></g>
  <g data-p="floor"><path d="M238 122h72v78a36 10 0 0 1-72 0z" fill="#FFC81F" stroke="${INK}" stroke-width="4"/><path d="M238 142h72M238 184h72" stroke="${INK}" stroke-width="3"/><ellipse cx="274" cy="122" rx="36" ry="10" fill="${PAPER}" stroke="${INK}" stroke-width="4"/></g>
  <g data-p="d0" data-hit="0">
    <circle cx="180" cy="158" r="62" fill="#FFC81F" stroke="${INK}" stroke-width="5"/>
    <g data-p="kick"><circle cx="180" cy="158" r="50" fill="${PAPER}" stroke="${INK}" stroke-width="4"/>
      <text x="180" y="165" text-anchor="middle" font-family="Bungee" font-size="17" fill="${INK}">CABINA</text>
      <path d="M150 174h60M158 143h44" stroke="#FF4F9A" stroke-width="4"/></g>
    <circle data-p="ring" cx="180" cy="158" r="50" fill="none" stroke="${PAPER}" stroke-width="5" opacity="0"/>
    ${range(8).map((i) => { const a = (i * Math.PI) / 4 + 0.39; return `<rect x="${180 + 56 * Math.cos(a) - 4}" y="${158 + 56 * Math.sin(a) - 4}" width="8" height="8" rx="2" fill="${INK}"/>`; }).join('')}
  </g>
  <g data-p="d5" data-hit="5">
    <path d="M116 80h58v34a29 8 0 0 1-58 0z" fill="#FFC81F" stroke="${INK}" stroke-width="4"/><ellipse cx="145" cy="80" rx="29" ry="9" fill="${PAPER}" stroke="${INK}" stroke-width="4"/>
    <path d="M188 80h58v34a29 8 0 0 1-58 0z" fill="#FFC81F" stroke="${INK}" stroke-width="4"/><ellipse cx="217" cy="80" rx="29" ry="9" fill="${PAPER}" stroke="${INK}" stroke-width="4"/></g>
  <g data-p="d1" data-hit="1"><path d="M48 134h72v22a36 9 0 0 1-72 0z" fill="${STEEL}" stroke="${INK}" stroke-width="4"/><path d="M62 145v18M84 147v18M106 145v18" stroke="${INK}" stroke-width="3"/><ellipse cx="84" cy="134" rx="36" ry="10" fill="${PAPER}" stroke="${INK}" stroke-width="4"/></g>
  <g data-hit="2"><ellipse data-p="hatlow" cx="42" cy="91" rx="37" ry="5" fill="#E0A800" stroke="${INK}" stroke-width="3"/><g data-p="hat"><ellipse cx="42" cy="84" rx="37" ry="6" fill="#FFC81F" stroke="${INK}" stroke-width="3"/><path d="M42 84V70" stroke="${INK}" stroke-width="4"/></g></g>
  <g data-p="crash" data-hit="7"><ellipse cx="312" cy="50" rx="46" ry="8" fill="#FFC81F" stroke="${INK}" stroke-width="3"/><circle cx="312" cy="46" r="5" fill="${INK}"/></g>
  <g data-p="guiro" data-hit="6"><rect x="330" y="112" width="22" height="66" rx="11" fill="${STEEL}" stroke="${INK}" stroke-width="3.5"/>${range(8).map((i) => `<path d="M334 ${122 + i * 6.4}h14" stroke="${INK}" stroke-width="2"/>`).join('')}<path data-p="fork" d="M318 128l22 8" stroke="#FF4F9A" stroke-width="5" stroke-linecap="round"/></g>
  <g data-hit="4" stroke="${INK}" stroke-width="3.5" fill="${PAPER}" stroke-linejoin="round">
    <g data-p="palmL"><g transform="translate(176 14) scale(-1 1)"><path d="M0 22V7a3 3 0 0 1 6 0V3a3 3 0 0 1 6 0v3a3 3 0 0 1 6 0v4a3 3 0 0 1 5 1v20q0 12-11 12Q5 43 1 35l-7-10a3.400 3.400 0 0 1 5-4z"/><path d="M6 7v11M12 6v12M18 10v8" stroke-width="2.200"/></g></g><g data-p="palmR"><g transform="translate(184 14) scale(1 1)"><path d="M0 22V7a3 3 0 0 1 6 0V3a3 3 0 0 1 6 0v3a3 3 0 0 1 6 0v4a3 3 0 0 1 5 1v20q0 12-11 12Q5 43 1 35l-7-10a3.400 3.400 0 0 1 5-4z"/><path d="M6 7v11M12 6v12M18 10v8" stroke-width="2.200"/></g></g></g>
  <g stroke="${INK}" stroke-linecap="round"><g data-p="stickL"><path d="M0 0L-34 -34" stroke-width="8"/><path d="M0 0L-34 -34" stroke="#FF8A3D" stroke-width="4"/></g><g data-p="stickR"><path d="M0 0L34 -34" stroke-width="8"/><path d="M0 0L34 -34" stroke="#FF8A3D" stroke-width="4"/></g></g>`,
  mount(r) {
    const e = new Float32Array(8);
    const kick = $(r, 'kick'), ring = $(r, 'ring'), hat = $(r, 'hat'), crash = $(r, 'crash'), snare = $(r, 'd1'), tom = $(r, 'd5'), guiro = $(r, 'guiro'), fork = $(r, 'fork'), pL = $(r, 'palmL'), pR = $(r, 'palmR');
    const sticks = [{ el: $(r, 'stickL'), x: 84, y: 130, up: 1, hx: 84, hy: 130 }, { el: $(r, 'stickR'), x: 146, y: 78, up: 1, hx: 146, hy: 78 }];
    let open = 0, crashT = 0;
    return {
      hit(n, v) {
        e[n] = Math.max(e[n], v);
        if (n === 3) { open = 1; e[2] = v; }
        if (n === 2) open = 0;
        if (n === 7) crashT = 0;
        const at = DRUM_AT[n];
        if (at && n !== 0) { const s = sticks[n === 1 || n === 7 ? (n === 7 ? 1 : 0) : n === 5 ? 1 : 1]; s.hx = at[0] + (n === 2 || n === 3 ? 22 : 0); s.hy = at[1] - 3; s.x = s.hx; s.y = s.hy; s.up = 0; }
      },
      frame(dt, t) {
        crashT += dt;
        const k = e[0];
        kick.setAttribute('transform', `translate(180 158) scale(${1 + k * 0.09}) translate(-180 -158)`);
        ring.setAttribute('r', String(50 + (1 - k) * 34));
        ring.setAttribute('opacity', String(k > 0.02 ? k * 0.8 : 0));
        snare.setAttribute('transform', `translate(${Math.sin(t * 90) * e[1] * 2.4} ${e[1] * 3})`);
        tom.setAttribute('transform', `translate(0 ${e[5] * 5})`);
        hat.setAttribute('transform', `translate(0 ${-open * 7 + e[2] * 3}) rotate(${Math.sin(t * 38) * (e[2] * 5)} 42 84)`);
        crash.setAttribute('transform', `rotate(${Math.sin(crashT * 13) * e[7] * 24 - 8} 312 50)`);
        guiro.setAttribute('transform', `rotate(${Math.sin(t * 50) * e[6] * 5} 341 145)`);
        fork.setAttribute('transform', `translate(0 ${Math.sin(t * 34) * e[6] * 18 + 8})`);
        const c = Math.max(0, 1 - e[4] * 1.5) * 12;
        pL.setAttribute('transform', `rotate(${-c} 166 56) translate(${-c * 0.7} 0)`);
        pR.setAttribute('transform', `rotate(${c} 194 56) translate(${c * 0.7} 0)`);
        for (const s of sticks) {
          s.up += (1 - s.up) * Math.min(1, dt * 14);
          s.el.setAttribute('transform', `translate(${s.x} ${s.y - s.up * 20}) rotate(${s.up * (s === sticks[0] ? 14 : -14)})`);
        }
        const rate = [9, 13, 16, 7, 12, 10, 14, 2.4];
        for (let i = 0; i < 8; i++) e[i] = fall(e[i], dt, rate[i]);
        open = fall(open, dt, 4);
      },
    };
  },
};

// ───────────── Teclas
const WHITE = [0, 2, 4, 5, 7, 9, 11];
function keys(low: number, count: number, x0: number, y: number, w: number, h: number) {
  let white = '', black = '', i = 0;
  for (let m = low; i < count; m++) {
    if (WHITE.includes(m % 12)) { white += `<rect data-k="${m}" data-hit="${m}" x="${x0 + i * w + 0.7}" y="${y}" width="${w - 1.4}" height="${h}" rx="2.5" fill="${PAPER}" stroke="${INK}" stroke-width="1.4"/>`; i++; }
    else if (i > 0) black += `<rect data-k="${m}" data-hit="${m}" x="${x0 + i * w - w * 0.31}" y="${y}" width="${w * 0.62}" height="${h * 0.6}" rx="2" fill="${INK}"/>`;
  }
  return white + black;
}
const PIANO_LOW = 48;
const piano: RigDef = {
  box: [360, 168],
  svg: `<ellipse cx="180" cy="158" rx="170" ry="8" fill="${INK}" opacity=".35"/>
  <path d="M34 118l-8 38M326 118l8 38" stroke="${INK}" stroke-width="9" stroke-linecap="round"/>
  <g data-p="sparks"></g>
  <path d="M14 44q0-12 12-12h308q12 0 12 12v76q0 8-8 8H22q-8 0-8-8z" fill="${INK}"/>
  <path d="M26 40h308" stroke="${PAPER}" stroke-width="2.5" opacity=".8"/>
  <path d="M22 50h316" stroke="#FF4F9A" stroke-width="4"/>
  ${keys(PIANO_LOW, 21, 22, 54, 15.05, 64)}
  <path d="M14 116h332v8q0 8-8 8H22q-8 0-8-8z" fill="${INK}"/>`,
  mount(r) {
    const map = new Map([...r.querySelectorAll<SVGRectElement>('[data-k]')].map((el) => [+el.dataset.k!, { el, e: 0, hold: 0, black: el.getAttribute('fill') === INK, x: +el.getAttribute('x')! + +el.getAttribute('width')! / 2 }]));
    const box = $(r, 'sparks');
    const sparks = range(14).map(() => { const c = document.createElementNS('http://www.w3.org/2000/svg', 'rect'); c.setAttribute('width', '7'); c.setAttribute('rx', '3.5'); c.setAttribute('fill', PAPER); c.setAttribute('opacity', '0'); box.append(c); return { c, a: 0, x: 0, h: 0 }; });
    let si = 0;
    return {
      hit(n, v, d) {
        while (n < PIANO_LOW) n += 12;
        while (n > PIANO_LOW + 35) n -= 12;
        const k = map.get(n);
        if (!k) return;
        k.e = v; k.hold = Math.min(d, 1.5);
        const s = sparks[si++ % sparks.length];
        s.a = 1; s.x = k.x; s.h = 6 + Math.min(26, d * 40);
      },
      frame(dt) {
        for (const k of map.values()) {
          if (!k.e && !k.hold) continue;
          k.hold = Math.max(0, k.hold - dt);
          if (!k.hold) k.e = fall(k.e, dt, 14);
          k.el.setAttribute('transform', `translate(0 ${k.e > 0.05 ? 3.5 : 0})`);
          k.el.setAttribute('fill', k.e > 0.05 ? (k.black ? '#FF4F9A' : '#FFC81F') : k.black ? INK : PAPER);
        }
        for (const s of sparks) {
          if (!s.a) continue;
          s.a = Math.max(0, s.a - dt * 1.3);
          s.c.setAttribute('x', String(s.x - 3.5));
          s.c.setAttribute('y', String(30 - (1 - s.a) * 30 - s.h * s.a));
          s.c.setAttribute('height', String(s.h * s.a + 0.01));
          s.c.setAttribute('opacity', String(s.a));
        }
      },
    };
  },
};

// ───────────── Cuerdas: guitarra y bajo
function strings(o: { box: [number, number]; body: string; tuning: number[]; nut: number; bridge: number; top: number; gap: number; color: string; amp: number; frets: number }): RigDef {
  const L = o.bridge - o.nut, n = o.tuning.length;
  const fx = (f: number) => o.nut + L * (1 - 2 ** (-f / 12));
  const mid = o.top + ((n - 1) * o.gap) / 2, half = ((n - 1) * o.gap) / 2 + 7;
  const y = (i: number) => o.top + (n - 1 - i) * o.gap; // la más grave abajo, como se ve de frente
  return {
    box: o.box,
    svg: `${o.body}
    <path d="M${o.nut - 4} ${mid - half}H${fx(o.frets) + 8}V${mid + half}H${o.nut - 4}z" fill="${INK}"/>
    <g stroke="${STEEL}" stroke-width="1.6">${range(o.frets).map((f) => `<path d="M${fx(f + 1)} ${mid - half + 1}v${half * 2 - 2}"/>`).join('')}</g>
    ${[3, 5, 7, 9, 12].map((f) => `<circle cx="${(fx(f) + fx(f - 1)) / 2}" cy="${mid}" r="2.6" fill="${PAPER}" opacity=".75"/>`).join('')}
    <path d="M${o.nut - 60} ${mid - half - 5}l56 3v${half * 2 + 4}l-56 3q-9-${half + 5} 0-${half * 2 + 10}z" fill="${o.color}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    ${range(n).map((i) => { const px = o.nut - 50 + (i % (n / 2)) * 15, up = i < n / 2; return `<g data-p="peg"><rect x="${px - 4}" y="${up ? mid - half - 15 : mid + half + 3}" width="8" height="12" rx="3" fill="${STEEL}" stroke="${INK}" stroke-width="2.5"/></g>`; }).join('')}
    <rect x="${o.bridge - 3}" y="${mid - half - 2}" width="11" height="${half * 2 + 4}" rx="3" fill="${INK}"/>
    ${range(n).map((i) => `<path data-p="s" fill="none" stroke="${PAPER}" stroke-width="${1.2 + (n - i) * (n === 4 ? 0.55 : 0.28)}" d="M${o.nut} ${y(i)}H${o.bridge}"/>`).join('')}
    ${range(n).map(() => `<circle data-p="f" r="6" fill="#FF4F9A" stroke="${INK}" stroke-width="2.5" opacity="0"/>`).join('')}
    <path data-p="pick" d="M-7 -6h14l-7 14z" fill="#FFC81F" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round" transform="translate(${o.bridge - 46} ${mid})"/>
    ${range(n).map((i) => `<rect data-hit="s${i}" x="${o.nut}" y="${y(i) - o.gap / 2}" width="${L}" height="${o.gap}" fill="transparent"/>`).join('')}`,
    mount(r) {
      const S = all(r, 's').map((el, i) => ({ el, open: o.tuning[i], e: 0, fret: 0, last: -1 })), F = all(r, 'f'), P = $(r, 'pick');
      let clock = 0, py = mid, target = mid;
      return {
        hit(m, v) {
          while (m < o.tuning[0]) m += 12;
          // El traste más bajo posible en una cuerda que no esté ocupada por este mismo acorde
          let best = -1, bf = 99;
          S.forEach((s, i) => { const f = m - s.open; if (f >= 0 && f <= o.frets && f < bf && clock - s.last > 0.03) { bf = f; best = i; } });
          if (best < 0) { best = n - 1; bf = Math.max(0, Math.min(o.frets, m - o.tuning[n - 1])) || 0; }
          Object.assign(S[best], { e: v, fret: bf, last: clock });
          target = y(best);
        },
        frame(dt, t) {
          clock += dt;
          py += (target - py) * Math.min(1, dt * 30);
          P.setAttribute('transform', `translate(${o.bridge - 46} ${py}) rotate(${Math.sin(t * 20) * 8 * S.reduce((a, s) => Math.max(a, s.e), 0)})`);
          S.forEach((s, i) => {
            const yy = y(i), a = s.fret ? fx(s.fret) - 2 : o.nut;
            if (s.e) {
              const A = Math.sin(t * (58 - i * 3)) * s.e * o.amp;
              s.el.setAttribute('d', `M${o.nut} ${yy}L${a} ${yy}Q${(a + o.bridge) / 2} ${yy + A * 2} ${o.bridge} ${yy}`);
              s.e = fall(s.e, dt, 3.2);
              if (!s.e) s.el.setAttribute('d', `M${o.nut} ${yy}H${o.bridge}`);
            }
            const on = s.e > 0.12 && s.fret > 0;
            F[i].setAttribute('opacity', on ? '1' : '0');
            if (on) { F[i].setAttribute('cx', String((fx(s.fret) + fx(s.fret - 1)) / 2)); F[i].setAttribute('cy', String(yy)); }
          });
        },
      };
    },
  };
}
const guitar = strings({
  box: [400, 156], tuning: [40, 45, 50, 55, 59, 64], nut: 76, bridge: 338, top: 53, gap: 9, color: '#C9531A', amp: 4, frets: 12,
  body: `<path d="M236 30c16-22 44-14 58-2 12 10 24 4 38-6 26-18 60 4 60 54s-34 72-60 54c-14-10-26-16-38-6-14 12-42 20-58-2-14-20-14-72 0-92z" fill="#FF8A3D" stroke="${INK}" stroke-width="5"/>
  <circle cx="276" cy="76" r="25" fill="${INK}"/><circle cx="276" cy="76" r="30" fill="none" stroke="${PAPER}" stroke-width="3" stroke-dasharray="5 4"/>`,
});
const bass = strings({
  box: [420, 146], tuning: [28, 33, 38, 43], nut: 76, bridge: 366, top: 53, gap: 13, color: '#1D7CC7', amp: 6, frets: 14,
  body: `<path d="M262 38c-20-6-30-24-10-32 30-10 50 14 74 14 36 0 82-2 82 52s-40 62-78 56c-28-4-44 20-72 12-20-8-12-26 6-34 10-6 12-62-2-68z" fill="#4FB3FF" stroke="${INK}" stroke-width="5"/>
  <path d="M296 94q34 34 92 6l-14 22q-44 14-78-6z" fill="${PAPER}" stroke="${INK}" stroke-width="3"/><circle cx="352" cy="112" r="5" fill="${INK}"/><circle cx="372" cy="107" r="5" fill="${INK}"/><rect x="318" y="46" width="14" height="54" rx="4" fill="${INK}"/>`,
});

// ───────────── Acordeón: el fuelle abre y cierra mientras hay notas
const PLEATS = 9;
const accordion: RigDef = {
  box: [320, 196],
  svg: `<ellipse cx="160" cy="186" rx="130" ry="8" fill="${INK}" opacity=".35"/>
  <g data-p="bellows"></g>
  <g data-p="left"><path d="M0 14q0-10 10-10h38v176H10q-10 0-10-10z" fill="#FF4F9A" stroke="${INK}" stroke-width="5"/><path d="M8 40h30M8 150h30" stroke="${PAPER}" stroke-width="4"/>${range(12).map((i) => `<circle data-p="lb" cx="${14 + (i % 2) * 17}" cy="${60 + Math.floor(i / 2) * 15}" r="5" fill="${PAPER}" stroke="${INK}" stroke-width="2"/>`).join('')}</g>
  <g data-p="right"><path d="M0 4h46q12 0 12 12v152q0 12-12 12H0z" fill="#FF4F9A" stroke="${INK}" stroke-width="5"/><path d="M10 14v160" stroke="${PAPER}" stroke-width="4"/>
    <rect x="50" y="18" width="34" height="148" rx="8" fill="${INK}"/>${range(30).map((i) => `<circle data-p="rb" data-hit="b${i}" cx="${58 + (i % 3) * 9.5}" cy="${26 + Math.floor(i / 3) * 14.6 + (i % 3) * 2}" r="4.4" fill="${PAPER}"/>`).join('')}
    <path d="M18 60q14 8 0 16M18 90q14 8 0 16M18 120q14 8 0 16" stroke="${INK}" stroke-width="4" fill="none" stroke-linecap="round"/></g>`,
  mount(r) {
    const B = $(r, 'bellows'), left = $(r, 'left'), right = $(r, 'right'), rb = all(r, 'rb'), lb = all(r, 'lb');
    const ribs = range(PLEATS * 2).map((i) => { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('fill', i % 2 ? '#C81E68' : INK); p.setAttribute('stroke', INK); p.setAttribute('stroke-width', '2'); B.append(p); return p; });
    const e = new Float32Array(30), le = new Float32Array(12);
    let w = 70, dir = 1, hold = 0, push = 0;
    return {
      hit(n, v, d) {
        const i = (((n - INST_INFO.accordion.low) % 30) + 30) % 30;
        e[i] = v;
        le[(n * 5) % 12] = v;
        hold = Math.max(hold, Math.min(d, 1.2));
        push = Math.max(push, v);
        if (Math.random() < 0.12) dir *= -1;
      },
      frame(dt) {
        hold = Math.max(0, hold - dt);
        push = hold ? push : fall(push, dt, 8);
        w += dir * dt * 62 * push;
        if (w > 116) { w = 116; dir = -1; }
        if (w < 44) { w = 44; dir = 1; }
        const L = 160 - w / 2 - 62, bx = L + 48, tilt = (w - 80) * 0.05;
        left.setAttribute('transform', `translate(${L} 0) rotate(${-tilt} 24 180)`);
        right.setAttribute('transform', `translate(${bx + w} 0) rotate(${tilt} 24 180)`);
        const pw = w / ribs.length;
        ribs.forEach((p, i) => {
          const x = bx + i * pw, out = i % 2 ? 0 : 5, fan = Math.sin(((i + 0.5) / ribs.length) * Math.PI) * w * 0.05;
          p.setAttribute('d', `M${x} ${10 + out - fan}L${x + pw} ${15 - out - fan}V${170 + out}L${x} ${175 - out}z`);
        });
        for (let i = 0; i < 30; i++) if (e[i]) { rb[i].setAttribute('fill', e[i] > 0.15 ? '#FFC81F' : PAPER); rb[i].setAttribute('r', e[i] > 0.15 ? '5.4' : '4.4'); e[i] = fall(e[i], dt, 5); }
        for (let i = 0; i < 12; i++) if (le[i]) { lb[i].setAttribute('fill', le[i] > 0.15 ? '#FFC81F' : PAPER); le[i] = fall(le[i], dt, 5); }
      },
    };
  },
};

// ───────────── Trompeta: pistones con la digitación real de una trompeta en Si bemol
const FING = ['', '123', '13', '23', '12', '1', '2', '', '23', '12', '1', '2']; // Do escrito grave → Si
const HIGH = ['', '12', '1', '2', '', '1', '2', '', '23', '12', '1', '2'];
export function fingering(concert: number) {
  const w = concert + 2; // la trompeta en Si♭ lee un tono arriba
  if (w < 60) return ({ 54: '123', 55: '13', 56: '23', 57: '12', 58: '1', 59: '2' } as Record<number, string>)[w] ?? '123';
  return (w >= 72 ? HIGH : FING)[w % 12];
}
const trumpet: RigDef = {
  box: [340, 150],
  svg: `<g data-p="waves" fill="none" stroke="${PAPER}" stroke-width="5" stroke-linecap="round">${range(3).map(() => '<path data-p="w" opacity="0"/>').join('')}</g>
  <g data-p="horn">
  <g fill="none" stroke="${INK}" stroke-width="17" stroke-linecap="round"><path d="M250 58H120Q88 58 88 84t32 26h96q28 0 28-26"/><path d="M306 58H110"/></g>
  <g fill="none" stroke="#B9E34B" stroke-width="9" stroke-linecap="round"><path d="M250 58H120Q88 58 88 84t32 26h96q28 0 28-26"/><path d="M306 58H110"/></g>
  <path d="M132 50Q74 50 44 14q-6-6-10 0-10 44 0 88 4 6 10 0Q74 66 132 66z" fill="#B9E34B" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><ellipse cx="38" cy="58" rx="9" ry="44" fill="#7FA41E" stroke="${INK}" stroke-width="4"/>
  <path d="M304 48l14 4v12l-14 4z" fill="${STEEL}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
  ${[0, 1, 2].map((i) => `<g data-p="valve"><path d="M${168 + i * 26} 14v34" stroke="${INK}" stroke-width="7"/><path d="M${168 + i * 26} 16v32" stroke="${STEEL}" stroke-width="3"/><rect x="${159 + i * 26}" y="8" width="18" height="8" rx="4" fill="${PAPER}" stroke="${INK}" stroke-width="3"/></g><rect x="${158 + i * 26}" y="38" width="20" height="82" rx="6" fill="#B9E34B" stroke="${INK}" stroke-width="4"/><path d="M${158 + i * 26} 54h20M${158 + i * 26} 104h20" stroke="${INK}" stroke-width="3"/>`).join('')}
  </g>`,
  mount(r) {
    const V = all(r, 'valve'), W = all(r, 'w'), H = $(r, 'horn');
    const pos = [0, 0, 0], want = [0, 0, 0], ring = [0, 0, 0];
    let e = 0, hold = 0, next = 0, spawn = 0;
    return {
      hit(n, v, d) {
        const f = fingering(n);
        for (let i = 0; i < 3; i++) want[i] = f.includes(String(i + 1)) ? 1 : 0;
        e = v; hold = Math.min(d, 2); spawn = 0;
      },
      frame(dt, t) {
        hold = Math.max(0, hold - dt);
        if (!hold) { e = fall(e, dt, 7); if (e < 0.1) want.fill(0); }
        V.forEach((el, i) => { pos[i] += (want[i] - pos[i]) * Math.min(1, dt * 32); el.setAttribute('transform', `translate(0 ${pos[i] * 17})`); });
        H.setAttribute('transform', `rotate(${-e * 5 + Math.sin(t * 34) * e * 0.5} 306 58)`);
        spawn -= dt;
        if (hold && spawn <= 0) { ring[next++ % 3] = 1; spawn = 0.16; }
        W.forEach((el, i) => {
          if (!ring[i]) return;
          ring[i] = Math.max(0, ring[i] - dt * 2);
          const k = 1 - ring[i], x = 26 - k * 24, h = 24 + k * 32;
          el.setAttribute('d', `M${x} ${58 - h}Q${x - 14 - k * 8} 58 ${x} ${58 + h}`);
          el.setAttribute('opacity', String(ring[i] * 0.9));
        });
      },
    };
  },
};

// ───────────── Sintetizador: pantalla con la onda real que está sonando
const SYN_LOW = 48;
const synth: RigDef = {
  box: [340, 150],
  svg: `<ellipse cx="170" cy="142" rx="158" ry="7" fill="${INK}" opacity=".35"/>
  <rect x="8" y="12" width="324" height="124" rx="12" fill="#B3A6FF" stroke="${INK}" stroke-width="5"/>
  <rect x="22" y="24" width="150" height="42" rx="6" fill="${INK}"/><path data-p="osc" d="M28 45H166" stroke="#B9E34B" stroke-width="2.8" fill="none" stroke-linejoin="round"/>
  ${range(4).map((i) => `<g data-p="knob" transform="translate(${198 + i * 36} 45)"><circle r="13" fill="${INK}"/><path d="M0 -4V-11" stroke="${PAPER}" stroke-width="3.5" stroke-linecap="round"/></g>`).join('')}
  <rect x="18" y="74" width="304" height="56" rx="4" fill="${INK}"/>${keys(SYN_LOW, 21, 21, 77, 14.2, 50)}`,
  mount(r) {
    const osc = $(r, 'osc'), knobs = all(r, 'knob');
    const map = new Map([...r.querySelectorAll<SVGRectElement>('[data-k]')].map((el) => [+el.dataset.k!, { el, e: 0, hold: 0, black: el.getAttribute('fill') === INK }]));
    let drive = 0;
    const turn = [0, 0, 0, 0];
    return {
      hit(n, v, d) {
        while (n < SYN_LOW) n += 12;
        while (n > SYN_LOW + 35) n -= 12;
        const k = map.get(n);
        if (k) { k.e = v; k.hold = Math.min(d, 6); }
        drive = 1;
        turn[n % 4] += 0.6;
      },
      frame(dt, _t, wave) {
        for (const k of map.values()) {
          if (!k.e && !k.hold) continue;
          k.hold = Math.max(0, k.hold - dt);
          if (!k.hold) k.e = fall(k.e, dt, 12);
          k.el.setAttribute('fill', k.e > 0.05 ? (k.black ? '#FF4F9A' : '#B9E34B') : k.black ? INK : PAPER);
          k.el.setAttribute('transform', `translate(0 ${k.e > 0.05 ? 2.5 : 0})`);
        }
        drive = fall(drive, dt, 1);
        knobs.forEach((el, i) => el.setAttribute('transform', `translate(${198 + i * 36} 45) rotate(${Math.sin(turn[i]) * 120})`));
        if (wave) {
          let d = '';
          for (let i = 0; i <= 46; i++) d += `${i ? 'L' : 'M'}${28 + i * 3} ${(45 - Math.max(-17, Math.min(17, wave[i * 5] * 70))).toFixed(1)}`;
          osc.setAttribute('d', d);
        }
      },
    };
  },
};

export const RIGS: Record<Inst, RigDef> = { drums, bass, guitar, piano, accordion, trumpet, synth };
