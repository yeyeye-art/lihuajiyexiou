/**
 * 非破坏性图像预处理引擎
 * V2.1: 裁剪、旋转、镜像、缩放、亮度/对比度/饱和度、降噪
 *
 * 核心原则：
 * - 所有操作从原始图片重新计算，不累积误差
 * - 保留 Alpha 透明通道
 * - 不填充白色/米白色背景
 * - 参数可序列化，支持撤销
 */

export interface PreprocessParams {
  // 几何变换
  cropX: number; // 裁剪起始X
  cropY: number; // 裁剪起始Y
  cropW: number; // 裁剪宽度
  cropH: number; // 裁剪高度
  rotation: number; // 旋转角度（0/90/180/270）
  flipH: boolean; // 水平镜像
  flipV: boolean; // 垂直镜像
  scale: number; // 缩放比例（1=原始）

  // 色彩调整
  brightness: number; // -100 ~ 100
  contrast: number; // -100 ~ 100
  saturation: number; // -100 ~ 100

  // 降噪
  denoise: boolean; // 是否启用轻降噪
}

export const DEFAULT_PREPROCESS: PreprocessParams = {
  cropX: 0,
  cropY: 0,
  cropW: 0, // 0 = 原图宽
  cropH: 0, // 0 = 原图高
  rotation: 0,
  flipH: false,
  flipV: false,
  scale: 1,
  brightness: 0,
  contrast: 0,
  saturation: 0,
  denoise: false,
};

/**
 * 对原始图片应用预处理参数，返回处理后的 Canvas
 * 每次都从 original 重新计算，非破坏性
 */
export function applyPreprocess(
  original: HTMLImageElement,
  params: PreprocessParams,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

  // 1. 计算裁剪区域
  const cropW = Math.min(
    params.cropW || original.width,
    original.width - params.cropX,
  );
  const cropH = Math.min(
    params.cropH || original.height,
    original.height - params.cropY,
  );
  const srcX = params.cropX;
  const srcY = params.cropY;

  // 2. 计算输出尺寸（考虑旋转和缩放）
  if (!(cropW > 0 && cropH > 0 && params.scale > 0))
    throw Error('裁剪区域超出原图');
  const scale = Math.min(params.scale, 1024 / Math.max(cropW, cropH));
  let outW = cropW * scale;
  let outH = cropH * scale;
  if (params.rotation === 90 || params.rotation === 270) {
    [outW, outH] = [outH, outW];
  }

  canvas.width = Math.max(1, Math.round(outW));
  canvas.height = Math.max(1, Math.round(outH));

  // 清空（透明背景，不填充白色）
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // 3. 应用变换
  ctx.save();

  // 移到中心
  ctx.translate(canvas.width / 2, canvas.height / 2);

  // 旋转
  ctx.rotate((params.rotation * Math.PI) / 180);

  // 镜像
  ctx.scale(params.flipH ? -1 : 1, params.flipV ? -1 : 1);

  // 缩放
  ctx.scale(scale, scale);

  // 绘制裁剪区域（居中）
  ctx.drawImage(
    original,
    srcX,
    srcY,
    cropW,
    cropH,
    -cropW / 2,
    -cropH / 2,
    cropW,
    cropH,
  );

  ctx.restore();

  // 4. 色彩调整（亮度/对比度/饱和度）
  if (
    params.brightness !== 0 ||
    params.contrast !== 0 ||
    params.saturation !== 0
  ) {
    applyColorAdjustments(ctx, canvas.width, canvas.height, params);
  }

  // 5. 轻降噪（简单盒式滤波，保留边缘）
  if (params.denoise) {
    applyDenoise(ctx, canvas.width, canvas.height);
  }

  return canvas;
}

/**
 * 应用亮度/对比度/饱和度调整
 */
function applyColorAdjustments(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  params: PreprocessParams,
): void {
  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  const brightness = params.brightness * 2.55; // -255 ~ 255
  const contrastFactor =
    (259 * (params.contrast + 255)) / (255 * (259 - params.contrast));
  const satFactor = 1 + params.saturation / 100;

  for (let i = 0; i < data.length; i += 4) {
    // 亮度
    data[i] += brightness;
    data[i + 1] += brightness;
    data[i + 2] += brightness;

    // 对比度
    data[i] = contrastFactor * (data[i] - 128) + 128;
    data[i + 1] = contrastFactor * (data[i + 1] - 128) + 128;
    data[i + 2] = contrastFactor * (data[i + 2] - 128) + 128;

    // 饱和度（仅RGB通道，保留Alpha）
    const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    data[i] = gray + satFactor * (data[i] - gray);
    data[i + 1] = gray + satFactor * (data[i + 1] - gray);
    data[i + 2] = gray + satFactor * (data[i + 2] - gray);

    // 钳制到 0-255
    data[i] = Math.max(0, Math.min(255, data[i]));
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1]));
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2]));
  }

  ctx.putImageData(imageData, 0, 0);
}

/**
 * 轻降噪（3x3 盒式滤波，保留边缘强度 > 阈值的像素）
 */
function applyDenoise(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
): void {
  const src = ctx.getImageData(0, 0, w, h);
  const dst = ctx.createImageData(w, h);

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = (y * w + x) * 4;

      // 采样 3x3 邻域
      let r = 0,
        g = 0,
        b = 0,
        a = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nidx = ((y + dy) * w + (x + dx)) * 4;
          if (
            !src.data[nidx + 3] ||
            Math.abs(src.data[nidx] - src.data[idx]) +
              Math.abs(src.data[nidx + 1] - src.data[idx + 1]) +
              Math.abs(src.data[nidx + 2] - src.data[idx + 2]) >
              75
          )
            continue;
          r += src.data[nidx];
          g += src.data[nidx + 1];
          b += src.data[nidx + 2];
          a++;
        }
      }

      dst.data[idx] = a ? r / a : src.data[idx];
      dst.data[idx + 1] = a ? g / a : src.data[idx + 1];
      dst.data[idx + 2] = a ? b / a : src.data[idx + 2];
      dst.data[idx + 3] = src.data[idx + 3]; // 保留原始透明度
    }
  }

  // 边缘像素直接复制
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x === 0 || x === w - 1 || y === 0 || y === h - 1) {
        const idx = (y * w + x) * 4;
        dst.data[idx] = src.data[idx];
        dst.data[idx + 1] = src.data[idx + 1];
        dst.data[idx + 2] = src.data[idx + 2];
        dst.data[idx + 3] = src.data[idx + 3];
      }
    }
  }

  ctx.putImageData(dst, 0, 0);
}

/**
 * 比较两组参数是否相同（用于避免重复计算）
 */
export function sameParams(a: PreprocessParams, b: PreprocessParams): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * 生成参数的标签描述（用于历史记录）
 */
export function describeParams(p: PreprocessParams): string {
  const parts: string[] = [];
  if (p.brightness !== 0)
    parts.push(`亮度${p.brightness > 0 ? '+' : ''}${p.brightness}`);
  if (p.contrast !== 0)
    parts.push(`对比度${p.contrast > 0 ? '+' : ''}${p.contrast}`);
  if (p.saturation !== 0)
    parts.push(`饱和度${p.saturation > 0 ? '+' : ''}${p.saturation}`);
  if (p.rotation !== 0) parts.push(`旋转${p.rotation}°`);
  if (p.flipH) parts.push('水平镜像');
  if (p.flipV) parts.push('垂直镜像');
  if (p.denoise) parts.push('降噪');
  if (p.cropW !== 0 || p.cropH !== 0) parts.push('裁剪');
  return parts.length > 0 ? parts.join('、') : '默认预处理';
}
