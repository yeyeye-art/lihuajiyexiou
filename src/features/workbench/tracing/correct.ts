import { segment, type MapResult, type Region } from './segment.ts';
type XY = [number, number];
export type Edit = {
  kind:
    | 'merge'
    | 'split'
    | 'delete'
    | 'paint'
    | 'erase'
    | 'color'
    | 'new'
    | 'replace'
    | 'local'
    | 'geometry'
    | 'palette';
  id: number;
  other?: number;
  line?: XY[];
  color?: string;
  radius?: number;
  colors?: number;
  geometry?: string;
};
export function correct(
  input: MapResult,
  edit: Edit,
  original?: Uint8ClampedArray,
  coverage?: Uint8ClampedArray,
): MapResult {
  const { width, height } = input,
    labels = input.labels.slice();
  const old = new Map(input.regions.map((r) => [r.id, r]));
  const src = old.get(edit.id);
  if (!src && edit.kind !== 'new') throw Error('请先选择区域');
  const fresh = input.regions.reduce((n, r) => Math.max(n, r.id), 0) + 1;
  if (src && !['color', 'replace', 'palette', 'new'].includes(edit.kind))
    old.set(src.id, { ...src, geometry: undefined });
  if (edit.kind === 'merge' && !src?.neighbors.includes(edit.other!))
    throw Error('只能合并相邻区域');
  if (edit.kind === 'new' || edit.kind === 'split')
    old.set(fresh, {
      id: fresh,
      color: src?.color || '#597658',
      area: 0,
      neighbors: [],
      opacity: src?.opacity ?? 1,
    });
  if (edit.kind === 'color' && src) old.set(src.id, { ...src, color: edit.color! });
  if (edit.kind === 'replace' && src)
    for (const r of old.values()) {
      if (r.color === src.color) old.set(r.id, { ...r, color: edit.color! });
    }
  if (edit.kind === 'palette') {
    const swatches = ['#f8f6ef', '#ede9df', '#c8d6c9', '#7b9480', '#3f5a4f', '#c95a4a'];
    const rgb = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
    for (const r of old.values()) {
      const p = rgb(r.color);
      const distance = (s: string) => rgb(s).reduce((sum, v, i) => sum + (v - p[i]) ** 2, 0);
      old.set(r.id, {
        ...r,
        color: swatches.reduce((a, b) => (distance(a) <= distance(b) ? a : b)),
      });
    }
  }
  if (edit.kind === 'local' && src && original) {
    const pixels = original.slice();
    for (let i = 0; i < labels.length; i++) if (labels[i] !== src.id) pixels[4 * i + 3] = 0;
    const part = segment(pixels, width, height, edit.colors || 4);
    if (part.regions.length < 2) throw Error('所选区域的原图颜色无法再分开');
    const main = part.regions.reduce((a, b) => (a.area >= b.area ? a : b)).id;
    const ids = new Map(part.regions.map((r) => [r.id, r.id === main ? src.id : fresh + r.id]));
    for (const r of part.regions) {
      const id = ids.get(r.id)!;
      old.set(id, { ...r, id });
    }
    for (let i = 0; i < labels.length; i++)
      if (part.labels[i]) labels[i] = ids.get(part.labels[i])!;
  }
  if (edit.kind === 'geometry' && src && coverage) {
    let retained = 0;
    for (let i = 0; i < labels.length; i++) {
      if (coverage[i * 4 + 3] > 127) {
        if (labels[i] && labels[i] !== src.id) throw Error('该轮廓会覆盖相邻区域');
        labels[i] = src.id;
        retained++;
      } else if (labels[i] === src.id) labels[i] = 0;
    }
    if (!retained) throw Error('区域过小');
    old.set(src.id, { ...src, geometry: edit.geometry });
  }
  const line = edit.line || [];
  if (edit.kind === 'split') {
    if (line.length < 2) throw Error('请从区域一侧拖到另一侧');
    const [a, b] = [line[0], line[line.length - 1]];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.25) throw Error('请从区域一侧画到另一侧');
    // Flip chord-side membership between the freehand stroke and its chord.
    const crossings = Array.from({ length: height }, () => [] as number[]);
    if (line.length > 2)
      line.forEach((p, i) => {
        const q = line[(i + 1) % line.length];
        for (
          let y = Math.max(0, Math.ceil(Math.min(p[1], q[1]) - 0.5));
          y < Math.min(height, Math.ceil(Math.max(p[1], q[1]) - 0.5));
          y++
        ) {
          crossings[y].push(p[0] + ((y + 0.5 - p[1]) * (q[0] - p[0])) / (q[1] - p[1]));
        }
      });
    for (const row of crossings) row.sort((x, y) => x - y);
    let changed = 0;
    for (let y = 0; y < height; y++) {
      let edges = 0;
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        while (edges < crossings[y].length && crossings[y][edges] <= x + 0.5) edges++;
        const side = (x + 0.5 - a[0]) * (b[1] - a[1]) - (y + 0.5 - a[1]) * (b[0] - a[0]) > 0;
        if (labels[i] === edit.id && side !== Boolean(edges % 2)) {
          labels[i] = fresh;
          changed++;
        }
      }
    }
    if (!changed || changed === src?.area) throw Error('分割线需穿过所选区域');
  } else if (edit.kind === 'delete' || edit.kind === 'merge') {
    const from = edit.kind === 'delete' ? edit.id : edit.other!,
      to = edit.kind === 'delete' ? 0 : edit.id;
    for (let i = 0; i < labels.length; i++) if (labels[i] === from) labels[i] = to;
  } else if (['paint', 'erase', 'new'].includes(edit.kind)) {
    const radius = edit.radius || 2,
      to = edit.kind === 'new' ? fresh : edit.kind === 'erase' ? 0 : edit.id;
    function dot(x: number, y: number) {
      for (let j = Math.max(0, Math.floor(y - radius)); j < Math.min(height, y + radius + 1); j++)
        for (
          let k = Math.max(0, Math.floor(x - radius));
          k < Math.min(width, x + radius + 1);
          k++
        ) {
          if ((k - x) ** 2 + (j - y) ** 2 > radius ** 2) continue;
          const i = j * width + k;
          if (edit.kind === 'erase' ? labels[i] === edit.id : !labels[i]) labels[i] = to;
        }
    }
    line.forEach(([x, y], i) => {
      const [sx, sy] = line[Math.max(0, i - 1)],
        steps = Math.max(1, Math.ceil(Math.hypot(x - sx, y - sy)));
      for (let t = 1; t <= steps; t++)
        dot(sx + ((x - sx) * t) / steps, sy + ((y - sy) * t) / steps);
    });
  }
  // Painting, cutting or erasing may leave several islands with the same label.
  // Retain the original ID on the largest remaining island.
  if (['split', 'paint', 'erase', 'new'].includes(edit.kind)) {
    const visited = new Uint8Array(labels.length);
    const queue = new Int32Array(labels.length);
    let nextId = fresh + 1;
    const largest = new Map<number, Int32Array>();
    for (let start = 0; start < labels.length; start++) {
      const id = labels[start];
      if (visited[start] || !id || (id !== edit.id && id !== fresh)) continue;
      let count = 1;
      queue[0] = start;
      visited[start] = 1;
      function visit(i: number) {
        if (labels[i] !== id || visited[i]) return;
        visited[i] = 1;
        queue[count++] = i;
      }
      for (let j = 0; j < count; j++) {
        const i = queue[j];
        if (i % width) visit(i - 1);
        if (i % width < width - 1) visit(i + 1);
        if (i >= width) visit(i - width);
        if (i + width < labels.length) visit(i + width);
      }
      const previous = largest.get(id);
      const keep = !previous || count > previous.length;
      const moved = keep ? previous : queue.subarray(0, count);
      if (keep) largest.set(id, queue.slice(0, count));
      if (moved) {
        old.set(nextId, { ...old.get(id)!, id: nextId, geometry: undefined });
        for (const i of moved) labels[i] = nextId;
        nextId++;
      }
    }
  }
  const areas = new Map<number, number>(),
    adj = new Map<number, Set<number>>();
  for (let i = 0; i < labels.length; i++) {
    const v = labels[i];
    if (!v) continue;
    areas.set(v, (areas.get(v) || 0) + 1);
    for (const b of [i % width ? labels[i - 1] : 0, i >= width ? labels[i - width] : 0])
      if (b && v !== b) {
        if (!adj.has(v)) adj.set(v, new Set());
        if (!adj.has(b)) adj.set(b, new Set());
        adj.get(v)!.add(b);
        adj.get(b)!.add(v);
      }
  }
  const regions: Region[] = [...areas].map(([id, area]) => ({
    ...old.get(id)!,
    area,
    neighbors: [...(adj.get(id) || [])],
  }));
  return { width, height, labels, regions };
}
