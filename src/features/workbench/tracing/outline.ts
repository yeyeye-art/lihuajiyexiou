import type { MapResult } from './segment';
import { decode, encode, smooth } from './curves.ts';
/** Walk the directed pixel edges with the foreground on the right. Inner rings
 * then wind oppositely to outer rings, including islands within a hole. */
export function outlines(map: MapResult, minArea: number, smoothing = 0) {
  const { width: w, height: h, labels } = map,
    stride = w + 1;
  const groups = new Map(
    map.regions
      .filter((r) => r.area >= minArea)
      .map((r) => [r.id, new Set<number>()]),
  );
  if (groups.size > 4096) throw Error('预览超过 4096 个区域，请提高最小面积');
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        id = labels[i],
        e = groups.get(id);
      if (!e) continue;
      const v = y * stride + x;
      if (y === 0 || labels[i - w] !== id) e.add(v * 4);
      if (x === w - 1 || labels[i + 1] !== id) e.add((v + 1) * 4 + 1);
      if (y === h - 1 || labels[i + w] !== id) e.add((v + stride + 1) * 4 + 2);
      if (x === 0 || labels[i - 1] !== id) e.add((v + stride) * 4 + 3);
    }
  return map.regions
    .filter((r) => groups.has(r.id))
    .map((r) => {
      const edges = groups.get(r.id)!,
        paths: string[] = [],
        delta = [1, stride, -1, -stride];
      let nodes = 0,
        holes = 0;
      while (edges.size) {
        const start = edges.values().next().value as number;
        let edge = start,
          area = 0,
          last = -1;
        const pts: number[] = [];
        for (;;) {
          const v = Math.floor(edge / 4),
            dir = edge % 4,
            to = v + delta[dir];
          edges.delete(edge);
          if (dir !== last) {
            pts.push(v);
            last = dir;
          }
          area +=
            (v % stride) * Math.floor(to / stride) -
            (to % stride) * Math.floor(v / stride);
          const next = [1, 0, 3, 2]
            .map((turn) => to * 4 + ((dir + turn) % 4))
            .find((e) => edges.has(e) || e === start);
          if (next === undefined) throw Error('轮廓未闭合');
          if (next === start) break;
          edge = next;
        }
        if (area < 0) holes++;
        nodes += pts.length;
        paths.push(
          pts
            .map(
              (v, i) =>
                (i ? 'L' : 'M') + (v % stride) + ' ' + Math.floor(v / stride),
            )
            .join('') + 'Z',
        );
      }
      const exact = paths.join('');
      const d =
        r.geometry ||
        (smoothing ? encode(smooth(decode(exact), smoothing)) : exact);
      return { ...r, d, holes, nodes };
    });
}
export type Outline = ReturnType<typeof outlines>[number];
