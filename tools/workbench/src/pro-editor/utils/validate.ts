import {validateProducts} from '../../product/validate';
import type { EmbroideryProject } from '../embroidery/types';
import { safePaint, rasterURL } from './material';

export function validProject(p: EmbroideryProject): boolean {
  const positive = (n: number) => Number.isFinite(n) && n > 0;
  const ids = new Set<string>();
  function unique(id: string) {
    if (typeof id !== 'string' || !id || ids.has(id)) return false;
    ids.add(id);
    return true;
  }
  return (
    !!p && validateProducts((p as EmbroideryProject & {products?:unknown}).products) &&
    typeof p.id === 'string' &&
    typeof p.name === 'string' &&
    positive(p.settings?.canvasWidth) &&
    positive(p.settings?.canvasHeight) &&
    safePaint(p.fabric?.color) &&
    Array.isArray(p.threads) &&
    Array.isArray(p.layers) &&
    p.layers.every(
      (l) =>
        l &&
        unique(l.id) &&
        typeof l.name === 'string' &&
        typeof l.locked === 'boolean' &&
        typeof l.visible === 'boolean' &&
        Number.isFinite(l.opacity) &&
        Array.isArray(l.objects) &&
        l.objects.every(
          (o) =>
            o &&
            unique(o.id) &&
            typeof o.name === 'string' &&
            o.transform &&
            [
              o.transform.x,
              o.transform.y,
              o.transform.scaleX,
              o.transform.scaleY,
              o.transform.rotation,
              o.strokeWidth,
            ].every(Number.isFinite) &&
            (!o.sourceImage ||
              (rasterURL(o.sourceImage.src) &&
                positive(o.sourceImage.width) &&
                positive(o.sourceImage.height))) &&
            (!o.mask ||
              (typeof o.mask.auto === 'boolean' &&
                Number.isFinite(o.mask.tolerance) &&
                Array.isArray(o.mask.marks) &&
                o.mask.marks.every(
                  (m) =>
                    m &&
                    ['keep', 'remove', 'brush', 'erase'].includes(m.kind) &&
                    [m.x, m.y].every((v) => Number.isFinite(v) && v >= 0 && v <= 1),
                ))) &&
            (!o.preprocess ||
              ([
                o.preprocess.cropX,
                o.preprocess.cropY,
                o.preprocess.cropW,
                o.preprocess.cropH,
                o.preprocess.brightness,
                o.preprocess.contrast,
                o.preprocess.saturation,
              ].every(Number.isFinite) &&
                positive(o.preprocess.scale) &&
                [0, 90, 180, 270].includes(o.preprocess.rotation))) &&
            safePaint(o.fillColor) &&
            safePaint(o.strokeColor) &&
            o.stitch &&
            Number.isFinite(o.stitch.density) &&
            (!o.pivot || [o.pivot.x, o.pivot.y].every(Number.isFinite)) &&
            ((o.type === 'path' &&
              !o.reference &&
              ((typeof o.pathData === 'string' && /^\s*[mM]/.test(o.pathData)) ||
                (Array.isArray(o.points) &&
                  o.points.length > 0 &&
                  o.points.every((pt) => pt && [pt.x, pt.y].every(Number.isFinite))))) ||
              (o.type === 'image' &&
                o.reference &&
                rasterURL(o.reference.src) &&
                positive(o.reference.width) &&
                positive(o.reference.height))),
        ),
    )
  );
}

