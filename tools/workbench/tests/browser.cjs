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
  const b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "msedge" });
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
    await p.getByRole("button", { name: "小梨工艺助手" }).click();
    const panel = p.getByRole("complementary", { name: "小梨工艺助手" });
    const input = panel.getByLabel("工艺问题");
    async function ask(text) {
      await input.fill(text);
      await panel.getByRole("button", { name: "分析", exact: true }).click();
    }
    await ask("分析当前作品");
    await panel.getByText(/5 个有效计划/).waitFor();
    await ask("介绍套针");
    await panel.locator("a").first().waitFor();
    await ask("改为青绿配色");
    await panel.getByText("请明确选择一个可编辑的描摹区域").waitFor();
    const selector = panel.getByLabel("作用区域");
    await selector.selectOption({ index: 1 });
    await ask("比较方案");
    assert.equal(
      await panel.getByRole("button", { name: "确认应用" }).count(),
      3,
    );
    await selector.selectOption({ index: 2 });
    assert.equal(
      await panel.getByRole("button", { name: "确认应用" }).count(),
      0,
    );
    async function project() {
      const pending = p.waitForEvent("download");
      await p.getByRole("button", { name: "导出", exact: true }).click();
      const dl = await pending;
      return JSON.parse(fs.readFileSync(await dl.path(), "utf8")).project;
    }
    const before = await project();
    await ask("推荐花瓣针法");
    const proposed = await project();
    assert.deepEqual(
      { ...before, updatedAt: 0 },
      { ...proposed, updatedAt: 0 },
    );
    await panel.getByRole("button", { name: "确认应用" }).first().click();
    const changed = await project();
    const id = await selector.inputValue();
    for (const key of Object.keys(before.stitchPlans))
      if (key !== id)
        assert.deepEqual(before.stitchPlans[key], changed.stitchPlans[key]);
    assert.notDeepEqual(before.stitchPlans[id], changed.stitchPlans[id]);
    await p.getByRole("button", { name: /撤销/ }).first().click();
    const reverted = await project();
    assert.deepEqual(before.stitchPlans, reverted.stitchPlans);
    await ask("检查针迹问题");
    assert.ok((await panel.getByRole("status").innerText()).length);
    await ask("查询上次试绣");
    await panel.getByText("暂无试绣档案。").waitFor();
    const pdf = p.waitForEvent("download");
    await ask("生成工艺说明书");
    assert.ok((await pdf).suggestedFilename().endsWith(".pdf"));
    await ask("火星月岩针");
    await panel.getByText(/资料不足/).waitFor();
    await ask("改为叶脉方向");
    await panel.getByRole("button", { name: "确认应用" }).first().click();
    const leaf = (await project()).stitchPlans[id].region;
    assert.equal(leaf.directionModel.type, "leaf");
    assert.ok(new Set(leaf.stitchSegments.map(s=>s.directionDeg)).size>=2);assert.ok(leaf.directionModel.points.length>=2);
    await panel.getByText("手动丝理引导线",{exact:true}).click()
    const diagram=panel.locator("details").filter({hasText:"手动丝理引导线"}).locator("svg")
    for(const [x,y] of [[140,30],[165,55],[195,35]])await diagram.click({position:{x,y}})
    await ask("改为叶脉方向");await panel.getByRole("button",{name:"确认应用"}).first().click()
    assert.equal((await project()).stitchPlans[id].region.directionModel.points.length,3)
    await panel.getByText("手动丝理引导线",{exact:true}).click()
    await ask("创建试绣任务");
    await panel.getByRole("button", { name: "确认应用" }).click();
    await ask("查询上次试绣");
    await panel.getByText(/待试绣 · 请记录/).waitFor();
    await ask("改为青绿配色");
    await panel.getByRole("button", { name: "确认应用" }).first().click();
    const painted = await project();
    assert.equal(
      painted.layers.flatMap((l) => l.objects).find((o) => o.id === id)
        .fillColor,
      "#C8D6C9",
    );
    await ask("比较方案");
    await p.getByRole("button", { name: /撤销/ }).first().click();
    assert.ok(
      await panel
        .getByRole("button", { name: "确认应用" })
        .first()
        .isDisabled(),
    );
    assert.ok(
      requests.every(
        (url) =>
          url.startsWith("http://127.0.0.1:") ||
          url.startsWith("blob:") ||
          url.startsWith("data:"),
      ),
    );
    await panel.getByText("可选本机语言模型", { exact: true }).click();
    await p.evaluate(() =>
      Object.defineProperty(navigator, "gpu", {
        value: undefined,
        configurable: true,
      }),
    );
    await panel.getByRole("button", { name: "下载并启用" }).click();
    await panel.getByText(/本机无法启用 WebGPU/).waitFor();
    await ask("分析当前作品");
    await panel.getByText(/5 个有效计划/).waitFor();
    await ask("推荐花瓣针法");
    if (process.env.SCREENSHOT)
      await p.screenshot({ path: process.env.SCREENSHOT });
    // Inject a bounded out-of-region endpoint into an imported fixture.
    const damaged=structuredClone(before)
    Object.assign(damaged.stitchPlans[id].region.stitchSegments[0],{endMm:{x:-10,y:-10}})
    await p.locator('input[accept*=lhdesign]').setInputFiles({name:'diagnostic.lhdesign',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'lihuaji-embroidery',formatVersion:'1.0.0',project:damaged}))})
    await selector.selectOption(id)
    await ask('检查针迹问题')
    await panel.getByRole('status').filter({hasText:/越出|穿越/}).waitFor()
    await ask('修复越界针迹')
    await panel.getByRole('button',{name:'确认应用'}).first().click()
    await ask('检查针迹问题')
    await panel.getByRole('status').filter({hasText:'通过已实现的几何检查'}).waitFor()
    const repaired=(await project()).stitchPlans[id].region
    const original=damaged.stitchPlans[id].region.stitchSegments
    const retained=new Map(repaired.stitchSegments.map(s=>[s.id,s]))
    for(const segment of original.slice(1)){
      const kept=retained.get(segment.id);assert.ok(kept);assert.deepEqual(kept.startMm,segment.startMm);assert.deepEqual(kept.endMm,segment.endMm)
    }
    const scoped=await project(),locked=scoped.layers.find(l=>l.objects.some(o=>o.trace&&o.pathData))
    locked.locked=true
    await p.locator('input[accept*=lhdesign]').setInputFiles({name:'scope.lhdesign',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'lihuaji-embroidery',formatVersion:'1.0.0',project:scoped}))})
    await ask("设计整图配色")
    if(scoped.layers.some(l=>!l.locked&&l.visible&&l.objects.some(o=>o.trace&&o.pathData))){
      assert.equal(await panel.getByRole('button',{name:'确认应用'}).count(),3)
      await panel.getByRole('button',{name:'确认应用'}).first().click()
      assert.deepEqual((await project()).layers.find(l=>l.id===locked.id),locked)
    }else{await panel.getByText("请先生成描摹区域").waitFor()}
    await p.locator('input[accept*=lhdesign]').setInputFiles({name:'palette.lhdesign',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'lihuaji-embroidery',formatVersion:'1.0.0',project:before}))})
    await ask("设计整图配色");assert.equal(await panel.getByRole('button',{name:'确认应用'}).count(),3);await panel.getByRole('button',{name:'确认应用'}).first().click()
    const colored=await project();assert.ok(colored.layers.some((l,i)=>l.objects.some((o,j)=>o.fillColor!==before.layers[i].objects[j].fillColor)))
    await selector.selectOption(id)
    await ask("创建试绣任务");await panel.getByRole("button",{name:"确认应用"}).click()
    await panel.getByRole("button",{name:"收起"}).click();await p.getByRole("button",{name:"工艺实验室",exact:true}).click()
    const data=await p.evaluate(()=>{const c=document.createElement("canvas");c.width=c.height=80;const ctx=c.getContext("2d");ctx.fillStyle="#228844";ctx.fillRect(0,0,80,80);return c.toDataURL().split(",")[1]})
    await p.getByLabel("试绣照片").setInputFiles({name:"synthetic.png",mimeType:"image/png",buffer:Buffer.from(data,"base64")})
    const img=p.getByAltText("点击试绣照片取色");await img.waitFor();await p.getByRole("button",{name:"四角透视校正"}).click()
    for(const [x,y] of [[4,5],[74,4],[73,75],[5,73]])await img.click({position:{x,y}})
    await p.getByRole("button",{name:"恢复原照片"}).waitFor()
    await img.click({position:{x:30,y:30}});const measurement=p.locator("form").filter({has:p.getByRole("button",{name:"保存照片与校准记录"})})
    await measurement.locator("[name=previousSpacing]").fill("1.5");await measurement.locator("[name=nextSpacing]").fill("1.2");await measurement.locator("[name=author]").fill("自动化测试");await measurement.locator("[name=note]").fill("合成色块流程测试")
    await measurement.getByRole("button").click()
    const reviewed=p.locator("form").filter({has:p.getByRole("button",{name:"保存人工复核"})})
    await reviewed.locator("[name=author]").fill("自动化测试");await reviewed.locator("[name=note]").fill("仅验收软件流程");await reviewed.getByRole("button").click()
    const archive=(await project()).craftLab
    assert.equal(archive.observations.at(-1).control.length,4);assert.ok(archive.observations.at(-1).original.startsWith("data:image/jpeg"));assert.ok(Number.isFinite(archive.observations.at(-1).delta00))
    assert.equal(archive.measurementReviews.at(-1).decision,"需要复测")
    assert.deepEqual(pages, []);
    console.log(
      "Browser checks passed: read, source, scope, three computed candidates, no pre-confirmation write, isolated update, undo, diagnosis, empty archive, PDF, unknown request",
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







