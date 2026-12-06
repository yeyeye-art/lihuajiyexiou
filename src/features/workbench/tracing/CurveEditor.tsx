import { useState } from 'react';
import { decode, encode, type XY } from './curves';

export default function CurveEditor({
  path,
  color,
  width,
  height,
  commit,
}: {
  path: string;
  color: string;
  width: number;
  height: number;
  commit: (d: string) => void;
}) {
  const [rings, setRings] = useState(() => decode(path));
  const [ring, pickRing] = useState(0),
    [index, pick] = useState(0);
  const [drag, setDrag] = useState<'anchor' | 0 | 1>();
  const knots = rings[ring],
    knot = knots[index];
  function move(p: XY, which: 'anchor' | 0 | 1) {
    setRings(
      rings.map((r, i) =>
        i !== ring
          ? r
          : r.map((k, j) => {
              if (j !== index) return k;
              if (which === 'anchor') return { ...k, p };
              const controls: [XY, XY] = [...k.controls!];
              controls[which] = p;
              return { ...k, controls };
            }),
      ),
    );
  }
  const radius = Math.max(width, height) / 100;
  const d = encode(rings);
  return (
    <fieldset>
      <legend>编辑轮廓</legend>
      <label>
        轮廓环
        <select
          value={ring}
          onChange={(e) => {
            pickRing(+e.target.value);
            pick(0);
          }}
        >
          {rings.map((_, i) => (
            <option key={i} value={i}>
              {i + 1}
            </option>
          ))}
        </select>
      </label>
      <label>
        锚点序号
        <input
          type="number"
          min="1"
          max={knots.length}
          value={index + 1}
          onChange={(e) =>
            pick(
              Math.max(
                0,
                Math.min(knots.length - 1, Math.round(+e.target.value) - 1),
              ),
            )
          }
        />
      </label>
      <svg
        aria-label="锚点与控制柄"
        viewBox={'0 0 ' + width + ' ' + height}
        style={{ width: '100%', height: 260, touchAction: 'none' }}
        onPointerDown={(e) => {
          const target = (e.target as Element).getAttribute('data-handle');
          if (target === null) {
            const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(
              e.currentTarget.getScreenCTM()!.inverse(),
            );
            let best = Infinity;
            rings.forEach((r, i) =>
              r.forEach(({ p }, j) => {
                const dist = Math.hypot(p[0] - pt.x, p[1] - pt.y);
                if (dist < best) {
                  best = dist;
                  pickRing(i);
                  pick(j);
                }
              }),
            );
            return;
          }
          setDrag(target === 'anchor' ? 'anchor' : target === '0' ? 0 : 1);
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (drag === undefined) return;
          const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(
            e.currentTarget.getScreenCTM()!.inverse(),
          );
          move(
            [
              Math.min(width, Math.max(0, pt.x)),
              Math.min(height, Math.max(0, pt.y)),
            ],
            drag,
          );
        }}
        onPointerUp={() => setDrag(undefined)}
        onPointerCancel={() => setDrag(undefined)}
      >
        <path d={d} fill={color} stroke="#594737" strokeWidth={radius / 5} />
        {knot.controls?.map((p, i) => (
          <g key={i}>
            <line
              x1={p[0]}
              y1={p[1]}
              x2={knot.p[0]}
              y2={knot.p[1]}
              stroke="#714889"
              strokeWidth={radius / 4}
            />
            <circle
              data-handle={i}
              cx={p[0]}
              cy={p[1]}
              r={radius}
              fill="#714889"
            />
          </g>
        ))}
        <circle
          data-handle="anchor"
          cx={knot.p[0]}
          cy={knot.p[1]}
          r={radius * 0.8}
          fill="#b34429"
        />
      </svg>
      {!knot.controls && index > 0 && (
        <button
          onClick={() => {
            const a = knots[index - 1].p,
              b = knot.p;
            const at = (t: number): XY => [
              a[0] + (b[0] - a[0]) * t,
              a[1] + (b[1] - a[1]) * t,
            ];
            setRings(
              rings.map((r, i) =>
                i !== ring
                  ? r
                  : r.map((k, j) =>
                      j === index
                        ? { ...k, controls: [at(1 / 3), at(2 / 3)] }
                        : k,
                    ),
              ),
            );
          }}
        >
          将此线段转为贝塞尔曲线
        </button>
      )}
      <button disabled={d === path} onClick={() => commit(d)}>
        应用轮廓修改
      </button>
    </fieldset>
  );
}
