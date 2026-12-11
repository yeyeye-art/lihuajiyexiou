import {useProjectStore} from '../store/projectStore'
import { useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import type { DesignObject, EmbroideryProject, Layer, Point } from './embroidery/types';
import { readMaterial, rasterURL } from './utils/material';
import TracePanel from './tracing/TracePanel';
import './editor.css';

type Props = {
  project: EmbroideryProject;
  change: (p: EmbroideryProject) => void;
  startTrace?: boolean;
  onTraceChange?: (open: boolean) => void;
};
type Gesture = { start: Point; ids: string[]; pan: boolean; dx: number; dy: number };
const uid = () => crypto.randomUUID();

export default function Editor({ project, change, startTrace = false, onTraceChange }: Props) {
  const [localTrace, setLocalTrace] = useState(startTrace);
  const tracing = onTraceChange ? startTrace : localTrace;
  const setTracing = onTraceChange ?? setLocalTrace;
  const [active, setActive] = useState(project.layers[0]?.id || '');
  const selected=useProjectStore(s=>s.selectedObjectIds); const select=useProjectStore(s=>s.selectObjects);
  const [view, setView] = useState({ x: 0, y: 0, zoom: 1 });
  const [pan, setPan] = useState(false);
  const [message, say] = useState('');
  const [multi, setMulti] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<Gesture | null>(null);
  const [preview, setPreview] = useState<Point>({ x: 0, y: 0 });
  const latest = useRef(project);
  latest.current = project;
  const layers = project.layers;
  const current = layers.find((l) => l.id === active);
  const editable = layers
    .filter((l) => l.visible && !l.locked)
    .flatMap((l) => l.objects)
    .filter((o) => selected.includes(o.id));
  const ids = editable.map((o) => o.id);
  function commit(next: Layer[]) {
    change({ ...project, layers: next.map((l, i) => ({ ...l, order: i })), updatedAt: Date.now() });
  }
  function layerPatch(patch: Partial<Layer>) {
    commit(layers.map((l) => (l.id === active ? { ...l, ...patch } : l)));
  }
  function edit(targets: string[], fn: (o: DesignObject) => DesignObject) {
    commit(
      layers.map((l) =>
        !l.visible || l.locked
          ? l
          : { ...l, objects: l.objects.map((o) => (targets.includes(o.id) ? fn(o) : o)) },
      ),
    );
  }
  function choose(id: string, toggle: boolean) {
    const next = toggle
      ? selected.includes(id)
        ? selected.filter((x) => x !== id)
        : [...selected, id]
      : [id];
    select(next);
    return next;
  }
  function moveLayer(step: number) {
    const i = layers.findIndex((l) => l.id === active),
      j = i + step;
    if (i < 0 || j < 0 || j >= layers.length) return;
    const next = layers.slice();
    [next[i], next[j]] = [next[j], next[i]];
    commit(next);
  }
  function addLayer(copy: boolean) {
    const l: Layer =
      copy && current
        ? {
            ...current,
            id: uid(),
            name: current.name + ' 副本',
            objects: current.objects.map((o) => ({ ...o, id: uid() })),
          }
        : {
            id: uid(),
            name: '新图层',
            visible: true,
            locked: false,
            opacity: 1,
            objects: [],
            createdAt: Date.now(),
            order: layers.length,
          };
    commit([...layers, l]);
    setActive(l.id);
    select([]);
  }
  function point(e: PointerEvent<SVGSVGElement>) {
    const matrix = e.currentTarget.getScreenCTM()!;
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
  }
  function down(e: PointerEvent<SVGSVGElement>) {
    if (e.button !== 0) return;
    const group = (e.target as Element).closest('[data-object]');
    let targets: string[] = [];
    if (!pan && group) {
      const id = group.getAttribute('data-object')!;
      setActive(group.getAttribute('data-layer')!);
      targets =
        multi || e.shiftKey ? choose(id, true) : selected.includes(id) ? ids : choose(id, false);
    } else if (!pan) {
      select([]);
      return;
    }
    drag.current = { start: point(e), ids: targets, pan, dx: 0, dy: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    const g = drag.current;
    if (!g) return;
    const p = point(e);
    g.dx = p.x - g.start.x;
    g.dy = p.y - g.start.y;
    setPreview({ x: g.dx, y: g.dy });
  }
  function end(e: PointerEvent<SVGSVGElement>) {
    const g = drag.current;
    if (!g) return;
    const p = point(e),
      dx = p.x - g.start.x,
      dy = p.y - g.start.y;
    drag.current = null;
    setPreview({ x: 0, y: 0 });
    if (g.pan) setView({ ...view, x: view.x - dx, y: view.y - dy });
    else if ((dx || dy) && g.ids.length)
      edit(g.ids, (o) => ({
        ...o,
        transform: { ...o.transform, x: o.transform.x + dx, y: o.transform.y + dy },
      }));
  }
  const { canvasWidth: w, canvasHeight: h } = project.settings;
  async function importFile(file: File) {
    const owner = project.id;
    try {
      const l = await readMaterial(file);
      const p = latest.current;
      if (p.id !== owner) return;
      if (l.objects[0].reference) {
        const r = l.objects[0].reference,
          scale = Math.min(1, w / r.width, h / r.height);
        l.objects[0].transform.scaleX = scale;
        l.objects[0].transform.scaleY = scale;
      }
      change({
        ...p,
        layers: [...p.layers, { ...l, order: p.layers.length }],
        updatedAt: Date.now(),
      });
      setActive(l.id);
      select([]);
      say('已导入 ' + l.name);
    } catch (e) {
      say((e as Error).message);
    }
  }
  const g = drag.current;
  return tracing ? (
    <TracePanel
      width={w}
      height={h}
      initial={current?.objects.find((o) => o.reference)}
      close={() => setTracing(false)}
      onApply={(added) => {
        commit([...layers, ...added]);
        setActive(added[added.length - 1].id);
        select([]);
        setTracing(false);
      }}
    />
  ) : (
    <div className="lh-editor">
      <aside>
        <h3>图层</h3>
        <button onClick={() => setTracing(true)}>智能描摹</button>
        <button onClick={() => addLayer(false)}>新增图层</button>
        {layers.map((l) => (
          <button
            key={l.id}
            className="lh-layer"
            aria-pressed={l.id === active}
            onClick={() => {
              setActive(l.id);
              select([]);
            }}
          >
            {l.name} · {l.objects.length}
            {l.locked ? ' 🔒' : ''}
          </button>
        ))}
        {current && (
          <>
            <label>
              图层名称
              <input
                disabled={current.locked}
                value={current.name}
                onChange={(e) => layerPatch({ name: e.target.value })}
              />
            </label>
            <label>
              图层透明度
              <input
                type="range"
                min="0"
                max="1"
                step=".05"
                value={current.opacity}
                disabled={current.locked}
                onChange={(e) => layerPatch({ opacity: Number(e.target.value) })}
              />
            </label>
            <button onClick={() => layerPatch({ visible: !current.visible })}>
              {current.visible ? '隐藏' : '显示'}图层
            </button>
            <button onClick={() => layerPatch({ locked: !current.locked })}>
              {current.locked ? '解锁' : '锁定'}图层
            </button>
            <button onClick={() => addLayer(true)}>复制图层</button>
            <button
              disabled={current.locked}
              onClick={() => {
                commit(layers.filter((l) => l !== current));
                setActive('');
                select([]);
              }}
            >
              删除图层
            </button>
            <button
              disabled={current.locked || current === layers[layers.length - 1]}
              onClick={() => moveLayer(1)}
            >
              上移
            </button>
            <button
              disabled={current.locked || current === layers[0]}
              onClick={() => moveLayer(-1)}
            >
              下移
            </button>
          </>
        )}
        <label>
          导入素材
          <input
            type="file"
            accept=".svg,image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void importFile(f);
            }}
          />
        </label>
        <p role="status">{message}</p>
      </aside>
      <section>
        <div className="lh-tools">
          <button aria-pressed={multi} onClick={() => setMulti(!multi)}>
            多选
          </button>
          <button aria-pressed={pan} onClick={() => setPan(!pan)}>
            平移
          </button>
          <button onClick={() => setView({ ...view, zoom: Math.min(8, view.zoom * 1.25) })}>
            放大
          </button>
          <button onClick={() => setView({ ...view, zoom: Math.max(0.25, view.zoom / 1.25) })}>
            缩小
          </button>
          <button onClick={() => setView({ x: 0, y: 0, zoom: 1 })}>适合画布</button>
        </div>
        <svg
          ref={svg}
          className="lh-board"
          aria-label="绣稿画布"
          viewBox={[view.x, view.y, w / view.zoom, h / view.zoom].join(' ')}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={() => {
            drag.current = null;
            setPreview({ x: 0, y: 0 });
          }}
        >
          <g transform={g?.pan ? 'translate(' + preview.x + ' ' + preview.y + ')' : undefined}>
            <rect width={w} height={h} fill={project.fabric.color} />
            {layers
              .filter((l) => l.visible)
              .map((l) => (
                <g key={l.id} opacity={l.opacity} pointerEvents={l.locked ? 'none' : undefined}>
                  {l.objects.map((o) => {
                    const t = o.transform,
                      moving = g?.ids.includes(o.id);
                    const pivot = o.pivot || o.points?.[0] || { x: 0, y: 0 };
                    const transform =
                      'translate(' +
                      (t.x + (moving ? preview.x : 0)) +
                      ' ' +
                      (t.y + (moving ? preview.y : 0)) +
                      ') translate(' +
                      pivot.x +
                      ' ' +
                      pivot.y +
                      ') rotate(' +
                      t.rotation +
                      ') scale(' +
                      t.scaleX +
                      ' ' +
                      t.scaleY +
                      ') translate(' +
                      -pivot.x +
                      ' ' +
                      -pivot.y +
                      ')';
                    return (
                      <g
                        key={o.id}
                        data-object={o.id}
                        data-layer={l.id}
                        transform={transform}
                        className={ids.includes(o.id) ? 'lh-selected' : ''}
                      >
                        {o.type === 'image' && o.reference && rasterURL(o.reference.src) ? (
                          <image
                            href={o.reference.src}
                            width={o.reference.width}
                            height={o.reference.height}
                          />
                        ) : (
                          <path
                            d={
                              o.pathData ||
                              o.points?.map((p, i) => (i ? 'L' : 'M') + p.x + ' ' + p.y).join(' ') +
                                (o.closed ? 'Z' : '')
                            }
                            fill={o.fillColor}
                            fillOpacity={o.trace?.opacity}
                            stroke={o.strokeColor}
                            strokeWidth={o.strokeWidth}
                          />
                        )}
                      </g>
                    );
                  })}
                </g>
              ))}
          </g>
        </svg>
      </section>
      <aside>
        <h3>对象属性</h3>
        <p>已选 {ids.length} 个对象</p>
        {current?.objects.map((o) => (
          <button
            key={o.id}
            disabled={current.locked || !current.visible}
            aria-pressed={ids.includes(o.id)}
            onClick={() => choose(o.id, multi)}
          >
            {o.name}
          </button>
        ))}
        {editable.length > 0 && (
          <>
            <label>
              对象名称
              <input
                value={editable[0].name}
                disabled={editable.length !== 1}
                onChange={(e) => edit(ids, (o) => ({ ...o, name: e.target.value }))}
              />
            </label>
            <label>
              针迹类型
              <select
                value={editable[0].stitch.type}
                onChange={(e) =>
                  edit(ids, (o) => ({
                    ...o,
                    stitch: { ...o.stitch, type: e.target.value as DesignObject['stitch']['type'] },
                  }))
                }
              >
                {Object.entries({
                  satin: '平针绣',
                  outline: '包边绣',
                  fill: '填充绣',
                  running: '长短针',
                  seed: '打籽绣',
                  unknown: '未指定',
                }).map(([v, n]) => (
                  <option key={v} value={v}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label>
              针距 (mm)
              <input
                type="number"
                min=".01"
                step=".1"
                value={editable[0].stitch.density}
                onChange={(e) => {
                  const density = Number(e.target.value);
                  if (density > 0) edit(ids, (o) => ({ ...o, stitch: { ...o.stitch, density } }));
                }}
              />
            </label>
            <label>
              填充色
              <input
                type="color"
                value={
                  /^#[\da-f]{6}$/i.test(editable[0].fillColor) ? editable[0].fillColor : '#000000'
                }
                onChange={(e) => edit(ids, (o) => ({ ...o, fillColor: e.target.value }))}
              />
            </label>
            <label>
              旋转角度
              <input
                type="number"
                value={editable[0].transform.rotation}
                onChange={(e) =>
                  edit(ids, (o) => ({
                    ...o,
                    transform: { ...o.transform, rotation: Number(e.target.value) },
                  }))
                }
              />
            </label>
            <label>
              缩放比例
              <input
                type="number"
                min=".01"
                step=".1"
                value={editable[0].transform.scaleX}
                onChange={(e) => {
                  const s = Number(e.target.value);
                  if (s > 0)
                    edit(ids, (o) => ({
                      ...o,
                      transform: { ...o.transform, scaleX: s, scaleY: s },
                    }));
                }}
              />
            </label>
          </>
        )}
        {(['canvasWidth', 'canvasHeight'] as const).map((key, i) => (
          <label key={key}>
            {i ? '画布高 (px)' : '画布宽 (px)'}
            <input
              type="number"
              min="1"
              value={project.settings[key]}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (v > 0) change({ ...project, settings: { ...project.settings, [key]: v } });
              }}
            />
          </label>
        ))}
      </aside>
    </div>
  );
}

