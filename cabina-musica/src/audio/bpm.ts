/** Calcula el tempo y dónde cae el primer golpe, buscando el pulso que mejor explica los ataques del audio. */
export function detectBpm(data: Float32Array, sr: number): { bpm: number; beat: number } | null {
  const hop = Math.round(sr / 200), rate = sr / hop;
  const start = Math.max(0, Math.floor((data.length - sr * 60) / 2)), end = Math.min(data.length, start + sr * 60);
  const n = Math.floor((end - start) / hop);
  if (n < rate * 6) return null;
  const on = new Float32Array(n);
  let prev = 0, lp = 0;
  const k = 1 - Math.exp((-2 * Math.PI * 180) / sr); // graves: ahí vive el bombo
  for (let i = 0; i < n; i++) {
    let e = 0, eh = 0;
    for (let j = 0; j < hop; j++) {
      const x = data[start + i * hop + j];
      lp += k * (x - lp);
      e += lp * lp;
      eh += (x - lp) * (x - lp);
    }
    const v = Math.log1p(200 * Math.sqrt(e / hop)) + 0.4 * Math.log1p(200 * Math.sqrt(eh / hop));
    on[i] = Math.max(0, v - prev);
    prev = v;
  }
  const mean = on.reduce((a, b) => a + b, 0) / n;
  if (mean < 1e-4) return null;
  for (let i = 0; i < n; i++) on[i] -= mean;
  const corr = (lag: number) => {
    const a = Math.floor(lag), f = lag - a;
    let s = 0;
    for (let i = 0; i + a + 1 < n; i++) s += on[i] * (on[i + a] * (1 - f) + on[i + a + 1] * f);
    return s / (n - a);
  };
  let best = 0, bpm = 0;
  const score = (b: number) => {
    const lag = (60 * rate) / b;
    const pref = Math.exp(-0.5 * (Math.log2(b / 115) / 0.75) ** 2); // entre el doble y la mitad, preferir lo común
    // El compás completo (4 y 8 tiempos) también cuenta: así el dembow (3-3-2) o el swing no engañan
    return (1.5 * corr(lag) + 0.5 * corr(lag * 2) + corr(lag * 4) + 0.5 * corr(lag * 8)) * pref;
  };
  for (let b = 65; b <= 180; b += 0.5) { const s = score(b); if (s > best) { best = s; bpm = b; } }
  if (!bpm) return null;
  // Afinar con retardos largos, donde un error pequeño se nota más
  let fine = bpm, fs = -Infinity;
  for (let b = bpm - 1; b <= bpm + 1; b += 0.02) {
    const lag = (60 * rate) / b;
    const s = corr(lag * 8) + corr(lag * 16) + corr(lag * 4);
    if (s > fs) { fs = s; fine = b; }
  }
  const period = (60 * rate) / fine;
  let ph = 0, ps = -Infinity;
  for (let o = 0; o < period; o++) {
    let s = 0;
    for (let i = o; i < n; i += period) s += on[Math.round(i)] ?? 0;
    if (s > ps) { ps = s; ph = o; }
  }
  const spb = 60 / fine;
  return { bpm: Math.round(fine * 10) / 10, beat: (start / sr + ph / rate) % spb };
}
