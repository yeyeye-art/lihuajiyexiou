import { useState, useEffect, useRef } from "react";
import { useProjectStore } from "../store/projectStore";
import { visiblePlans } from "../rendering/adapter/projectPlans";
import { importProject } from "../pro-editor/utils/projectIO";
import { planHash, pack, unpack, json } from "../craft-lab/v5/output.js";
import { jsPDF } from "jspdf";
import { readGlb, uvStats } from "./glb";
import Preview from "./Preview";
import {
  templates,
  createProduct,
  snapshot,
  inside,
  faceCanvas,
  cost,
} from "./design";
import "./product.css";
const uuid = () => crypto.randomUUID();
function download(bytes, name, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([bytes], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function NumberField({ label, value, set, min, max }) {
  return (
    <label>
      {label}
      <input
        type="number"
        step="any"
        defaultValue={value}
        key={value}
        min={min}
        max={max}
        onBlur={(e) => {
          const n = e.target.valueAsNumber;
          if (Number.isFinite(n) && n >= min && n <= max) set(n);
          else e.target.value = value;
        }}
      />
    </label>
  );
}
export default function Product() {
  const store = useProjectStore(),
    project = store.project,
    [template, tpl] = useState(0),
    [active, choose] = useState(""),
    [side, face] = useState("front"),
    [slot, select] = useState(0),
    [view, display] = useState("layout"),
    [size, resolution] = useState(2048),
    [message, say] = useState(""),
    [version, pickVersion] = useState(""),
    [busy, wait] = useState(false);
  const capture = useRef(null),
    [shot, setShot] = useState("主图"),
    [ratio, setRatio] = useState(1),
    [background, setBackground] = useState("transparent");
  const board = useRef(null),
    shelf = project?.products || [],
    p = shelf.find((i) => i.id === active) || shelf[0],
    part = p?.[side],
    index = Math.min(slot, (part?.items.length || 1) - 1),
    item = part?.items[index];
  useEffect(() => {
    let live = true;
    if (p && view === "layout")
      faceCanvas(p, side, 1024, true)
        .then((c) => {
          if (live) board.current?.replaceChildren(c);
        })
        .catch((e) => {
          if (live) say(e.message);
        });
    return () => {
      live = false;
    };
  }, [p, side, view]);
  if (!project) return null;
  function update(fn, label) {
    store.updateProject(
      (current) => ({
        ...current,
        products: (current.products || []).map((q) =>
          q.id === p.id ? fn(q) : q,
        ),
      }),
      label,
    );
  }
  const patch = (fields) => update((q) => ({ ...q, ...fields }), "修改产品");
  const editSide = (fields) => patch({ [side]: { ...part, ...fields } });
  const layout = (fields) =>
    editSide({
      items: part.items.map((m, i) => (i === index ? { ...m, ...fields } : m)),
    });
  async function run(fn) {
    wait(true);
    try {
      await fn();
      say("已完成");
    } catch (e) {
      say(e.message);
    } finally {
      wait(false);
    }
  }
  async function source() {
    const regions = visiblePlans(project),
      hash = await planHash(project, regions),
      s = await snapshot(project, regions, hash);
    if (useProjectStore.getState().project !== project)
      throw Error("工程已变化，请重新读取");
    return s;
  }
  async function add(series) {
    const s = await source(),
      items = (series ? [0, 3, 4, 6] : [template]).map((i) =>
        createProduct(i, s),
      );
    store.updateProject(
      (q) => ({ ...q, products: [...(q.products || []), ...items] }),
      "建立产品",
    );
    choose(items[0].id);
  }
  function checkpoint(q) {
    const { versions, ...state } = q;
    return [...versions, { id: uuid(), date: new Date().toISOString(), state }];
  }
  async function exportBundle() {
    const files = {
      "project.lhdesign": json({
        format: "lihuaji-embroidery",
        formatVersion: "1.0.0",
        project,
      }),
      "product.json": json(p),
      "bom.json": json({
        items: p.bom,
        total: cost(p),
        currency: "CNY",
        type: "estimate",
      }),
    };
    const csv = (v) => {
      const s = String(v ?? "");
      return (
        '"' +
        (/^[\s]*[=@+-]/.test(s) ? "'" : "") +
        s.replaceAll('"', '""') +
        '"'
      );
    };
    files["bom.csv"] = new TextEncoder().encode(
      "\ufeff" +
        [
          ["项目", "数量或工时", "单价或时薪", "估算小计"],
          ...p.bom.map((r) => [r.name, r.qty, r.price, r.qty * r.price]),
        ]
          .map((row) => row.map(csv).join(","))
          .join("\r\n"),
    );
    const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
    for (const [j, s] of ["front", "back"].entries()) {
      const c = await faceCanvas(p, s, size),
        img = c.toDataURL("image/png");
      files[s + ".png"] = new Uint8Array(
        await (await fetch(img)).arrayBuffer(),
      );
      const marked = await faceCanvas(p, s, 1024, true),
        map = marked.toDataURL();
      const cols = Math.ceil(p.w / 190),
        rows = Math.ceil(p.h / 267);
      for (let y = 0; y < rows; y++)
        for (let x = 0; x < cols; x++) {
          if (j || x || y) pdf.addPage();
          pdf.saveGraphicsState();
          pdf.rect(10, 10, 190, 267, null);
          pdf.clip();
          pdf.discardPath();
          pdf.addImage(map, "PNG", 10 - x * 190, 10 - y * 267, p.w, p.h);
          pdf.restoreGraphicsState();
          pdf.setFontSize(9);
          pdf.text(
            s +
              " | " +
              p.w +
              " x " +
              p.h +
              " mm | " +
              (x + 1) +
              "/" +
              cols +
              " , " +
              (y + 1) +
              "/" +
              rows,
            10,
            284,
          );
          pdf.line(10, 290, 110, 290);
          pdf.text("100 mm", 115, 291);
        }
    }
    if (capture.current && view === "model") {
      files["product-photo.png"] = new Uint8Array(
        await (await fetch(capture.current())).arrayBuffer(),
      );
    }
    const sheet = document.createElement("canvas");
    sheet.width = 1200;
    sheet.height = 1600;
    const ctx = sheet.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 1200, 1600);
    ctx.fillStyle = "#253e32";
    ctx.font = "44px sans-serif";
    ctx.fillText(p.name + " · 数字产品打样", 50, 85);
    const image = await faceCanvas(p, "front", 800);
    const scale = Math.min(1000 / image.width, 720 / image.height);
    ctx.drawImage(image, 70, 140, image.width * scale, image.height * scale);
    ctx.font = "30px sans-serif";
    const lines = [
      "面片 " + p.w + " × " + p.h + " mm，厚度 " + p.depth + " mm",
      "底布 " + p.material + "，预留边缘 " + p.margin + " mm",
      "源作品 " + p.source.name,
      "固定源计划 " + p.source.digest.slice(0, 24),
      "源纹样表面线长 " + (p.source.length / 1000).toFixed(2) + " m",
      "估算成本 " + (cost(p)?.toFixed(2) ?? "待录入") + " 元",
      "打印选择实际大小，实测定位图上的 100 mm 标线。",
    ];
    lines.forEach((line, i) => ctx.fillText(line, 70, 950 + i * 62, 1060));
    const report = new jsPDF();
    report.addImage(sheet.toDataURL(), "PNG", 0, 0, 210, 280);
    files["specification.pdf"] = new Uint8Array(report.output("arraybuffer"));
    files["placement.pdf"] = new Uint8Array(pdf.output("arraybuffer"));
    const views = new jsPDF({ orientation: "landscape" });
    views.setFontSize(12);
    views.text("Digital product / dimensioned panel views (mm)", 12, 14);
    for (const [i, s] of ["front", "back"].entries()) {
      const c = await faceCanvas(p, s, 768),
        k = Math.min(90 / p.w, 130 / p.h),
        w = p.w * k,
        h = p.h * k,
        x = 12 + i * 104;
      views.addImage(c.toDataURL(), "PNG", x, 30, w, h);
      views.text(s + " " + p.w + " x " + p.h + " mm", x, 40 + h);
    }
    views.setFillColor(p.edge);
    const k = Math.min(48 / p.depth, 130 / p.h);
    views.rect(225, 30, p.depth * k, p.h * k, "F");
    views.text("Side: " + p.depth + " mm", 221, 40 + p.h * k);
    files["views.pdf"] = new Uint8Array(views.output("arraybuffer"));
    download(await pack(files), p.name + "-数字打样.zip", "application/zip");
  }
  const warn = part?.items.filter((i) => !inside(p, i)).length || 0;
  return (
    <section className="product-lab">
      <h2>文创设计与数字打样</h2>
      <div className="product-tools">
        <label>
          产品模板
          <select value={template} onChange={(e) => tpl(+e.target.value)}>
            {templates.map((t, i) => (
              <option value={i} key={t[0]}>
                {t[0]}
              </option>
            ))}
          </select>
        </label>
        <button disabled={busy} onClick={() => run(() => add(false))}>
          从当前针迹创建产品
        </button>
        <button disabled={busy} onClick={() => run(() => add(true))}>
          创建四件系列
        </button>
        <label>
          恢复设计包
          <input
            type="file"
            accept=".zip"
            onChange={(e) => {
              const file = e.target.files[0];
              e.target.value = "";
              if (file)
                run(async () => {
                  if (file.size > 67108864) throw Error("文件超过64 MB");
                  const next = await importProject(
                    await unpack(new Uint8Array(await file.arrayBuffer())),
                  );
                  if (useProjectStore.getState().project !== project)
                    throw Error("工程已变化，请重新导入");
                  if (!Array.isArray(next.products) || !next.products.length)
                    throw Error("作品包中缺少产品");
                  store.updateProject(() => next, "恢复文创工程");
                  choose(next.products[0].id);
                });
            }}
          />
        </label>
      </div>
      <p role="status">{message}</p>
      {!p ? (
        <p>请导入含区域针迹的工程，或先在工艺设计中保存区域计划。</p>
      ) : (
        <div className="product-columns">
          <div>
            <label>
              系列产品
              <select
                value={p.id}
                onChange={(e) => {
                  choose(e.target.value);
                  select(0);
                  pickVersion("");
                }}
              >
                {shelf.map((q, i) => (
                  <option value={q.id} key={q.id}>
                    {i + 1} · {q.name}
                  </option>
                ))}
              </select>
            </label>
            <p>
              源作品 {p.source.name} · {p.source.digest.slice(0, 12)}
            </p>
            <button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const s = await source();
                  if (s.digest === p.source.digest)
                    throw Error("已使用当前工艺版本");
                  update(
                    (q) => ({ ...q, source: s, versions: checkpoint(q) }),
                    "更新源版本",
                  );
                })
              }
            >
              保留旧版并更新源针迹
            </button>
            <p>
              <button onClick={() => display("layout")}>二维定位</button>
              <button onClick={() => display("model")}>三维打样</button>
            </p>
            {view === "model" ? (
              <>
                <Preview
                  product={p}
                  side={side}
                  capture={capture}
                  size={size}
                  ratio={ratio}
                  shot={shot}
                  background={background}
                />
                <label>
                  视角
                  <select
                    value={shot}
                    onChange={(e) => setShot(e.target.value)}
                  >
                    {["主图", "侧面", "特写"].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <label>
                  摄影比例
                  <select
                    value={ratio}
                    onChange={(e) => setRatio(+e.target.value)}
                  >
                    {[
                      [1, "1:1"],
                      [0.75, "3:4"],
                      [0.8, "4:5"],
                      [16 / 9, "16:9"],
                    ].map(([v, t]) => (
                      <option value={v} key={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  背景
                  <select
                    value={background}
                    onChange={(e) => setBackground(e.target.value)}
                  >
                    <option value="transparent">透明</option>
                    <option value="#ede8dc">绢白</option>
                    <option value="#294337">墨绿</option>
                    <option value="studio">新中式展台</option>
                    <option value="gallery">展厅陈列</option>
                  </select>
                </label>
                <button
                  onClick={() =>
                    run(async () => {
                      const url = capture.current?.();
                      if (!url) throw Error("三维摄影尚未就绪");
                      download(
                        await (await fetch(url)).blob(),
                        p.name + "-数字产品效果图.png",
                        "image/png",
                      );
                    })
                  }
                >
                  导出数字产品效果图
                </button>
              </>
            ) : (
              <div className="product-preview" ref={board} />
            )}
            <p>
              {warn
                ? warn + " 处纹样外框超出可绣边界"
                : "纹样外框位于可绣范围内"}
            </p>
          </div>
          <div>
            <label>
              产品名称
              <input
                value={p.name}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </label>
            {[
              ["w", "面片宽 mm"],
              ["h", "面片高 mm"],
              ["depth", "厚度 mm"],
              ["margin", "预留边缘 mm"],
            ].map(([k, label]) => (
              <NumberField
                key={k}
                label={label}
                value={p[k]}
                min={
                  k === "margin" || k === "depth"
                    ? 1
                    : Math.max(20, p.margin * 2 + 1)
                }
                max={k === "margin" ? Math.min(p.w, p.h) / 2 - 1 : 1000}
                set={(v) => patch({ [k]: v })}
              />
            ))}
            <label>
              产品面
              <select
                aria-label="产品面"
                value={side}
                onChange={(e) => {
                  face(e.target.value);
                  select(0);
                }}
              >
                <option value="front">正面</option>
                <option value="back">背面</option>
              </select>
            </label>
            <label>
              底布
              <input
                type="color"
                value={part.color}
                onChange={(e) => editSide({ color: e.target.value })}
              />
            </label>
            <label>
              包边及框色
              <input
                type="color"
                value={p.edge}
                onChange={(e) => patch({ edge: e.target.value })}
              />
            </label>
            <label>
              材质
              <select
                value={p.material}
                onChange={(e) => patch({ material: e.target.value })}
              >
                {["棉麻", "丝缎", "帆布"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <button
              onClick={() => {
                editSide({
                  items: [
                    ...part.items,
                    { x: 0, y: 0, scale: 0.4, angle: 0, mirror: false },
                  ],
                });
                select(part.items.length);
              }}
            >
              添加纹样
            </button>
            {item && (
              <>
                <label>
                  纹样实例
                  <select
                    value={index}
                    onChange={(e) => select(+e.target.value)}
                  >
                    {part.items.map((_, i) => (
                      <option key={i} value={i}>
                        纹样 {i + 1}
                      </option>
                    ))}
                  </select>
                </label>
                {[
                  ["x", "水平偏移 mm", -1000, 1000],
                  ["y", "垂直偏移 mm", -1000, 1000],
                  ["scale", "缩放", 0.05, 3],
                  ["angle", "旋转角", -180, 180],
                ].map(([k, l, min, max]) => (
                  <NumberField
                    key={k}
                    label={l}
                    min={min}
                    max={max}
                    value={item[k]}
                    set={(v) => layout({ [k]: v })}
                  />
                ))}
                <button onClick={() => layout({ mirror: !item.mirror })}>
                  镜像
                </button>
                <button onClick={() => layout({ x: 0, y: 0 })}>居中</button>
                <button
                  onClick={() =>
                    editSide({
                      items: [-0.27, 0, 0.27].map((t) => ({
                        ...item,
                        x: p.w * t,
                        y: 0,
                        scale: 0.2,
                      })),
                    })
                  }
                >
                  三联重复布局
                </button>
                <button
                  onClick={() =>
                    editSide({
                      items: part.items.filter((_, i) => i !== index),
                    })
                  }
                >
                  移除纹样
                </button>
              </>
            )}
            <button
              onClick={() => {
                const copy = {
                  ...structuredClone(p),
                  id: uuid(),
                  name: p.name + " · 副本",
                  versions: [],
                  feedback: [],
                };
                store.updateProject(
                  (q) => ({ ...q, products: [...q.products, copy] }),
                  "复制产品模板",
                );
                choose(copy.id);
              }}
            >
              另存为设计模板
            </button>
            <button
              onClick={() =>
                store.updateProject(
                  (q) => ({
                    ...q,
                    products: q.products.map((v) => ({
                      ...v,
                      edge: p.edge,
                      material: p.material,
                      front: { ...v.front, color: p.front.color },
                      back: { ...v.back, color: p.back.color },
                    })),
                  }),
                  "统一系列配色",
                )
              }
            >
              统一系列配色
            </button>
            <button
              onClick={() =>
                run(async () => {
                  const c = document.createElement("canvas");
                  c.width = 1800;
                  c.height = Math.ceil(shelf.length / 3) * 640;
                  if (c.height > 8192) throw Error("单板最多 36 件产品");
                  const ctx = c.getContext("2d");
                  ctx.fillStyle = "#f8f5ef";
                  ctx.fillRect(0, 0, c.width, c.height);
                  for (const [i, q] of shelf.entries()) {
                    const img = await faceCanvas(q, "front", 500),
                      x = (i % 3) * 600,
                      y = Math.floor(i / 3) * 640;
                    ctx.drawImage(
                      img,
                      x + (600 - img.width) / 2,
                      y + (530 - img.height) / 2,
                    );
                    ctx.fillStyle = "#294337";
                    ctx.font = "28px sans-serif";
                    ctx.fillText(q.name + " · 数字面片", x + 35, y + 585, 525);
                  }
                  download(
                    await (await fetch(c.toDataURL())).blob(),
                    "系列展示板.png",
                    "image/png",
                  );
                })
              }
            >
              导出系列展示板
            </button>
            <details>
              <summary>材料与成本估算</summary>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = e.currentTarget;
                  patch({
                    bom: [...p.bom, Object.fromEntries(new FormData(f))],
                  });
                  f.reset();
                }}
              >
                <label>
                  项目
                  <input name="name" list="product-materials" required />
                </label>
                <datalist id="product-materials">
                  {(project.craftLab?.materials || []).map((m) => (
                    <option key={m.id} value={m.name}>
                      {m.note}
                    </option>
                  ))}
                </datalist>
                <label>
                  数量或工时
                  <input type="number" name="qty" min="0" step="any" required />
                </label>
                <label>
                  单价或时薪（元）
                  <input
                    type="number"
                    name="price"
                    min="0"
                    step="any"
                    required
                  />
                </label>
                <button>添加成本项</button>
              </form>
              {p.bom.map((l, i) => (
                <p key={i}>
                  {l.name} · {l.qty} × {l.price}{" "}
                  <button
                    onClick={() =>
                      patch({ bom: p.bom.filter((_, j) => i !== j) })
                    }
                  >
                    移除
                  </button>
                </p>
              ))}
              <NumberField
                label="目标毛利率 %"
                min={0}
                max={99}
                value={p.rate ?? 0}
                set={(v) => patch({ rate: v })}
              />
              <p>
                测算售价{" "}
                {cost(p) !== null && p.rate != null
                  ? (cost(p) / (1 - p.rate / 100)).toFixed(2)
                  : "待录入"}{" "}
                元
              </p>
              <p>估算合计 {cost(p)?.toFixed(2) ?? "待录入"} 元</p>
            </details>
            <details>
              <summary>版本与制作反馈</summary>
              <button
                onClick={() =>
                  update(
                    (q) => ({ ...q, versions: checkpoint(q) }),
                    "保存产品版本",
                  )
                }
              >
                保存版本
              </button>
              <select
                value={version}
                onChange={(e) => pickVersion(e.target.value)}
              >
                <option value="">选择历史版本</option>
                {p.versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.date}
                  </option>
                ))}
              </select>
              <button
                disabled={!p.versions.some((v) => v.id === version)}
                onClick={() =>
                  update(
                    (q) => ({
                      ...q.versions.find((v) => v.id === version).state,
                      versions: checkpoint(q),
                    }),
                    "恢复产品版本",
                  )
                }
              >
                恢复所选版本
              </button>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = e.currentTarget,
                    data = Object.fromEntries(new FormData(f));
                  run(async () => {
                    const file = data.photo;
                    delete data.photo;
                    if (file?.size) {
                      if (file.size > 12000000) throw Error("照片超过12 MB");
                      const img = await createImageBitmap(file),
                        k = Math.min(1, 1200 / Math.max(img.width, img.height)),
                        c = document.createElement("canvas");
                      c.width = Math.max(1, Math.round(img.width * k));
                      c.height = Math.max(1, Math.round(img.height * k));
                      c.getContext("2d").drawImage(
                        img,
                        0,
                        0,
                        c.width,
                        c.height,
                      );
                      img.close();
                      data.photo = c.toDataURL("image/jpeg", 0.88);
                    }
                    if (useProjectStore.getState().project !== project)
                      throw Error("工程已变化，请重试");
                    patch({
                      feedback: [
                        ...p.feedback,
                        {
                          ...data,
                          date: new Date().toISOString(),
                          source: p.source.digest,
                        },
                      ],
                    });
                    f.reset();
                  });
                }}
              >
                <label>
                  制作人
                  <input name="author" required />
                </label>
                <label>
                  打样照片
                  <input type="file" name="photo" accept="image/*" />
                </label>
                <label>
                  反馈
                  <textarea name="note" required />
                </label>
                <button>记录反馈</button>
              </form>
              {p.feedback.map((r, i) => (
                <p key={i}>
                  {r.author} · {r.note}
                  {r.photo && (
                    <img width="100" src={r.photo} alt="打样记录照片" />
                  )}
                </p>
              ))}
            </details>
            <details>
              <summary>本地 GLB 模型</summary>
              <input
                aria-label="导入本地 GLB"
                type="file"
                accept=".glb"
                onChange={(e) => {
                  const file = e.target.files[0];
                  if (file)
                    run(async () => {
                      const scene = await readGlb(file),
                        parts = [],
                        metrics = [];
                      scene.traverse((o) => {
                        if (o.isMesh) {
                          metrics.push(uvStats(o));
                          parts.push(o.name || "部件 " + (parts.length + 1));
                          o.geometry.dispose();
                          for (const m of Array.isArray(o.material)
                            ? o.material
                            : [o.material])
                            m.dispose();
                        }
                      });
                      const data = await new Promise((resolve, reject) => {
                        const reader = new FileReader();
                        reader.onload = () => resolve(reader.result);
                        reader.onerror = reject;
                        reader.readAsDataURL(
                          new Blob([file], { type: "model/gltf-binary" }),
                        );
                      });
                      patch({
                        model: data,
                        modelPart: 0,
                        modelParts: parts,
                        uvMetrics: metrics,
                      });
                      display("model");
                    });
                }}
              />
              {p.model && (
                <>
                  <p>
                    UV 超界面 {p.uvMetrics?.[p.modelPart]?.invalid} · 退化面{" "}
                    {p.uvMetrics?.[p.modelPart]?.degenerate} · 面积倍率范围比{" "}
                    {p.uvMetrics?.[p.modelPart]?.ratio?.toFixed(2)}
                  </p>
                  <select
                    aria-label="UV 贴图部件"
                    value={p.modelPart}
                    onChange={(e) => patch({ modelPart: +e.target.value })}
                  >
                    {p.modelParts.map((n, i) => (
                      <option value={i} key={i}>
                        {n}
                      </option>
                    ))}
                  </select>
                  <button onClick={() => patch({ model: null })}>
                    恢复模板模型
                  </button>
                </>
              )}
            </details>
            <label>
              面片导出长边
              <select
                value={size}
                onChange={(e) => resolution(+e.target.value)}
              >
                {[1024, 2048, 4096].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <button disabled={busy} onClick={() => run(exportBundle)}>
              导出数字打样包
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
