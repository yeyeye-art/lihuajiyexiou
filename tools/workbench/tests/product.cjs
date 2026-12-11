const { chromium } = require("playwright-core");
const fs = require("node:fs"),
  path = require("node:path"),
  http = require("node:http");
const root = path.resolve(process.env.WORKBENCH_DIST || "dist");
const server = http.createServer((req, res) => {
  const file = path.resolve(
    root,
    "." +
      new URL(req.url, "http://localhost").pathname.replace(
        /^\/$/,
        "/index.html",
      ),
  );
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file))
    return res.writeHead(404).end();
  res.setHeader(
    "Content-Type",
    { ".js": "text/javascript", ".html": "text/html", ".css": "text/css" }[
      path.extname(file)
    ] || "application/octet-stream",
  );
  fs.createReadStream(file).pipe(res);
});
(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const b = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "msedge",
  });
  try {
    const p = await b.newPage();
    const requests = [];
    p.on("request", (req) => requests.push(req.url()));
    await p.goto("http://127.0.0.1:" + server.address().port);
    const assert = require("node:assert/strict");
    const pages = [];
    p.on("pageerror", (err) => pages.push(err.message));
    await p
      .locator("input[accept*=lhdesign]")
      .setInputFiles(
        path.resolve(
          process.env.WORKBENCH_FIXTURE ||
            "../silk-preview/acceptance/flower-bird.lhdesign",
        ),
      );
    await p.getByRole("button", { name: "文创设计", exact: true }).click();
    assert.equal(await p.getByLabel("产品模板").locator("option").count(), 8);
    await p.getByRole("button", { name: "创建四件系列" }).click();
    const list = p.getByLabel("系列产品");
    await list.waitFor();
    assert.equal(await list.locator("option").count(), 4);
    await p.getByLabel("面片宽 mm").fill("240");
    await p.getByLabel("面片宽 mm").press("Tab");
    await list.selectOption({ index: 1 });
    await p.getByLabel("面片高 mm").fill("390");
    await p.getByLabel("面片高 mm").press("Tab");
    await list.selectOption({ index: 2 });
    await p.getByRole("button", { name: "三维打样" }).click();
    await p.locator(".product-preview canvas").waitFor();
    await p.getByLabel("面片导出长边").selectOption("1024");
    await p.getByLabel("摄影比例").selectOption(".75".replace(".75", "0.75"));
    await p.waitForTimeout(1000);
    const pic = p.waitForEvent("download", { timeout: 15000 });
    await p.getByRole("button", { name: "导出数字产品效果图" }).click();
    const png = fs.readFileSync(await (await pic).path());
    assert.equal(png.readUInt32BE(16), 768);
    assert.equal(png.readUInt32BE(20), 1024);
    await list.selectOption({ index: 3 });
    await p.getByRole("button", { name: "二维定位" }).click();
    await p.getByLabel("产品面", { exact: true }).selectOption("back");
    await p.getByRole("button", { name: "添加纹样", exact: true }).click();
    await p.getByLabel("水平偏移 mm").fill("900");
    await p.getByLabel("水平偏移 mm").press("Tab");
    await p.getByText(/处纹样外框超出/).waitFor();
    await p.getByRole("button", { name: "居中", exact: true }).click();
    await p.getByText("纹样外框位于可绣范围内").waitFor();
    const pending = p.waitForEvent("download");
    await p.getByRole("button", { name: "导出数字打样包" }).click();
    const zip = await pending,
      buf = fs.readFileSync(await zip.path()),
      { unzipSync } = require("fflate"),
      files = unzipSync(buf);
    assert.ok(files["placement.pdf"]);
    assert.ok(files["specification.pdf"]);
    const decoded = JSON.parse(
      Buffer.from(files["project.lhdesign"]).toString(),
    ).project;
    assert.equal(decoded.products[0].w, 240);
    assert.equal(decoded.products[1].h, 390);
    assert.equal(decoded.products[3].back.items[0].scale, 0.4);
    assert.equal(decoded.products[3].front.items[0].scale, 0.55);
    await p
      .getByLabel("恢复设计包")
      .setInputFiles({
        name: "roundtrip.zip",
        mimeType: "application/zip",
        buffer: buf,
      });
    await p.getByText("已完成", { exact: true }).last().waitFor();
    await p
      .locator('input[aria-label="导入本地 GLB"]')
      .setInputFiles({
        name: "broken.glb",
        mimeType: "model/gltf-binary",
        buffer: Buffer.alloc(64),
      });
    await p.getByText("无效的 GLB 2.0 文件").waitFor();
    const bin = Buffer.alloc(60);
    [-1, -1, 0, 1, -1, 0, 0, 1, 0, 0, 0, 1, 0, 0.5, 1].forEach((n, i) =>
      bin.writeFloatLE(n, i * 4),
    );
    const doc = {
      asset: { version: "2.0" },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0 }],
      meshes: [
        { primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1 } }] },
      ],
      buffers: [{ byteLength: 60 }],
      bufferViews: [
        { buffer: 0, byteLength: 36 },
        { buffer: 0, byteOffset: 36, byteLength: 24 },
      ],
      accessors: [
        {
          bufferView: 0,
          componentType: 5126,
          count: 3,
          type: "VEC3",
          min: [-1, -1, 0],
          max: [1, 1, 0],
        },
        { bufferView: 1, componentType: 5126, count: 3, type: "VEC2" },
      ],
    };
    const js = Buffer.from(JSON.stringify(doc)),
      len = Math.ceil(js.length / 4) * 4,
      glb = Buffer.alloc(28 + len + 60);
    glb.write("glTF");
    glb.writeUInt32LE(2, 4);
    glb.writeUInt32LE(glb.length, 8);
    glb.writeUInt32LE(len, 12);
    glb.write("JSON", 16);
    glb.fill(32, 20, 20 + len);
    js.copy(glb, 20);
    glb.writeUInt32LE(60, 20 + len);
    glb.writeUInt32LE(0x004e4942, 24 + len);
    bin.copy(glb, 28 + len);
    await p
      .locator('input[aria-label="导入本地 GLB"]')
      .setInputFiles({
        name: "uv.glb",
        mimeType: "model/gltf-binary",
        buffer: glb,
      });
    await p
      .locator('select[aria-label="UV 贴图部件"]')
      .waitFor({ state: "attached" });
    assert.equal(
      await p.locator('select[aria-label="UV 贴图部件"] option').count(),
      1,
    );
    const original = decoded.products[0].source.digest,
      plan = Object.values(decoded.stitchPlans)[0].region;
    plan.stitchSegments[0].lengthMm += 0.01;
    await p
      .locator("input[accept*=lhdesign]")
      .setInputFiles({
        name: "revision.lhdesign",
        mimeType: "application/json",
        buffer: Buffer.from(
          JSON.stringify({
            format: "lihuaji-embroidery",
            formatVersion: "1.0.0",
            project: decoded,
          }),
        ),
      });
    await list.selectOption({ index: 0 });
    await p.getByRole("button", { name: "保留旧版并更新源针迹" }).click();
    await p.waitForFunction(() => document.body.textContent.includes("已完成"));
    const nextFile = p.waitForEvent("download");
    await p.getByRole("button", { name: "导出", exact: true }).click();
    const next = JSON.parse(
      fs.readFileSync(await (await nextFile).path(), "utf8"),
    ).project;
    assert.notEqual(next.products[0].source.digest, original);
    assert.equal(
      next.products[0].versions.at(-1).state.source.digest,
      original,
    );
    await p.setViewportSize({ width: 390, height: 844 });
    await p.getByRole("button", { name: "二维定位" }).click();
    await p.locator(".product-preview canvas").waitFor();
    await p.setViewportSize({ width: 1280, height: 720 });
    const dir = process.env.PRODUCT_EVIDENCE;
    if (dir) {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, "四件产品系列.zip"), buf);
      fs.writeFileSync(path.join(dir, "抱枕三维效果.png"), png);
      await p.screenshot({ path: path.join(dir, "工作台.png") });
    }
    assert.deepEqual(pages, []);
    console.log(
      "Eight templates, four independent products, dimensions, WebGL 768x1024, reverse layout, boundary check, ZIP and PDF passed",
    );
  } finally {
    await b.close();
    server.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
  server.close();
});
