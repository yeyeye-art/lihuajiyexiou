export type XY = [number, number];
export type Knot = { p: XY; controls?: [XY, XY] };
export type Rings = Knot[][];
const pair = (p: XY) => p.map((n) => +n.toFixed(3)).join(' ');
export function encode(rings: Rings) {
  return rings
    .map(
      (r) =>
        r
          .map(({ p, controls }, i) =>
            !i
              ? 'M' + pair(p)
              : controls
                ? 'C' +
                  pair(controls[0]) +
                  ' ' +
                  pair(controls[1]) +
                  ' ' +
                  pair(p)
                : 'L' + pair(p),
          )
          .join('') + 'Z',
    )
    .join('');
}
// Only read the absolute closed paths produced by this tracer.
export function decode(d: string): Rings {
  return d
    .split('Z')
    .filter(Boolean)
    .map((part) =>
      [...part.matchAll(/([MLC])([^MLC]+)/g)].map((m) => {
        const a = m[2].trim().split(/\s+/).map(Number);
        const p: XY = [a[a.length - 2], a[a.length - 1]];
        return m[1] === 'C'
          ? ({
              p,
              controls: [
                [a[0], a[1]],
                [a[2], a[3]],
              ],
            } as Knot)
          : { p };
      }),
    );
}
export function smooth(rings: Rings, amount: number): Rings {
  if (!amount) return rings;
  return rings.map((r) => {
    const result: Knot[] = [];
    for (let i = 0; i < r.length; i++) {
      const p = r[i].p,
        a = r[(i + r.length - 1) % r.length].p,
        b = r[(i + 1) % r.length].p;
      const left = Math.hypot(a[0] - p[0], a[1] - p[1]),
        right = Math.hypot(b[0] - p[0], b[1] - p[1]);
      if (!left || !right || Math.min(left, right) > 2) {
        result.push({ p });
        continue;
      }
      const fraction = Math.min(0.45, amount / 220);
      const toward = (q: XY, len: number): XY => [
        p[0] + ((q[0] - p[0]) * fraction) / len,
        p[1] + ((q[1] - p[1]) * fraction) / len,
      ];
      result.push(
        { p: toward(a, left) },
        { p: toward(b, right), controls: [p, p] },
      );
    }
    return result;
  });
}
// Flatten curves to subpixel precision before testing a manual edit for crossings.
export function flatten(r: Knot[]) {
  const v: XY[] = [];
  const mid = (a: XY, b: XY): XY => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  function curve(a: XY, b: XY, c: XY, d: XY, depth: number) {
    const deviation = Math.max(
      Math.abs(3 * b[0] - 2 * a[0] - d[0]),
      Math.abs(3 * b[1] - 2 * a[1] - d[1]),
      Math.abs(3 * c[0] - 2 * d[0] - a[0]),
      Math.abs(3 * c[1] - 2 * d[1] - a[1]),
    );
    if (deviation < 0.12 || depth === 10) {
      v.push(d);
      return;
    }
    const ab = mid(a, b),
      bc = mid(b, c),
      cd = mid(c, d),
      x = mid(ab, bc),
      y = mid(bc, cd),
      z = mid(x, y);
    curve(a, ab, x, z, depth + 1);
    curve(z, y, cd, d, depth + 1);
  }
  r.forEach(({ p, controls }, i) => {
    if (controls && i) curve(r[i - 1].p, ...controls, p, 0);
    else v.push(p);
  });
  return v;
}
const cross = (a: XY, b: XY, c: XY) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
export function checkGeometry(rings: Rings) {
  if (
    !rings.length ||
    rings.some(
      (r) =>
        r.length < 3 ||
        r.some((k) =>
          [k.p, ...(k.controls || [])].some((p) => !p.every(Number.isFinite)),
        ),
    )
  )
    throw Error('轮廓缺少有效锚点');
  const edges = rings
    .flatMap((ring, r) => {
      const pts = flatten(ring);
      const area = pts.reduce(
        (s, p, i) => s + cross([0, 0], p, pts[(i + 1) % pts.length]),
        0,
      );
      if (Math.abs(area) < 0.01) throw Error('轮廓面积过小');
      return pts
        .map((a, i) => ({
          a,
          b: pts[(i + 1) % pts.length],
          r,
          i,
          n: pts.length,
        }))
        .map((e) => ({
          ...e,
          minX: Math.min(e.a[0], e.b[0]),
          maxX: Math.max(e.a[0], e.b[0]),
          minY: Math.min(e.a[1], e.b[1]),
          maxY: Math.max(e.a[1], e.b[1]),
        }));
    })
    .sort((a, b) => a.minX - b.minX);
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    for (let j = i + 1; j < edges.length && edges[j].minX <= e.maxX; j++) {
      const f = edges[j],
        gap = Math.abs(e.i - f.i);
      if (
        e.maxY < f.minY ||
        f.maxY < e.minY ||
        (e.r === f.r && (gap === 1 || gap === e.n - 1))
      )
        continue;
      if (
        cross(e.a, e.b, f.a) * cross(e.a, e.b, f.b) <= 0 &&
        cross(f.a, f.b, e.a) * cross(f.a, f.b, e.b) <= 0
      )
        throw Error('轮廓相交或接触，请调整锚点');
    }
  }
}
