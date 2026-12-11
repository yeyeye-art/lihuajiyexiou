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
  const assert = require("node:assert/strict");
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "msedge",
  });
  try {
    for (const width of [1440, 390]) {
      const page = await browser.newPage({
        viewport: { width, height: 900 },
        reducedMotion: "reduce",
      });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto("http://127.0.0.1:" + server.address().port);
      await page.locator(".lh-board").waitFor();
      const name = await page.locator(".studio-name").innerText();
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      assert.equal(
        await page.evaluate(() => document.activeElement.id),
        "studio-content",
      );
      const modes = page
        .getByRole("navigation", { name: "工作模式" })
        .getByRole("button");
      assert.equal(await modes.count(), 7);
      for (const mode of await modes.all()) {
        await mode.click();
        assert.equal(await mode.getAttribute("aria-current"), "page");
        assert.equal(
          await page.locator(".studio-tools h1").innerText(),
          await mode.getAttribute("aria-label"),
        );
        assert.equal(await page.locator(".studio-name").innerText(), name);
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
      }
      await modes.first().click();
      await page.locator(".lh-board").waitFor();
      await page.getByText("已保存到本机",{exact:true}).waitFor();
      if (width === 1440) {
        const panels = await page
          .locator(".lh-editor > aside")
          .evaluateAll((nodes) => nodes.map((n) => n.offsetWidth));
        assert.ok(
          panels[0] >= 220 &&
            panels[0] <= 280 &&
            panels[1] >= 280 &&
            panels[1] <= 320,
        );
      }
      if (process.env.STUDIO_EVIDENCE) {
        fs.mkdirSync(process.env.STUDIO_EVIDENCE, { recursive: true });
        await page.screenshot({
          path: path.join(process.env.STUDIO_EVIDENCE, width + ".png"),
        });
      }
      assert.deepEqual(errors, []);
      await page.close();
    }
    console.log(
      "Seven modes, project continuity, keyboard skip, widths and phone layout passed.",
    );
  } finally {
    await browser.close();
    server.close();
  }
})().catch((error) => {
  console.error(error);
  server.close();
  process.exitCode = 1;
});
