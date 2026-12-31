/** WAV estéreo de 16 bits. */
export function encodeWav(ch: Float32Array[], sr: number): Blob {
  const n = ch[0].length, c = ch.length;
  const v = new DataView(new ArrayBuffer(44 + n * c * 2));
  const str = (o: number, s: string) => [...s].forEach((x, i) => v.setUint8(o + i, x.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n * c * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, c, true); v.setUint32(24, sr, true); v.setUint32(28, sr * c * 2, true);
  v.setUint16(32, c * 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * c * 2, true);
  let o = 44;
  for (let i = 0; i < n; i++) for (let k = 0; k < c; k++, o += 2) v.setInt16(o, Math.max(-1, Math.min(1, ch[k][i])) * 32767, true);
  return new Blob([v], { type: 'audio/wav' });
}
