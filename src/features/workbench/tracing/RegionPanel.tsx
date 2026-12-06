import { useEffect, useState, useRef } from 'react';
import type { Outline } from './outline';
import type { Edit } from './correct';
import CurveEditor from './CurveEditor';

type Props = { canvas: HTMLCanvasElement; apply: (regions: Outline[]) => void };
export default function RegionPanel({ canvas, apply }: Props) {
  const [colors, setColors] = useState(8),
    [area, setArea] = useState(4),
    [locked, setLocked] = useState('');
  const [preset, setPreset] = useState('传统纹样'),
    [message, say] = useState(''),
    [busy, setBusy] = useState(false);
  const [regions, setRegions] = useState<Outline[]>([]),
    [id, select] = useState(0),
    [tool, setTool] = useState('选择');
  const [history, setHistory] = useState([0, 0]);
  const [smoothing, setSmoothing] = useState(0);
  const [batchColor, setBatchColor] = useState('#c95a4a');
  const [stroke, draw] = useState<[number, number][]>([]);
  const points = useRef<[number, number][]>([]),
    thread = useRef<Worker | null>(null);
  const current = regions.find((r) => r.id === id);
  const candidates = regions.filter((r) => current?.neighbors.includes(r.id));
  function difference(hex: string) {
    return [1, 3, 5].reduce(
      (s, i) =>
        s + (parseInt(hex.slice(i, i + 2), 16) - parseInt(current!.color.slice(i, i + 2), 16)) ** 2,
      0,
    );
  }
  const suggested = candidates
    .filter((r) => difference(r.color) < 50 ** 2)
    .sort((a, b) => difference(a.color) - difference(b.color))[0];
  function cancel() {
    thread.current?.terminate();
    thread.current = null;
    setBusy(false);
    setRegions([]);
    setHistory([0, 0]);
    say('');
  }
  useEffect(() => {
    cancel();
    return () => {
      thread.current?.terminate();
      thread.current = null;
    };
  }, [canvas, colors, area, locked, preset]);
  function run() {
    cancel();
    const palette = locked.trim() ? locked.trim().split(/[\s,，]+/) : [];
    if (palette.some((c) => !/^#[a-f\d]{6}$/i.test(c)) || palette.length > colors) {
      say('请填写不超过色数的 #RRGGBB 色值');
      return;
    }
    const worker = new Worker(new URL('./trace.worker.ts', import.meta.url), {
      type: 'module',
    });
    thread.current = worker;
    setBusy(true);
    worker.onmessage = ({ data: m }) => {
      if (thread.current !== worker) return;
      if (m.status) {
        say(m.status);
        return;
      }
      setBusy(false);
      if (m.error) {
        say(m.error);
        return;
      }
      setRegions(m.regions);
      select((prev) =>
        m.regions.some((r: Outline) => r.id === prev) ? prev : m.regions[0]?.id || 0,
      );
      setHistory([m.undo, m.redo]);
      say(
        m.regions.length +
          ' 个独立区域 · 分区 ' +
          Math.round(m.times[0]) +
          ' ms · 轮廓 ' +
          Math.round(m.times[1]) +
          ' ms',
      );
    };
    worker.onerror = () => {
      cancel();
      say('处理失败，可缩小工作图后重试');
    };
    const { width, height } = canvas,
      data = canvas.getContext('2d')!.getImageData(0, 0, width, height).data;
    worker.postMessage(
      {
        width,
        height,
        data,
        colors,
        area,
        smoothing,
        locked: palette,
        mono: preset === '黑白线稿',
      },
      [data.buffer],
    );
  }
  function send(msg: object) {
    if (!thread.current || busy) return;
    setBusy(true);
    thread.current.postMessage({ ...msg, area, smoothing });
  }
  function edit(op: Edit) {
    send({ edit: op });
  }
  function point(e: React.PointerEvent<SVGSVGElement>): [number, number] {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      e.currentTarget.getScreenCTM()!.inverse(),
    );
    return [p.x, p.y];
  }
  return (
    <section>
      <h4>分色与区域</h4>
      <fieldset>
        <label>
          处理预设
          <select
            value={preset}
            onChange={(e) => {
              const v = e.target.value;
              setPreset(v);
              setColors(v === '自然照片' ? 16 : v === '传统纹样' ? 8 : 4);
              setArea(v === '自然照片' ? 24 : v === '传统纹样' ? 4 : 1);
            }}
          >
            {['传统纹样', '自然照片', '黑白线稿'].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          目标色数
          <input
            type="number"
            min="4"
            max="64"
            value={colors}
            onChange={(e) => setColors(Math.min(64, Math.max(4, Math.round(+e.target.value))))}
          />
        </label>
        <label>
          最小面积（像素）
          <input
            type="number"
            min="1"
            value={area}
            onChange={(e) => setArea(Math.max(1, +e.target.value))}
          />
        </label>
        <label>
          锁定色（空格分隔）
          <input value={locked} placeholder="#f4ede1" onChange={(e) => setLocked(e.target.value)} />
        </label>
      </fieldset>
      <button disabled={busy} onClick={run}>
        生成独立区域
      </button>
      {busy && (
        <button
          onClick={() => {
            cancel();
            say('已取消');
          }}
        >
          取消处理
        </button>
      )}
      <p role="status">{message}</p>
      {!!regions.length && (
        <>
          <label>
            当前区域
            <select value={id} onChange={(e) => select(+e.target.value)}>
              {regions.map((r) => (
                <option key={r.id} value={r.id}>
                  区域 {r.id} · {r.area} px · {r.holes} 个孔洞
                </option>
              ))}
            </select>
          </label>
          <label>
            修正工具
            <select value={tool} onChange={(e) => setTool(e.target.value)}>
              {['选择', '直线分割', '手绘分割', '补画', '擦除', '新增', '轮廓锚点'].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <svg
            viewBox={'0 0 ' + canvas.width + ' ' + canvas.height}
            style={{
              display: 'block',
              width: '100%',
              height: 340,
              touchAction: 'none',
            }}
            aria-label="矢量分区"
            onPointerDown={(e) => {
              if (busy) return;
              if (tool === '选择' || tool === '轮廓锚点') {
                const n = Number((e.target as Element).getAttribute('data-region'));
                if (n) select(n);
                return;
              }
              e.currentTarget.setPointerCapture(e.pointerId);
              points.current = [point(e)];
              draw(points.current);
            }}
            onPointerMove={(e) => {
              if (points.current.length) {
                points.current.push(point(e));
                draw(points.current.slice());
              }
            }}
            onPointerCancel={() => {
              points.current = [];
              draw([]);
            }}
            onPointerUp={(e) => {
              if (!points.current.length) return;
              const line = [...points.current, point(e)];
              points.current = [];
              draw([]);
              const kind =
                tool === '直线分割' || tool === '手绘分割'
                  ? 'split'
                  : tool === '补画'
                    ? 'paint'
                    : tool === '擦除'
                      ? 'erase'
                      : 'new';
              edit({
                kind,
                id,
                line: tool === '直线分割' ? [line[0], line[line.length - 1]] : line,
              });
            }}
          >
            {regions.map((r) => (
              <path
                key={r.id}
                data-region={r.id}
                d={r.d}
                fill={r.color}
                opacity={r.opacity}
                stroke={id === r.id ? '#a05436' : 'none'}
                strokeWidth=".5"
              />
            ))}
            {stroke.length > 0 && (
              <polyline
                points={stroke.map((p) => p.join(',')).join(' ')}
                fill="none"
                stroke="red"
                pointerEvents="none"
              />
            )}
          </svg>
          <fieldset disabled={busy}>
            <label>
              阶梯边缘圆滑度
              <input
                type="range"
                min="0"
                max="100"
                value={smoothing}
                onChange={(e) => {
                  const value = +e.target.value;
                  setSmoothing(value);
                  if (thread.current) {
                    setBusy(true);
                    thread.current.postMessage({
                      preview: true,
                      smoothing: value,
                      area,
                    });
                  }
                }}
              />
            </label>
            <label>
              整组替换色
              <input
                type="color"
                value={batchColor}
                onChange={(e) => setBatchColor(e.target.value)}
              />
            </label>
            <button onClick={() => edit({ kind: 'replace', id, color: batchColor })}>
              替换所有同色区域
            </button>
            <button onClick={() => edit({ kind: 'palette', id })}>匹配梨花季六色谱</button>
            <button onClick={() => edit({ kind: 'local', id, colors: 4 })}>
              仅对此区域重新分四色
            </button>
            <label>
              区域色
              <input
                type="color"
                value={current?.color || '#000000'}
                onChange={(e) => edit({ kind: 'color', id, color: e.target.value })}
              />
            </label>
            <label>
              合并相邻区域
              <select
                value=""
                onChange={(e) => edit({ kind: 'merge', id, other: +e.target.value })}
              >
                <option value="">请选择</option>
                {candidates
                  .map((r) => r.id)
                  .map((n) => (
                    <option key={n} value={n}>
                      区域 {n}
                    </option>
                  ))}
              </select>
            </label>
            {suggested && (
              <button onClick={() => edit({ kind: 'merge', id, other: suggested.id })}>
                合并建议 · 相邻近色区域 {suggested.id}
              </button>
            )}
            <button onClick={() => edit({ kind: 'delete', id })}>删除区域</button>
          </fieldset>
          {tool === '轮廓锚点' && current && (
            <CurveEditor
              key={id + current.d}
              path={current.d}
              color={current.color}
              width={canvas.width}
              height={canvas.height}
              commit={(geometry) => edit({ kind: 'geometry', id, geometry })}
            />
          )}
        </>
      )}
      {(history[0] > 0 || history[1] > 0) && (
        <>
          <button disabled={busy || !history[0]} onClick={() => send({ undo: true })}>
            撤销修正
          </button>
          <button disabled={busy || !history[1]} onClick={() => send({ redo: true })}>
            重做修正
          </button>
        </>
      )}
      <button disabled={busy || !regions.length} onClick={() => apply(regions)}>
        将独立对象加入工程
      </button>
    </section>
  );
}
