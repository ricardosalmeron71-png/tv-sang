import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

const P: Record<string, string> = {
  play: 'M7 4.5v15l12.5-7.5z', stop: 'M6 6h12v12H6z', pause: 'M7 5h3.6v14H7zM13.4 5H17v14h-3.6z',
  next: 'M5 5l10 7-10 7zM16 5h3v14h-3z', prev: 'M19 5L9 12l10 7zM5 5h3v14H5z',
  undo: 'M9 5L4 10l5 5v-3.4h5a3.6 3.6 0 010 7.2H8V21h6a5.8 5.8 0 000-11.6H9z',
  close: 'M6.4 5L12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4L12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z',
  plus: 'M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z', down: 'M6 9l6 6 6-6 1.4 1.4L12 17.8 4.6 10.4z',
  rec: 'M12 6a6 6 0 100 12 6 6 0 000-12z', crear: 'M4 5h4v4H4zM10 5h4v4h-4zM4 11h4v4H4zM16 11h4v4h-4zM10 17h4v3h-4zM16 5h4v4h-4z',
  escenario: 'M3 4h18v3c-3 0-4 3-4 6H7c0-3-1-6-4-6zM5 15h14v5H5z', mezclar: 'M6 4h2v8h2v3H8v5H6v-5H4v-3h2zM16 4h2v3h2v3h-2v10h-2V10h-2V7h2z',
  escuchar: 'M12 4a8 8 0 00-8 8v7h5v-7H6a6 6 0 0112 0h-3v7h5v-7a8 8 0 00-8-8z', canciones: 'M9 5l11-2v13.2A3 3 0 1118 13.4V7.4l-7 1.3v9.5A3 3 0 119 15.4z',
  search: 'M10.5 4a6.5 6.5 0 105 10.7l4.4 4.4 1.4-1.4-4.4-4.4A6.5 6.5 0 0010.5 4zm0 2a4.5 4.5 0 110 9 4.5 4.5 0 010-9z',
  spark: 'M12 3l2 6.5 6.5 2.5-6.5 2.5L12 21l-2-6.5L3.500 12 10 9.500z', share: 'M12 3l5 5-1.400 1.400L13 6.800V15h-2V6.800L8.400 9.400 7 8zM5 13h2v6h10v-6h2v8H5z',
  trash: 'M9 4h6l1 2h4v2H4V6h4zM6 9h12l-1 12H7z', copy: 'M8 4h11v13h-2V6H8zM5 8h10v13H5z', cast: 'M4 5h16v14h-6v-2h4V7H6v3H4zM4 12a7 7 0 017 7H9a5 5 0 00-5-5zM4 16a3 3 0 013 3H4z',
  shuffle: 'M16 4l5 4-5 4V9h-2l-7 9H3v-2h3l7-9h3zM3 6h4l2 2.600-1.300 1.600L6 8H3zM13 14l1.300-1.600L15 13.500h1v-3l5 4-5 4v-3h-2z', heart: 'M12 20S4 15 4 9.500A4.500 4.500 0 0112 7a4.500 4.500 0 018 2.500C20 15 12 20 12 20z',
};
export const Icon = ({ n, s = 22 }: { n: string; s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={P[n]} /></svg>;

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} class="sheet" aria-label={title} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current?.close()}>
      <div class="sheet-in">
        <header><h2>{title}</h2><button class="icon" aria-label="Cerrar" onClick={() => ref.current?.close()}><Icon n="close" /></button></header>
        {children}
      </div>
    </dialog>
  );
}

export function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return <div class="seg" role="group" aria-label={label}>{options.map(([v, t]) => <button key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{t}</button>)}</div>;
}

export function Slider({ label, value, min, max, step = 0.01, onInput, show, reset }: { label: string; value: number; min: number; max: number; step?: number; onInput: (v: number) => void; show?: string; reset?: number }) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label class="slider" onDblClick={() => reset !== undefined && onInput(reset)}>
      <span>{label}{show !== undefined && <b>{show}</b>}</span>
      <input type="range" min={min} max={max} step={step} value={value} aria-valuetext={show} style={{ '--p': `${pct}%` }} onInput={(e) => onInput(+e.currentTarget.value)} />
    </label>
  );
}

/** Ejecuta `f` en cada cuadro mientras el componente está en pantalla. */
export function useFrame(f: (dt: number, t: number) => void) {
  const cb = useRef(f);
  cb.current = f;
  useEffect(() => {
    let id = 0, last = performance.now();
    const loop = (t: number) => { cb.current(Math.min(0.1, (t - last) / 1000), t / 1000); last = t; id = requestAnimationFrame(loop); };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, []);
}
export const clock = (sec: number) => `${Math.floor(Math.max(0, sec) / 60)}:${String(Math.floor(Math.max(0, sec) % 60)).padStart(2, '0')}`;

export async function shareFile(blob: Blob, name: string) {
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
