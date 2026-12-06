// Usage: set PLAYWRIGHT_CORE, TRACE_BENCH_MODULES (optional), then run after building.
const fs = require('node:fs'),
  path = require('node:path'),
  http = require('node:http'),
  assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const docs = __dirname,
  fixture = path.join(docs, 'tracing-fixtures'),
  site = path.resolve(docs, '../../_site'),
  deps = process.env.TRACE_BENCH_MODULES;
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://test'),
    s = decodeURIComponent(url.pathname);
  const [root, rel] = s.startsWith('/fixtures/')
    ? [fixture, s.slice(10)]
    : s.startsWith('/bench/')
      ? [deps, s.slice(7)]
      : [site, s.replace(/^\/lihuajiyexiou\//, '') || 'index.html'];
  if (!root) {
    res.writeHead(404).end();
    return;
  }
  const f = path.resolve(root, rel);
  if (
    !f.startsWith(path.resolve(root) + path.sep) ||
    !fs.existsSync(f) ||
    !fs.statSync(f).isFile()
  ) {
    res.writeHead(404).end();
    return;
  }
  const ext = path.extname(f);
  res.setHeader(
    'Content-Type',
    {
      '.js': 'application/javascript',
      '.wasm': 'application/wasm',
      '.json': 'application/json',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.css': 'text/css',
      '.html': 'text/html',
    }[ext] || 'application/octet-stream',
  );
  fs.createReadStream(f).pipe(res);
});
async function generate(page) {
  return page.evaluate(async () => {
    const photo = new Image();
    photo.src = '/fixtures/flower.jpg';
    await photo.decode();
    const out = {};
    for (const motif of ['pear', 'butterfly', 'cloud', 'koi', 'line', 'photo'])
      for (let v = 0; v < 5; v++) {
        const c = document.createElement('canvas');
        c.width = 144;
        c.height = 96;
        const x = c.getContext('2d');
        x.translate(72, 48);
        x.rotate((v - 2) * 0.09);
        x.scale(1 - v * 0.03, 1 - v * 0.03);
        x.fillStyle = ['#76865a', '#946c35', '#b66053', '#706390', '#4b8d82'][v];
        x.lineWidth = 3;
        function oval(cx, cy, rx, ry) {
          x.beginPath();
          x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          x.fill();
        }
        if (motif === 'pear') {
          for (let i = 0; i < 5; i++) {
            x.rotate((2 * Math.PI) / 5);
            oval(0, 17, 10, 18);
          }
          x.fillStyle = '#e3bd4e';
          oval(0, 0, 7, 7);
        }
        if (motif === 'butterfly') {
          for (const side of [-1, 1]) {
            oval(side * 20, -9, 20, 16);
            oval(side * 12, 14, 12, 14);
          }
          x.fillStyle = '#543c35';
          oval(0, 0, 4, 21);
        }
        if (motif === 'cloud') {
          for (const shift of [-32, 10]) {
            x.beginPath();
            x.arc(shift, 1, 17, 0, Math.PI * 1.8);
            x.bezierCurveTo(shift + 8, 19, shift - 7, -2, shift + 3, -3);
            x.stroke();
          }
        }
        if (motif === 'koi') {
          oval(0, 0, 32, 14);
          x.beginPath();
          x.moveTo(-24, 0);
          x.lineTo(-48, -15);
          x.lineTo(-44, 14);
          x.fill();
          x.fillStyle = '#382b22';
          oval(19, -3, 2, 2);
        }
        if (motif === 'line') {
          x.strokeStyle = '#222';
          x.strokeRect(-34, -22, 68, 44);
          x.beginPath();
          x.moveTo(-12, 0);
          x.bezierCurveTo(4, -33, 24, 30, 34, 1);
          x.stroke();
        }
        if (motif === 'photo')
          x.drawImage(
            photo,
            v * 20,
            v * 9,
            photo.width - v * 35,
            photo.height - v * 25,
            -72,
            -48,
            144,
            96,
          );
        out[motif + '-' + v + '.png'] = c.toDataURL().split(',')[1];
      }
    return out;
  });
}
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const b = await chromium.launch({ channel: 'msedge' });
  try {
    const p = await b.newPage();
    await p.goto(base + '/lihuajiyexiou/#create/workbench');
    const samples = process.env.REGENERATE_TRACE_FIXTURES
      ? await generate(p)
      : Object.fromEntries(
          fs
            .readdirSync(fixture)
            .filter((n) => n.endsWith('.png'))
            .map((n) => [n, fs.readFileSync(path.join(fixture, n)).toString('base64')]),
        );
    if (process.env.REGENERATE_TRACE_FIXTURES)
      for (const [name, buf] of Object.entries(samples))
        fs.writeFileSync(path.join(fixture, name), Buffer.from(buf, 'base64'));
    const summary = [];
    if (deps) {
      await p.addScriptTag({
        url: base + '/bench/imagetracerjs/imagetracer_v1.2.6.js',
      });
      for (const name of Object.keys(samples)) {
        const record = await p.evaluate(async (name) => {
          const img = new Image();
          img.src = '/fixtures/' + name;
          await img.decode();
          const c = document.createElement('canvas');
          c.width = img.width;
          c.height = img.height;
          const ctx = c.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(img, 0, 0);
          const data = ctx.getImageData(0, 0, c.width, c.height),
            { createVTracer } = await import('/bench/vtracer-browser/dist/index.js');
          const tr = createVTracer(),
            out = {};
          try {
            for (const [engine, fn] of [
              ['vtracer', () => tr.convert(c, { preset: 'poster', maxColors: 8 })],
              [
                'imagetracer',
                () =>
                  window.ImageTracer.imagedataToSVG(data, {
                    numberofcolors: 8,
                    colorsampling: 0,
                  }),
              ],
            ]) {
              const t = performance.now(),
                svg = await fn();
              const ms = performance.now() - t;
              const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
              const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
              try {
                const vec = new Image();
                vec.src = url;
                await vec.decode();
                ctx.clearRect(0, 0, c.width, c.height);
                ctx.drawImage(vec, 0, 0, c.width, c.height);
                const rgba = ctx.getImageData(0, 0, c.width, c.height).data;
                let inter = 0,
                  union = 0;
                for (let i = 3; i < rgba.length; i += 4) {
                  const a = data.data[i] > 127,
                    b = rgba[i] > 127;
                  if (a || b) union++;
                  if (a && b) inter++;
                }
                out[engine] = {
                  ms: Math.round(ms),
                  bytes: new Blob([svg]).size,
                  paths: doc.querySelectorAll('path').length,
                  iou: union ? +(inter / union).toFixed(4) : 1,
                };
              } finally {
                URL.revokeObjectURL(url);
              }
            }
          } finally {
            tr.terminate();
          }
          return out;
        }, name);
        summary.push({ name, ...record });
      }
    }
    const editor = p.locator('.lh-editor');
    await editor.getByText('智能描摹', { exact: true }).click();
    const trace = p.locator('.lh-trace');
    for (const name of Object.keys(samples)) {
      await trace.getByLabel('打开描摹素材').setInputFiles(path.join(fixture, name));
      await p.waitForFunction(
        (src) =>
          document.querySelector('.lh-trace img')?.src === 'data:image/png;base64,' + src &&
          document.querySelector('.lh-trace canvas'),
        samples[name],
      );
      await trace.getByText('生成独立区域', { exact: true }).click();
      await trace.getByText(/个独立区域 · 分区/).waitFor();
      const timings = await trace.getByText(/个独立区域 · 分区/).innerText();
      if (process.env.WRITE_TRACE_RESULTS) {
        const dir = path.join(docs, 'tracing-results');
        fs.mkdirSync(dir, { recursive: true });
        const svg = await trace.getByLabel('矢量分区').evaluate((el) => {
          const copy = el.cloneNode(true);
          for (const a of ['aria-label', 'style']) copy.removeAttribute(a);
          copy.querySelectorAll('path').forEach((p) => {
            p.removeAttribute('stroke');
            p.removeAttribute('stroke-width');
          });
          return new XMLSerializer().serializeToString(copy);
        });
        fs.writeFileSync(path.join(dir, name.replace('.png', '.svg')), svg);
      }
      const row = summary.find((r) => r.name === name);
      if (row) row.local = timings;
      else summary.push({ name, local: timings });
    }
    const wide = await p.evaluate(async () => {
      const img = new Image();
      img.src = '/fixtures/flower.jpg';
      await img.decode();
      const c = document.createElement('canvas');
      c.width = 1024;
      c.height = Math.round((1024 * img.height) / img.width);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL().split(',')[1];
    });
    const start = Date.now();
    await trace.getByLabel('打开描摹素材').setInputFiles({
      name: 'flower-1024.png',
      mimeType: 'image/png',
      buffer: Buffer.from(wide, 'base64'),
    });
    await p.waitForFunction(() => document.querySelector('.lh-trace canvas')?.width === 1024);
    const ready = Date.now();
    await trace.getByText('生成独立区域', { exact: true }).click();
    await trace.getByText(/个独立区域 · 分区/).waitFor();
    summary.push({
      name: 'flower-1024',
      preprocessIncludingUploadMs: ready - start,
      local: await trace.getByText(/个独立区域 · 分区/).innerText(),
    });
    await trace.getByLabel('打开描摹素材').setInputFiles(path.join(fixture, 'photo-4.png'));
    await p.waitForFunction(() => document.querySelector('.lh-trace canvas')?.width === 144);
    await trace.getByText('生成独立区域', { exact: true }).click();
    await trace.getByText(/个独立区域 · 分区/).waitFor();
    const n = await trace.locator('[data-region]').count();
    await trace.getByRole('button', { name: '删除区域', exact: true }).click();
    await p.waitForFunction(
      (n) => document.querySelectorAll('.lh-trace [data-region]').length === n - 1,
      n,
    );
    await trace.getByRole('button', { name: '撤销修正' }).click();
    await p.waitForFunction(
      (n) => document.querySelectorAll('.lh-trace [data-region]').length === n,
      n,
    );
    if (deps)
      fs.writeFileSync(
        path.join(docs, 'trace-measurements.json'),
        JSON.stringify(summary, null, 2),
      );
    await trace.getByText('将独立对象加入工程', { exact: true }).click();
    async function exported() {
      const download = p.waitForEvent('download');
      await p.getByRole('button', { name: '导出工程', exact: true }).click();
      return JSON.parse(fs.readFileSync(await (await download).path(), 'utf8'));
    }
    const file = await exported(),
      last = file.project.layers.at(-1);
    assert.ok(last.objects.length > 1 && last.objects.every((o) => o.pathData && o.trace));
    assert.equal(
      file.project.layers.at(-2).objects[0].sourceImage.src,
      'data:image/png;base64,' + samples['photo-4.png'],
    );
    await p.getByRole('button', { name: '撤销', exact: true }).click();
    assert.ok(!(await exported()).project.layers.some((l) => l.name.includes('矢量分区')));
    await p.getByRole('button', { name: '重做', exact: true }).click();
    await p.getByText(/梨花春枝 · 已保存到本机/).waitFor();
    await p.reload();
    await editor.waitFor();
    const restored = (await exported()).project;
    assert.ok(
      require('node:util').isDeepStrictEqual(restored, file.project),
      '刷新后图层数 ' +
        restored.layers.length +
        '/' +
        file.project.layers.length +
        '，' +
        (await p.locator('.lh-tools [role=status]').first().innerText()),
    );
    p.once('dialog', (dialog) => dialog.accept('导入核验'));
    await p.getByRole('button', { name: '新建工程', exact: true }).click();
    await p.getByText(/导入核验 · 已保存到本机/).waitFor();
    await p.getByLabel('打开工程').setInputFiles({
      name: 'trace.lhdesign',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(file)),
    });
    await p.getByText(/梨花春枝 · 已保存到本机/).waitFor();
    assert.ok(
      require('node:util').isDeepStrictEqual((await exported()).project, file.project),
      '工程导入不一致',
    );
    console.log('30 images and project round trip passed.');
    for (const width of [1280, 390]) {
      await p.setViewportSize({ width, height: 850 });
      if (!(await trace.isVisible())) await editor.getByText('智能描摹', { exact: true }).click();
      await trace.getByLabel('打开描摹素材').setInputFiles(path.join(fixture, 'butterfly-2.png'));
      await trace.getByText('生成独立区域', { exact: true }).click();
      await trace.getByText(/个独立区域 · 分区/).waitFor();
      await trace.getByLabel('矢量分区').scrollIntoViewIfNeeded();
      await p.screenshot({ path: path.join(docs, 'trace-' + width + '.png') });
      if (width === 390 && process.env.TRACE_MODEL_DIR && deps) {
        await trace.getByLabel('打开描摹素材').setInputFiles(path.join(fixture, 'photo-2.png'));
        await p.waitForFunction(
          (src) =>
            document.querySelector('.lh-trace img')?.src === 'data:image/png;base64,' + src &&
            document.querySelector('.lh-trace canvas'),
          samples['photo-2.png'],
        );
        const foreground = () =>
          trace.locator('canvas').evaluate(
            (c) =>
              c
                .getContext('2d')
                .getImageData(0, 0, c.width, c.height)
                .data.filter((v, i) => i % 4 === 3 && v > 0).length,
          );
        const before = await foreground();
        const ctx = p.context();
        const modelRoot = process.env.TRACE_MODEL_DIR;
        await ctx.route('https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/**', (r) =>
          r.fulfill({
            path: path.join(
              deps,
              'onnxruntime-web/dist',
              path.basename(new URL(r.request().url()).pathname),
            ),
            headers: { 'Access-Control-Allow-Origin': '*' },
          }),
        );
        await ctx.route('https://huggingface.co/Xenova/slimsam-77-uniform/**', (r) =>
          r.fulfill({
            path: path.join(
              modelRoot,
              r.request().url().includes('vision_encoder')
                ? 'slimsam-encoder.onnx'
                : 'slimsam-decoder.onnx',
            ),
            headers: { 'Access-Control-Allow-Origin': '*' },
          }),
        );
        await trace.getByText(/^AI 提取主体/).click();
        await trace.getByText(/移除 AI 蒙版|可继续使用本地蒙版/).waitFor({ timeout: 180000 });
        assert.ok(
          await trace.getByText('移除 AI 蒙版').count(),
          await trace.locator('fieldset span[role=status]').innerText(),
        );
        await p.waitForFunction((n) => {
          const c = document.querySelector('.lh-trace canvas');
          if (!c) return false;
          const pixels = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
          let k = 0;
          for (let i = 3; i < pixels.length; i += 4) if (pixels[i]) k++;
          return k > 0 && k < n;
        }, before);
        console.log('AI mask retained pixels', await foreground(), 'of', before);
        await trace.getByText('移除 AI 蒙版').click();
        await ctx.route('https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/**', (r) =>
          r.abort(),
        );
        await trace.getByText(/^AI 提取主体/).click();
        await trace.getByText(/可继续使用本地蒙版/).waitFor();
        await trace.getByText('生成独立区域', { exact: true }).click();
        await trace.getByText(/个独立区域 · 分区/).waitFor();
        console.log('Real SlimSAM inference and failed-download fallback passed.');
      }
      await trace.getByText('返回编辑', { exact: true }).click();
    }
  } finally {
    await b.close();
    server.close();
  }
})().catch((e) => {
  console.error(e);
  server.close();
  process.exitCode = 1;
});
