// Each task owns a worker. Cancellation or completion releases the runtime, tensors and object URLs.
const dist = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
const revision = 'Xenova/slimsam-77-uniform/resolve/5850ab45f587c112167512ffef949107115e26a0/onnx/';
async function load(urls: string[], digest: string, name: string) {
  for (const url of urls) {
    try {
      self.postMessage({ status: '下载并校验 ' + name });
      const response = await fetch(url, {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.timeout(45000),
      });
      if (!response.ok) continue;
      const reader = response.body!.getReader(),
        chunks: Uint8Array<ArrayBuffer>[] = [];
      let count = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(new Uint8Array(value));
        count += value.length;
        self.postMessage({ status: name + ' · 已读取 ' + (count / 1048576).toFixed(1) + ' MB' });
      }
      const bytes = await new Blob(chunks).arrayBuffer();
      const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (v) =>
        v.toString(16).padStart(2, '0'),
      ).join('');
      if (hash === digest.toLowerCase()) return bytes;
    } catch {
      /* Try the other host for the pinned file. */
    }
  }
  throw Error(name + ' 下载或校验失败');
}
self.onmessage = async ({ data }) => {
  try {
    const runtime = (name: string, hash: string) => load([dist + name], hash, name);
    const weights = (name: string, hash: string) =>
      load(
        ['https://huggingface.co/', 'https://hf-mirror.com/'].map(
          (host) => host + revision + name + '_quantized.onnx',
        ),
        hash,
        name,
      );
    const [js, glue, wasm, enc, dec] = await Promise.all([
      runtime(
        'ort.wasm.min.mjs',
        'f53ed4792e758e7232f779d479eb8931b97ff3ab2e3b9a33ee00d1251ffdaad6',
      ),
      runtime(
        'ort-wasm-simd-threaded.mjs',
        '745eb7c0ce6f18a6aa521971b2877babc7ffb27eecb58ab3bc6e5ef4692672e8',
      ),
      runtime(
        'ort-wasm-simd-threaded.wasm',
        '207d02be4591c156b0a98f024f3d58005b5b04c92274d759fb390338c63559ea',
      ),
      weights('vision_encoder', 'cce23c7b2e5d4f330932738fb67ba518e04b0d99ccdd1cccd22a7da4e01f2971'),
      weights(
        'prompt_encoder_mask_decoder',
        'cb90b279f549d2cab7fd6e20c38522438c65d84bdcca3d2a764cff7d857fdce2',
      ),
    ]);
    const moduleURL = (buf: ArrayBuffer) =>
      URL.createObjectURL(new Blob([buf], { type: 'application/javascript' }));
    const url = moduleURL(js);
    const ort = await import(/* @vite-ignore */ url);
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmPaths = {
      mjs: moduleURL(glue),
      wasm: URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' })),
    };
    self.postMessage({ status: '本机正在识别主体' });
    const { pixels, width, height, points } = data;
    const encoder = await ort.InferenceSession.create(enc),
      decoder = await ort.InferenceSession.create(dec);
    const scale = 1024 / Math.max(width, height),
      w = Math.max(1, Math.round(width * scale)),
      h = Math.max(1, Math.round(height * scale));
    const src = new OffscreenCanvas(width, height);
    src.getContext('2d')!.putImageData(new ImageData(pixels, width, height), 0, 0);
    const ctx = new OffscreenCanvas(w, h).getContext('2d')!;
    ctx.drawImage(src, 0, 0, w, h);
    const rgba = ctx.getImageData(0, 0, w, h).data,
      plane = 1024 * 1024,
      input = new Float32Array(3 * plane);
    const mean = [0.485, 0.456, 0.406],
      std = [0.229, 0.224, 0.225];
    for (let c = 0; c < 3; c++)
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
          input[c * plane + y * 1024 + x] = (rgba[(y * w + x) * 4 + c] / 255 - mean[c]) / std[c];
    const encoded = await encoder.run({
      pixel_values: new ort.Tensor('float32', input, [1, 3, 1024, 1024]),
    });
    const prompts = points as { x: number; y: number; kind: string }[];
    const coords = Float32Array.from(prompts.flatMap((p) => [p.x * w, p.y * h]));
    const labels = BigInt64Array.from(prompts.map((p) => (p.kind === 'keep' ? 1n : 0n)));
    const { iou_scores, pred_masks } = await decoder.run({
      ...encoded,
      input_points: new ort.Tensor('float32', coords, [1, 1, prompts.length, 2]),
      input_labels: new ort.Tensor('int64', labels, [1, 1, prompts.length]),
    });
    const scores = Array.from(iou_scores.data as Float32Array),
      best = scores.indexOf(Math.max(...scores));
    const packed = new Uint8Array(Math.ceil((width * height) / 8));
    let selected = 0;
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const offset =
          best * 65536 +
          Math.min(255, Math.floor(((y + 0.5) * h) / height / 4)) * 256 +
          Math.min(255, Math.floor(((x + 0.5) * w) / width / 4));
        if (pred_masks.data[offset] > 0) {
          const i = y * width + x;
          packed[i >> 3] |= 1 << i % 8;
          selected++;
        }
      }
    if (!selected) throw Error('未识别主体，请重新标记前景');
    let binary = '';
    for (const byte of packed) binary += String.fromCharCode(byte);
    self.postMessage({ bits: btoa(binary) });
  } catch (err) {
    self.postMessage({ error: (err as Error).message });
  }
};
export {};
