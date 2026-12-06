// Run against the built Pages site. PLAYWRIGHT_CORE may point to an existing installation.
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../_site');
(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' });
  try {
    for (const width of [1280, 390]) {
      const page = await browser.newPage({
        viewport: { width, height: width === 390 ? 844 : 900 },
        serviceWorkers: 'block',
        acceptDownloads: true,
      });
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.route('**/*', async (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== 'https://workbench.test') return route.abort();
        const rel = decodeURIComponent(url.pathname).replace(/^\/lihuajiyexiou\//, '');
        const file = path.resolve(root, rel || 'index.html');
        if (!file.startsWith(root + path.sep) || !fs.existsSync(file))
          return route.fulfill({ status: 404 });
        await route.fulfill({ path: file });
      });
      await page.goto('https://workbench.test/lihuajiyexiou/#create/workbench');
      const editor = page.locator('.lh-editor'),
        button = (name) => editor.getByRole('button', { name, exact: true });
      const saved = page.getByText(/梨花春枝 · 已保存到本机/);
      await saved.waitFor();
      const exportFile = async () => {
        const dl = page.waitForEvent('download');
        await page.getByRole('button', { name: '导出工程', exact: true }).click();
        return JSON.parse(fs.readFileSync(await (await dl).path(), 'utf8'));
      };
      const before = (await exportFile()).project;
      if (width === 1280) {
        const leaf = editor.locator('[data-object=leaf] path');
        await leaf.scrollIntoViewIfNeeded();
        const { x, y } = await leaf.evaluate((el) => {
          const box = el.getBoundingClientRect();
          for (let y = box.top + 2; y < box.bottom; y += 2)
            for (let x = box.left + 2; x < box.right; x += 2)
              if (document.elementFromPoint(x, y) === el) return { x, y };
          throw Error('叶片没有可命中的位置');
        });
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + 18, y + 10, { steps: 3 });
        await page.mouse.up();
        const moved = (await exportFile()).project;
        assert.notDeepEqual(
          moved.layers[0].objects[1].transform,
          before.layers[0].objects[1].transform,
        );
        assert.deepEqual(moved.layers[1], before.layers[1]);
        await button('多选').click();
        await button('枝干').click();
        await editor.getByText('已选 2 个对象').waitFor();
        await editor.getByLabel('旋转角度').fill('22');
        await editor.getByLabel('缩放比例').fill('1.2');
        await editor.getByLabel('填充色').fill('#337755');
        const edited = (await exportFile()).project;
        assert.ok(
          edited.layers[0].objects.every(
            (o) =>
              o.fillColor === '#337755' &&
              o.transform.rotation === 22 &&
              o.transform.scaleX === 1.2,
          ),
        );
        await button('锁定图层').click();
        assert.ok(await button('枝干').isDisabled());
        await button('解锁图层').click();
        await button('隐藏图层').click();
        assert.equal(await editor.locator('[data-object=leaf]').count(), 0);
        await button('显示图层').click();
        await button('复制图层').click();
        await editor.getByLabel('图层名称').fill('副本测试');
        await button('下移').click();
        const copy = (await exportFile()).project.layers;
        assert.equal(copy[2].name, '副本测试');
        assert.notEqual(copy[2].objects[0].id, copy[0].objects[0].id);
        await button('删除图层').click();
        for (let i = 0; i < 50; i++) await button('新增图层').click();
        for (let i = 0; i < 50; i++)
          await page.getByRole('button', { name: '撤销', exact: true }).click();
        assert.equal((await exportFile()).project.layers.length, 3);
        for (let i = 0; i < 50; i++)
          await page.getByRole('button', { name: '重做', exact: true }).click();
        assert.equal((await exportFile()).project.layers.length, 53);
        const material = editor.getByLabel('导入素材');
        await material.setInputFiles({
          name: '轮廓.svg',
          mimeType: 'image/svg+xml',
          buffer: Buffer.from(
            '<svg xmlns="http://www.w3.org/2000/svg"><path d="M10 10L30 40Z" fill="#123456"/></svg>',
          ),
        });
        await editor.getByText('已导入 轮廓.svg').waitFor();
        await material.setInputFiles({
          name: '不支持.svg',
          mimeType: 'image/svg+xml',
          buffer: Buffer.from(
            '<svg xmlns="http://www.w3.org/2000/svg"><image href="external.png"/></svg>',
          ),
        });
        await editor.getByText(/请导出为路径 SVG/).waitFor();
        const png = await page.evaluate(() => {
          const c = document.createElement('canvas');
          c.width = 12;
          c.height = 5;
          return c.toDataURL().split(',')[1];
        });
        await material.setInputFiles({
          name: '参考.png',
          mimeType: 'image/png',
          buffer: Buffer.from(png, 'base64'),
        });
        await editor.getByText('已导入 参考.png').waitFor();
        await saved.waitFor();
        const file = await exportFile();
        assert.equal(file.project.layers.at(-1).objects[0].reference.width, 12);
        await page.reload();
        await saved.waitFor();
        assert.deepEqual((await exportFile()).project, file.project);
        await page
          .getByLabel('打开工程')
          .setInputFiles({
            name: 'sample.lhdesign',
            mimeType: 'application/json',
            buffer: Buffer.from(JSON.stringify({ ...file, project: before })),
          });
        await editor.locator('[data-object=leaf]').waitFor();
        await page.waitForFunction(() => document.querySelectorAll('.lh-layer').length === 3);
        assert.deepEqual((await exportFile()).project, before);
      }
      await button('放大').click();
      await button('适合画布').click();
      await editor.scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(__dirname, 'editor-' + width + '.png') });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
      assert.deepEqual(errors, []);
      console.log(width, 'passed');
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
