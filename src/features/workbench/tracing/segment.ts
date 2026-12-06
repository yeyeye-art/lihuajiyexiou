export type RGB = [number, number, number];
export type Region = {
  id: number;
  color: string;
  area: number;
  opacity: number;
  neighbors: number[];
  geometry?: string;
};
export type MapResult = {
  width: number;
  height: number;
  labels: Int32Array;
  regions: Region[];
};
const linear = Array.from({ length: 256 }, (_, i) =>
  i <= 10 ? i / 3294.6 : ((i / 255 + 0.055) / 1.055) ** 2.4,
);
function lab(rgb: RGB): RGB {
  const [r, g, b] = rgb.map((x) => linear[Math.round(x)]);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
function dist(a: RGB, b: RGB) {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
}
export function segment(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  count: number,
  locked: string[] = [],
  mono = false,
): MapResult {
  const n = width * height;
  if (n > 1024 ** 2 || data.length !== 4 * n || count < 4 || count > 64)
    throw Error('工作图尺寸或色数无效');
  const bins = new Map<number, { sum: RGB; w: number }>();
  const keys = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    const off = i * 4,
      a = data[off + 3];
    if (!a) continue;
    let r = data[off],
      g = data[off + 1],
      b = data[off + 2];
    if (mono) r = g = b = 0.2126 * r + 0.7152 * g + 0.0722 * b >= 160 ? 255 : 0;
    const key = (r >> 3) * 1024 + (g >> 3) * 32 + (b >> 3);
    keys[i] = key;
    let bin = bins.get(key);
    if (!bin) {
      bin = { sum: [0, 0, 0], w: 0 };
      bins.set(key, bin);
    }
    bin.sum[0] += r * a;
    bin.sum[1] += g * a;
    bin.sum[2] += b * a;
    bin.w += a;
  }
  const samples = [...bins.entries()]
    .map(([key, v]) => {
      const rgb = v.sum.map((x) => x / v.w) as RGB;
      return { key, rgb, lab: lab(rgb), w: v.w };
    })
    .sort((a, b) => b.w - a.w);
  const colors = locked.map((s) => {
    if (!/^#[a-f\d]{6}$/i.test(s)) throw Error('锁定色须为六位色值');
    return [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) as RGB;
  });
  if (colors.length > count) throw Error('锁定色超过指定色数');
  const centers = colors.map(lab);
  const minima = samples.map((v) =>
    Math.min(Infinity, ...centers.map((c) => dist(v.lab, c))),
  );
  while (centers.length < count && samples.length) {
    let best = 0;
    samples.forEach((v, i) => {
      if (centers.length)
        minima[i] = Math.min(
          minima[i],
          dist(v.lab, centers[centers.length - 1]),
        );
      if (minima[i] * v.w > minima[best] * samples[best].w) best = i;
    });
    if (minima[best] < 1e-12) break;
    colors.push(samples[best].rgb);
    centers.push(samples[best].lab);
  }
  const lookup = new Uint8Array(32768);
  for (let pass = 0; pass < 4; pass++) {
    const sums = colors.map(() => [0, 0, 0, 0]);
    for (const v of samples) {
      let k = 0;
      for (let j = 1; j < centers.length; j++)
        if (dist(v.lab, centers[j]) < dist(v.lab, centers[k])) k = j;
      lookup[v.key] = k;
      for (let c = 0; c < 3; c++) sums[k][c] += v.rgb[c] * v.w;
      sums[k][3] += v.w;
    }
    if (pass < 3)
      sums.forEach((s, k) => {
        if (k >= locked.length && s[3]) {
          colors[k] = s.slice(0, 3).map((x) => x / s[3]) as RGB;
          centers[k] = lab(colors[k]);
        }
      });
  }
  const labels = new Int32Array(n),
    queue = new Int32Array(n),
    regions: Region[] = [];
  for (let i = 0; i < n; i++) {
    if (keys[i] < 0 || labels[i]) continue;
    const k = lookup[keys[i]],
      id = regions.length + 1;
    let size = 1,
      alpha = 0;
    queue[0] = i;
    labels[i] = id;
    if (id > 100000) throw Error('区域过多，请降低工作副本比例或色数');
    const visit = (j: number) => {
      if (!labels[j] && keys[j] >= 0 && lookup[keys[j]] === k) {
        labels[j] = id;
        queue[size++] = j;
      }
    };
    for (let t = 0; t < size; t++) {
      const j = queue[t];
      alpha += data[j * 4 + 3];
      if (j % width) visit(j - 1);
      if (j % width < width - 1) visit(j + 1);
      if (j >= width) visit(j - width);
      if (j < n - width) visit(j + width);
    }
    regions.push({
      id,
      color:
        '#' +
        colors[k]
          .map((x) => Math.round(x).toString(16).padStart(2, '0'))
          .join(''),
      area: size,
      opacity: alpha / (255 * size),
      neighbors: [],
    });
  }
  const adj = regions.map(() => new Set<number>());
  for (let i = 0; i < n; i++) {
    const a = labels[i];
    if (!a) continue;
    for (const b of [
      i % width ? labels[i - 1] : 0,
      i >= width ? labels[i - width] : 0,
    ])
      if (b && a !== b) {
        adj[a - 1].add(b);
        adj[b - 1].add(a);
      }
  }
  regions.forEach((r, i) => (r.neighbors = [...adj[i]]));
  return { width, height, labels, regions };
}
