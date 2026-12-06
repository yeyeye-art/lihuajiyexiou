import { segment, type MapResult } from './segment';
import { correct } from './correct';
import { outlines } from './outline';
import { checkGeometry, decode } from './curves';
let original: Uint8ClampedArray;
let map: MapResult,
  history: MapResult[] = [],
  redo: MapResult[] = [];
self.onmessage = (e) => {
  try {
    const t = performance.now(),
      { data, width, height, colors, locked, mono, area } = e.data;
    let next: MapResult;
    if (data) {
      original = data;
      self.postMessage({ status: '正在分色并识别连通区域' });
      next = segment(data, width, height, colors, locked, mono);
    } else if (e.data.preview) next = map;
    else if (e.data.undo) next = history[history.length - 1];
    else if (e.data.redo) next = redo[redo.length - 1];
    else {
      const op = e.data.edit;
      let coverage: Uint8ClampedArray | undefined;
      if (op.kind === 'geometry') {
        const rings = decode(op.geometry);
        checkGeometry(rings);
        if (
          rings.some((r) =>
            r.some((k) =>
              [k.p, ...(k.controls || [])].some(
                ([x, y]) => x < 0 || y < 0 || x > map.width || y > map.height,
              ),
            ),
          )
        )
          throw Error('轮廓超出工作图');
        const ctx = new OffscreenCanvas(map.width, map.height).getContext(
          '2d',
        )!;
        ctx.fill(new Path2D(op.geometry));
        coverage = ctx.getImageData(0, 0, map.width, map.height).data;
      }
      next = correct(map, op, original, coverage);
    }
    const t2 = performance.now();
    self.postMessage({ status: '正在追踪外边界与孔洞' });
    const regions = outlines(next, area, e.data.smoothing);
    if (data) {
      history = [];
      redo = [];
    } else if (e.data.undo) {
      history.pop();
      redo.push(map);
    } else if (e.data.redo) {
      redo.pop();
      history.push(map);
    } else if (!e.data.preview) {
      history = [...history, map].slice(-8);
      redo = [];
    }
    map = next;
    self.postMessage({
      regions,
      times: [t2 - t, performance.now() - t2],
      undo: history.length,
      redo: redo.length,
    });
  } catch (e) {
    self.postMessage({ error: (e as Error).message });
  }
};
