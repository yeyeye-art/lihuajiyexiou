import type { DesignObject, Layer } from '../embroidery/types';

export const safePaint = (s: unknown): s is string =>
  typeof s === 'string' && /^(?:#[\da-f]{3,8}|[a-z]{1,24}|rgba?\([\d.% ,/]+\))$/i.test(s);
export const rasterURL = (s: unknown): s is string =>
  typeof s === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(s);

function object(name: string): DesignObject {
  return {
    id: crypto.randomUUID(),
    name,
    type: 'path',
    transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 },
    stitch: { type: 'unknown', direction: 'follow', density: 1, threadId: '', layerHeight: 0 },
    fillColor: '#51644d',
    strokeColor: 'none',
    strokeWidth: 1,
  };
}

export async function readMaterial(file: File): Promise<Layer> {
  if (file.size > 20 * 1024 * 1024) throw Error('素材须小于 20 MB');
  const layer: Layer = {
    id: crypto.randomUUID(),
    name: file.name,
    objects: [],
    order: 0,
    visible: true,
    locked: false,
    opacity: 1,
    createdAt: Date.now(),
  };
  if (/\.svg$/i.test(file.name) || file.type === 'image/svg+xml') {
    const doc = new DOMParser().parseFromString(await file.text(), 'image/svg+xml');
    if (doc.documentElement.localName !== 'svg' || doc.querySelector('parsererror'))
      throw Error('SVG 文件格式有误');
    const attrs = new Set([
      'xmlns',
      'id',
      'version',
      'width',
      'height',
      'viewBox',
      'd',
      'points',
      'fill',
      'stroke',
      'stroke-width',
    ]);
    for (const el of [doc.documentElement, ...doc.querySelectorAll('svg *')]) {
      if (
        !['svg', 'g', 'path', 'polygon', 'polyline', 'title', 'desc'].includes(el.localName) ||
        [...el.attributes].some(
          (a) =>
            !attrs.has(a.name) ||
            /^(on|href$|style$|transform$)/i.test(a.localName) ||
            /url\s*\(/i.test(a.value),
        )
      )
        throw Error('请导出为路径 SVG，并展开变换、移除脚本、样式及外部引用');
      if (!['path', 'polygon', 'polyline'].includes(el.localName)) continue;
      const obj = object(el.id || '轮廓 ' + (layer.objects.length + 1));
      if (el.localName === 'path') {
        const d = el.getAttribute('d') || '';
        if (!/^\s*[mM]/.test(d) || /[^mzlhvcsqtae\d\s,.+\-]/i.test(d)) throw Error('路径格式有误');
        obj.pathData = d;
      } else {
        const nums = (el.getAttribute('points') || '')
          .trim()
          .split(/[\s,]+/)
          .map(Number);
        if (nums.length < 4 || nums.length % 2 || !nums.every(Number.isFinite))
          throw Error('顶点格式有误');
        obj.points = Array.from({ length: nums.length / 2 }, (_, i) => ({
          x: nums[i * 2],
          y: nums[i * 2 + 1],
        }));
        obj.closed = el.localName === 'polygon';
      }
      const fill = el.closest('[fill]')?.getAttribute('fill') ?? 'black';
      const stroke = el.closest('[stroke]')?.getAttribute('stroke') ?? 'none';
      if (!safePaint(fill) || !safePaint(stroke)) throw Error('仅支持纯色路径');
      obj.fillColor = fill;
      obj.strokeColor = stroke;
      obj.strokeWidth = Number(el.closest('[stroke-width]')?.getAttribute('stroke-width') ?? 1);
      if (!Number.isFinite(obj.strokeWidth) || obj.strokeWidth < 0) throw Error('描边宽度无效');
      layer.objects.push(obj);
    }
    if (!layer.objects.length) throw Error('SVG 没有可编辑路径');
  } else {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
      throw Error('请选择 PNG、JPG、WebP 或路径 SVG');
    const src = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(Error('图片读取失败'));
      reader.readAsDataURL(file);
    });
    const img = new Image();
    img.src = src;
    await img.decode();
    if (img.naturalWidth * img.naturalHeight > 64000000) throw Error('原图超过 6400 万像素');
    const obj = object(file.name);
    obj.type = 'image';
    obj.reference = { src, width: img.naturalWidth, height: img.naturalHeight };
    layer.objects.push(obj);
  }
  return layer;
}
