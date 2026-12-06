export type Mark = {
  x: number;
  y: number;
  kind: 'keep' | 'remove' | 'brush' | 'erase';
};
export type MaskSettings = { auto: boolean; tolerance: number; marks: Mark[]; subject?:{bits:string;recipe:string} };
// Use the most frequent border colour as a background seed. Flooding only
// contiguous candidates protects enclosed petals of the same colour.
export function maskPixels(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  settings: MaskSettings,
) {
  const n = w * h,
    original = data.slice(),
    key = (i: number) =>
      (data[i * 4] >> 4) * 256 +
      (data[i * 4 + 1] >> 4) * 16 +
      (data[i * 4 + 2] >> 4);
  const freq = new Map<number, { count: number; pixel: number }>();
  const border: number[] = [];
  for (let i = 0; i < n; i++)
    if (i < w || i >= n - w || i % w === 0 || i % w === w - 1) {
      border.push(i);
      if (!data[i * 4 + 3]) continue;
      const k = key(i),
        v = freq.get(k) || { count: 0, pixel: i };
      v.count++;
      freq.set(k, v);
    }
  const sample = (x: number, y: number) =>
    Math.min(w - 1, Math.max(0, Math.round(x * (w - 1)))) +
    Math.min(h - 1, Math.max(0, Math.round(y * (h - 1)))) * w;
  const pos = settings.marks
      .filter((m) => m.kind === 'keep')
      .map((m) => sample(m.x, m.y)),
    neg = settings.marks
      .filter((m) => m.kind === 'remove')
      .map((m) => sample(m.x, m.y));
  const background = settings.auto
    ? [...freq.values()].sort((a, b) => b.count - a.count)[0]
    : undefined;
  const palette = [...neg];
  if (background) palette.push(background.pixel);
  const distance = (i: number, j: number) =>
    (original[i * 4] - original[j * 4]) ** 2 +
    (original[i * 4 + 1] - original[j * 4 + 1]) ** 2 +
    (original[i * 4 + 2] - original[j * 4 + 2]) ** 2;
  const seen = new Uint8Array(n),
    queue = new Int32Array(n);
  let count = 0;
  function add(i: number) {
    if (seen[i]) return;
    seen[i] = 1;
    let d = Infinity;
    for (const s of palette) d = Math.min(d, distance(i, s));
    if (d > settings.tolerance ** 2 * 3 || pos.some((s) => distance(i, s) <= d))
      return;
    queue[count++] = i;
  }
  if (background) border.forEach(add);
  neg.forEach(add);
  for (let t = 0; t < count; t++) {
    const i = queue[t];
    data[i * 4 + 3] = 0;
    if (i % w) add(i - 1);
    if (i % w < w - 1) add(i + 1);
    if (i >= w) add(i - w);
    if (i < n - w) add(i + w);
  }
  if(settings.subject){
    const bits=atob(settings.subject.bits);
    if(bits.length!==Math.ceil(n/8))throw Error('主体蒙版尺寸不匹配');
    for(let i=0;i<n;i++)if(!(bits.charCodeAt(i>>3)&(1<<(i%8))))data[i*4+3]=0;
  }
  const radius = Math.max(1, Math.round(Math.min(w, h) * 0.025));
  for (const m of settings.marks) {
    if (m.kind !== 'brush' && m.kind !== 'erase') continue;
    const p = sample(m.x, m.y),
      cx = p % w,
      cy = Math.floor(p / w);
    for (
      let y = Math.max(0, cy - radius);
      y <= Math.min(h - 1, cy + radius);
      y++
    )
      for (
        let x = Math.max(0, cx - radius);
        x <= Math.min(w - 1, cx + radius);
        x++
      )
        if ((x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2) {
          const off = (y * w + x) * 4 + 3;
          data[off] = m.kind === 'erase' ? 0 : original[off];
        }
  }
}
