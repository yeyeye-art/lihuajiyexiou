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
    async function enter(page) {
      await page.getByRole("button", { name: "数字资产", exact: true }).click();
      await page.locator(".asset-library").waitFor();
    }
    async function count(page, n) {
      await page
        .locator(".asset-library")
        .getByText(n + " 项资产", { exact: true })
        .waitFor({ timeout: 120000 });
    }
    await enter(p);
    const inject = async (page, files) =>
      page.getByLabel("批量导入文件").setInputFiles(files);
    const demo = {
      name: "梨花.json",
      mimeType: "application/json",
      buffer: Buffer.from('{"petal":1}'),
    };
    await inject(p, [demo]);
    await count(p, 1);
    await inject(p, [demo]);
    await count(p, 1);
    await inject(p, [
      {
        name: "invalid.svg",
        mimeType: "image/svg+xml",
        buffer: Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject/></svg>',
        ),
      },
    ]);
    await p.getByRole("status").filter({ hasText: "跳过 1 项" }).waitFor();
    await p.locator(".asset-cards input").first().check();
    await p.getByRole("button", { name: "加入收藏" }).click();
    await p.getByRole("button", { name: "取消收藏" }).waitFor();
    await p.getByRole("button", { name: "导出授权分享包" }).click();
    await p.getByRole("status").filter({ hasText: "分享包要求" }).waitFor();
    await p.locator("input[name=author]").fill("测试作者");
    await p.locator("input[name=tags]").fill("花卉/梨花");
    await p.getByRole("button", { name: "保存元数据" }).click();
    await p
      .getByLabel("更新原件并保留旧版")
      .setInputFiles({ ...demo, buffer: Buffer.from('{"petal":2}') });
    await p.waitForFunction(
      () => document.querySelector("input[name=author]")?.value === "测试作者",
    );
    await p.getByLabel("历史版本").selectOption("1");
    await p.getByRole("button", { name: "恢复为新版本" }).click();
    await p.getByRole("button", { name: "移入回收站" }).click();
    await count(p, 0);
    await p.getByLabel("回收站", { exact: true }).check();
    await count(p, 1);
    await p.locator(".asset-cards input").first().check();
    await p.getByRole("button", { name: "从回收站恢复" }).click();
    await p.getByRole("button", { name: "清除条件" }).click();
    await count(p, 1);
    const started = Date.now();
    await p.getByLabel("批量导入文件").evaluate((el) => {
      const transfer = new DataTransfer();
      for (let i = 0; i < 1000; i++)
        transfer.items.add(
          new File([JSON.stringify({ seed: i })], "图样-" + i + ".json", {
            type: "application/json",
          }),
        );
      el.files = transfer.files;
      el.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await count(p, 1001);
    await p.getByRole("status").filter({ hasText: "已处理 1000" }).waitFor();
    console.log("1000 imports ms", Date.now() - started);
    assert.equal(await p.locator(".asset-cards label").count(), 48);
    await p.reload();
    await enter(p);
    await count(p, 1001);
    await p.getByLabel("搜索资产", { exact: true }).fill("梨花");
    await count(p, 1);
    await p.getByRole("button", { name: "小梨工艺助手" }).click();
    await p.getByLabel("工艺问题").fill("查找资产 梨花");
    await p.getByRole("button", { name: "分析", exact: true }).click();
    await p
      .locator(".craft-assistant [role=status]")
      .filter({ hasText: "梨花.json" })
      .waitFor();
    await p.getByRole("button", { name: "收起", exact: true }).click();
    const dl = p.waitForEvent("download");
    await p.getByRole("button", { name: "备份全库" }).click();
    const file = await dl,
      bytes = fs.readFileSync(await file.path());
    const fresh = await b.newContext(),
      second = await fresh.newPage();
    await second.goto(p.url());
    await enter(second);
    await count(second, 0);
    await second
      .getByLabel("恢复资产包")
      .setInputFiles({
        name: "backup.zip",
        mimeType: "application/zip",
        buffer: bytes,
      });
    await count(second, 1001);
    await second.getByRole("button", { name: "检查容量与完整性" }).click();
    await second
      .getByRole("status")
      .filter({ hasText: "原件校验通过" })
      .waitFor();
    if (process.env.ASSET_EVIDENCE) {
      fs.mkdirSync(process.env.ASSET_EVIDENCE, { recursive: true });
      fs.writeFileSync(
        path.join(process.env.ASSET_EVIDENCE, "测试资产库.zip"),
        bytes,
      );
      await second.screenshot({
        path: path.join(process.env.ASSET_EVIDENCE, "资产库.png"),
      });
    }
    const { zipSync, unzipSync, strToU8, strFromU8 } = require("fflate");
    const tampered = unzipSync(bytes),
      m = JSON.parse(strFromU8(tampered["manifest.json"]));
    tampered["files/" + m.rows[0].hash] = strToU8("tampered");
    await second
      .getByLabel("恢复资产包")
      .setInputFiles({
        name: "invalid.zip",
        mimeType: "application/zip",
        buffer: Buffer.from(zipSync(tampered, { level: 0 })),
      });
    await second.getByRole("status").filter({ hasText: "校验失败" }).waitFor();
    await second.getByRole("button", { name: "工作台", exact: true }).click();
    const obj = second
      .locator("aside")
      .filter({ hasText: "对象属性" })
      .locator("button[aria-pressed]:enabled")
      .first();
    await obj.click();
    await enter(second);
    await second.getByLabel("当前工程入库类型").selectOption("组件");
    await second.getByRole("button", { name: "保存为资产" }).click();
    await second.getByRole("button", { name: "插入固定版本引用" }).click();
    await second.getByRole("status").filter({ hasText: "已完成" }).waitFor();
    await second.getByRole("button", { name: "移入回收站" }).click();
    await second.getByRole("status").filter({ hasText: "仍被引用" }).waitFor();
    const down = second.waitForEvent("download");
    await second.getByRole("button", { name: "导出", exact: true }).click();
    const proj = JSON.parse(fs.readFileSync(await (await down).path())).project;
    assert.ok(proj.layers.at(-1).objects[0].assetRef.rev);
    await second.getByRole("button", { name: "同步主站来源索引" }).click();
    await second
      .getByRole("status")
      .filter({ hasText: "主站来源索引已同步" })
      .waitFor();
    const seed = Date.now();
    await second.evaluate(async () => {
      const idb = await new Promise((resolve, reject) => {
        const q = indexedDB.open("lihuaji_workbench");
        q.onsuccess = () => resolve(q.result);
        q.onerror = reject;
      });
      await new Promise((resolve, reject) => {
        const tx = idb.transaction("assets", "readwrite"),
          table = tx.objectStore("assets"),
          req = table.openCursor();
        req.onsuccess = () => {
          const base = req.result.value;
          for (let i = 0; i < 10000; i++)
            table.add({
              ...base,
              id: "metadata-" + i,
              name: "容量样本" + i,
              collection: "万元数据",
            });
        };
        tx.oncomplete = resolve;
        tx.onerror = reject;
      });
      idb.close();
    });
    await second.reload();
    await enter(second);
    await second
      .getByLabel("资源集", { exact: false })
      .first()
      .selectOption("万元数据");
    await count(second, 10000);
    console.log(
      "10k metadata insert, reload, index and select ms",
      Date.now() - seed,
    );
    const migrated = await b.newContext();
    await migrated.addInitScript((seed) => {
      if (!sessionStorage.getItem("createdV1")) {
        sessionStorage.setItem("createdV1", "1");
        const req = indexedDB.open("lihuaji_workbench", 10);
        req.onupgradeneeded = () => {
          const t = req.result.createObjectStore("projects", { keyPath: "id" });
          t.createIndex("name", "name");
          t.createIndex("updatedAt", "updatedAt");
          t.add({ ...seed, id: "v1-probe", name: "保留旧版", updatedAt: 1 });
        };
        req.onsuccess = () => req.result.close();
      }
    }, proj);
    const old = await migrated.newPage();
    await old.goto(p.url());
    await enter(old);
    const preserved = await old.evaluate(async () => {
      const db = await new Promise((resolve) => {
        const q = indexedDB.open("lihuaji_workbench");
        q.onsuccess = () => resolve(q.result);
      });
      const result = await new Promise((resolve) => {
        const q = db
          .transaction("projects")
          .objectStore("projects")
          .get("v1-probe");
        q.onsuccess = () => resolve(q.result);
      });
      db.close();
      return result;
    });
    assert.equal(preserved.name, "保留旧版");
    await migrated.close();
    await fresh.close();
    assert.deepEqual(pages, []);
    console.log(
      "Dedup, history, trash, rights, SVG filtering, Chinese search, assistant, backup and clean-context restore passed",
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
