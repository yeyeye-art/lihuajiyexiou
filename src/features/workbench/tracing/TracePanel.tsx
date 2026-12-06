import { useEffect, useRef, useState } from 'react';
import { maskPixels, type Mark, type MaskSettings } from './mask';
import RegionPanel from './RegionPanel';
import type { DesignObject, Layer } from '../embroidery/types';
import { readMaterial, rasterURL } from '../utils/material';
import { applyPreprocess, DEFAULT_PREPROCESS } from './preprocess';

type Props = {
  initial?: DesignObject;
  width: number;
  height: number;
  onApply: (layers: Layer[]) => void;
  close: () => void;
};
const fields = [
  ['cropX', '裁剪起点 X', 0, 99999],
  ['cropY', '裁剪起点 Y', 0, 99999],
  ['cropW', '裁剪宽（0 为全宽）', 0, 99999],
  ['cropH', '裁剪高（0 为全高）', 0, 99999],
  ['brightness', '亮度', -100, 100],
  ['contrast', '对比度', -100, 100],
  ['saturation', '饱和度', -100, 100],
  ['scale', '工作副本比例', 0.01, 4],
] as const;
export default function TracePanel({ initial, width, height, onApply, close }: Props) {
  const [source, setSource] = useState(initial);
  const [params, setParams] = useState({
    ...DEFAULT_PREPROCESS,
    ...initial?.preprocess,
  });
  const [mask, setMask] = useState<MaskSettings>(
    initial?.mask || { auto: false, tolerance: 30, marks: [] },
  );
  const [mode, setMode] = useState<Mark['kind']>('remove');
  const [error, say] = useState('');
  const [original, setOriginal] = useState<HTMLImageElement>();
  const [output, setOutput] = useState<HTMLCanvasElement>();
  const preview = useRef<HTMLDivElement>(null);
  const stroke = useRef<Mark[]>([]);
  const ai = useRef<Worker | null>(null),
    [aiState, setAiState] = useState('');
  useEffect(() => {
    setAiState('');
    return () => {
      ai.current?.terminate();
      ai.current = null;
    };
  }, [original, params, mask]);
  function subject() {
    if (!original) return;
    if (
      typeof Worker === 'undefined' ||
      typeof OffscreenCanvas === 'undefined' ||
      typeof WebAssembly === 'undefined' ||
      !crypto.subtle
    ) {
      setAiState('本设备无法运行模型，可继续使用本地蒙版');
      return;
    }
    try {
      const c = applyPreprocess(original, params),
        pixels = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      const worker = new Worker(new URL('./subject.worker.ts', import.meta.url), {
        type: 'module',
      });
      ai.current = worker;
      const stop = (message: string) => {
        worker.terminate();
        ai.current = null;
        setAiState(message);
      };
      setAiState('准备下载模型');
      worker.onerror = () => stop('推理失败，可继续使用本地蒙版');
      worker.onmessage = ({ data }) => {
        if (ai.current !== worker) return;
        if (data.status) setAiState(data.status);
        else if (data.bits) {
          stop('');
          setMask((m) => ({
            ...m,
            auto: false,
            marks: m.marks.filter((p) => p.kind === 'erase' || p.kind === 'brush'),
            subject: { bits: data.bits, recipe: JSON.stringify(params) },
          }));
        } else stop(data.error + '，可继续使用本地蒙版');
      };
      const points = mask.marks.filter((p) => p.kind === 'keep' || p.kind === 'remove');
      if (!points.some((p) => p.kind === 'keep')) points.unshift({ kind: 'keep', x: 0.5, y: 0.5 });
      worker.postMessage({ pixels, width: c.width, height: c.height, points }, [pixels.buffer]);
    } catch (err) {
      ai.current?.terminate();
      ai.current = null;
      setAiState((err as Error).message + '，可继续使用本地蒙版');
    }
  }
  function mark(e: React.PointerEvent<HTMLDivElement>): Mark {
    const b = output!.getBoundingClientRect();
    const unit = (n: number) => Math.max(0, Math.min(1, n));
    return {
      x: unit((e.clientX - b.left) / b.width),
      y: unit((e.clientY - b.top) / b.height),
      kind: mode,
    };
  }
  const generation = useRef(0);
  const ref = source?.sourceImage || source?.reference;
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );
  useEffect(() => {
    let active = true;
    setOriginal(undefined);
    setOutput(undefined);
    if (ref && rasterURL(ref.src)) {
      const img = new Image();
      img.src = ref.src;
      img
        .decode()
        .then(() => {
          if (active) setOriginal(img);
        })
        .catch(() => {
          if (active) say('图片解码失败');
        });
    }
    return () => {
      active = false;
    };
  }, [ref]);
  useEffect(() => {
    setOutput(undefined);
    preview.current?.replaceChildren();
    if (!original) return;
    try {
      const c = applyPreprocess(original, params);
      const subject = mask.subject?.recipe === JSON.stringify(params) ? mask.subject : undefined;
      if (subject || mask.auto || mask.marks.length) {
        const ctx = c.getContext('2d')!,
          im = ctx.getImageData(0, 0, c.width, c.height);
        maskPixels(im.data, c.width, c.height, { ...mask, subject });
        ctx.putImageData(im, 0, 0);
      }
      preview.current?.replaceChildren(c);
      setOutput(c);
      say('');
    } catch (e) {
      say((e as Error).message);
    }
  }, [original, params, mask]);
  async function upload(file: File) {
    const token = ++generation.current;
    try {
      const layer = await readMaterial(file);
      if (token !== generation.current) return;
      if (!layer.objects[0].reference) {
        onApply([layer]);
        return;
      }
      setMask({ auto: false, tolerance: 30, marks: [] });
      setParams({ ...DEFAULT_PREPROCESS });
      setSource(layer.objects[0]);
      say('');
    } catch (e) {
      if (token === generation.current) say((e as Error).message);
    }
  }
  function layer(name: string, objects: DesignObject[], visible = true): Layer {
    return {
      id: crypto.randomUUID(),
      name,
      objects,
      visible,
      locked: false,
      opacity: 1,
      order: 0,
      createdAt: Date.now(),
    };
  }
  function raster() {
    if (!source || !ref || !output) throw Error('请先载入图片');
    const fit = Math.min(1, width / output.width, height / output.height);
    return {
      ...source,
      transform: { ...source.transform, scaleX: fit, scaleY: fit },
      id: crypto.randomUUID(),
      sourceImage: ref,
      mask,
      preprocess: { ...params },
      reference: {
        src: output.toDataURL(),
        width: output.width,
        height: output.height,
      },
    };
  }
  return (
    <section className="lh-trace">
      <h3>智能描摹</h3>
      <button onClick={close}>返回编辑</button>
      <label>
        打开描摹素材
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp,.svg"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void upload(f);
          }}
        />
      </label>
      <p role="status">{error}</p>
      <div className="lh-trace-preview">
        <figure>
          <figcaption>原图</figcaption>
          {original && <img src={original.src} alt="原图预览" />}
        </figure>
        <figure>
          <figcaption>处理结果</figcaption>
          <div
            ref={preview}
            onPointerDown={(e) => {
              if (e.target !== output || !output) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              stroke.current = [mark(e)];
            }}
            style={{ touchAction: 'none' }}
            onPointerMove={(e) => {
              if (!stroke.current.length || !output || !['brush', 'erase'].includes(mode)) return;
              const a = stroke.current[stroke.current.length - 1],
                b = mark(e);
              const steps = Math.min(
                1024,
                Math.ceil(
                  Math.hypot((a.x - b.x) * output.width, (a.y - b.y) * output.height) /
                    Math.max(1, Math.min(output.width, output.height) * 0.015),
                ),
              );
              for (let i = 1; i <= steps; i++)
                stroke.current.push({
                  ...b,
                  x: a.x + ((b.x - a.x) * i) / steps,
                  y: a.y + ((b.y - a.y) * i) / steps,
                });
            }}
            onPointerCancel={() => {
              stroke.current = [];
            }}
            onPointerUp={() => {
              const added = stroke.current;
              stroke.current = [];
              if (added.length) setMask((m) => ({ ...m, marks: [...m.marks, ...added] }));
            }}
          />
        </figure>
      </div>
      {original && (
        <>
          <fieldset>
            <legend>预处理</legend>
            {fields.map(([k, l, min, max]) => (
              <label key={k}>
                {l}
                <input
                  type="number"
                  min={min}
                  max={max}
                  step={k === 'scale' ? 0.01 : 1}
                  value={params[k]}
                  onChange={(e) =>
                    setParams({
                      ...params,
                      [k]: Math.max(min, Math.min(max, Number(e.target.value))),
                    })
                  }
                />
              </label>
            ))}
            <label>
              旋转
              <select
                value={params.rotation}
                onChange={(e) => setParams({ ...params, rotation: Number(e.target.value) })}
              >
                {[0, 90, 180, 270].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            {(
              [
                ['flipH', '水平镜像'],
                ['flipV', '垂直镜像'],
                ['denoise', '边缘降噪'],
              ] as const
            ).map(([k, l]) => (
              <label key={k}>
                <input
                  type="checkbox"
                  checked={params[k]}
                  onChange={(e) => setParams({ ...params, [k]: e.target.checked })}
                />
                {l}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>本地背景与蒙版</legend>
            <button disabled={!output || !!ai.current} onClick={subject}>
              AI 提取主体（首次约 25 MB）
            </button>
            {ai.current && (
              <button
                onClick={() => {
                  ai.current?.terminate();
                  ai.current = null;
                  setAiState('已取消');
                }}
              >
                取消 AI 处理
              </button>
            )}
            {mask.subject?.recipe === JSON.stringify(params) && (
              <button onClick={() => setMask({ ...mask, subject: undefined })}>移除 AI 蒙版</button>
            )}
            <span role="status">{aiState}</span>
            <label>
              <input
                type="checkbox"
                checked={mask.auto}
                onChange={(e) => setMask({ ...mask, auto: e.target.checked })}
              />
              去除相连的边缘底色
            </label>
            <label>
              边缘容差
              <input
                type="range"
                min="0"
                max="120"
                value={mask.tolerance}
                onChange={(e) => setMask({ ...mask, tolerance: +e.target.value })}
              />
            </label>
            <label>
              点击处理图
              <select value={mode} onChange={(e) => setMode(e.target.value as Mark['kind'])}>
                <option value="remove">标记背景</option>
                <option value="keep">保护前景色</option>
                <option value="erase">擦除局部</option>
                <option value="brush">恢复局部</option>
              </select>
            </label>
            <button
              disabled={!mask.marks.length}
              onClick={() => setMask({ ...mask, marks: mask.marks.slice(0, -1) })}
            >
              撤销标记
            </button>
            <button
              disabled={!output}
              onClick={() => {
                output?.toBlob((blob) => {
                  if (!blob) return;
                  const a = document.createElement('a');
                  a.href = URL.createObjectURL(blob);
                  a.download = '处理结果.png';
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
                });
              }}
            >
              下载透明 PNG
            </button>
          </fieldset>
          <button
            disabled={!output}
            onClick={() => onApply([layer(source!.name + ' · 处理副本', [raster()])])}
          >
            保存处理副本到工程
          </button>
          {output && (
            <RegionPanel
              canvas={output}
              apply={(regions) => {
                const image = raster(),
                  sourceLayer = layer(source!.name + ' · 描摹原图', [image], false);
                const objects = regions.map((r) => ({
                  id: crypto.randomUUID(),
                  name: '区域 ' + r.id,
                  type: 'path' as const,
                  pathData: r.d,
                  fillColor: r.color,
                  strokeColor: 'none',
                  strokeWidth: 0,
                  transform: { ...image.transform },
                  stitch: { ...image.stitch },
                  trace: {
                    sourceId: image.id,
                    regionId: r.id,
                    area: r.area,
                    holes: r.holes,
                    neighbors: r.neighbors,
                    opacity: r.opacity,
                  },
                }));
                onApply([sourceLayer, layer(source!.name + ' · 矢量分区', objects)]);
              }}
            />
          )}
        </>
      )}
    </section>
  );
}
