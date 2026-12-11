import { db } from "../db/database";
import { validProject } from "../pro-editor/utils/validate";
import MiniSearch from "minisearch";
export const assets = db.table("assets"),
  originals = db.table("originals"),
  revisions = db.table("revisions"),
  folders = db.table("folders");
export const sha = async (bytes) =>
  Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
export const kinds = [
  "图片",
  "矢量",
  "工程",
  "组件",
  "工艺预设",
  "配色材质",
  "产品模板",
  "文化资料",
  "数据",
  "模型",
  "文档",
];
export const rights = ["待核实", "仅内部使用", "允许再分发"];
function svgCheck(xml) {
  const root = new DOMParser().parseFromString(
    xml,
    "image/svg+xml",
  ).documentElement;
  const allowed = new Set(
    "svg g path rect circle ellipse line polyline polygon title desc defs linearGradient radialGradient stop clipPath".split(
      " ",
    ),
  );
  if (root.localName !== "svg" || /<!DOCTYPE|<\?xml-stylesheet/i.test(xml))
    throw Error("仅支持静态 SVG");
  for (const el of [root, ...root.querySelectorAll("*")]) {
    if (
      el.namespaceURI !== "http://www.w3.org/2000/svg" ||
      !allowed.has(el.localName)
    )
      throw Error("SVG 含不支持的元素");
    for (const a of el.attributes)
      if (
        /^on|href|style|^base$/i.test(a.localName) ||
        (/url\s*\(/i.test(a.value) && !/^url\(#[\w.-]+\)$/.test(a.value))
      )
        throw Error("SVG 含外部或活动内容");
  }
}
export async function visual(blob) {
  const img = await createImageBitmap(blob);
  try {
    const c = document.createElement("canvas"),
      s = Math.min(1, 160 / Math.max(img.width, img.height));
    c.width = Math.max(1, Math.round(img.width * s));
    c.height = Math.max(1, Math.round(img.height * s));
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const thumb = c.toDataURL("image/webp", 0.72);
    const small = document.createElement("canvas");
    small.width = small.height = 4;
    const cx = small.getContext("2d");
    cx.drawImage(c, 0, 0, 4, 4);
    const feature = Array.from(cx.getImageData(0, 0, 4, 4).data).filter(
      (_, i) => i % 4 !== 3,
    );
    const avg = [0, 1, 2].map(
      (k) => feature.reduce((a, x, i) => a + (i % 3 === k ? x : 0), 0) / 16,
    );
    const color =
      Math.max(...avg) - Math.min(...avg) < 25
        ? avg[0] > 190
          ? "浅色"
          : avg[0] < 80
            ? "深色"
            : "灰色"
        : ["红色", "绿色", "蓝色"][avg.indexOf(Math.max(...avg))];
    return { thumb, feature, suggestion: color };
  } finally {
    img.close();
  }
}
export async function prepare(file, kind) {
  if (!file.size || file.size > 32 * 1024 * 1024)
    throw Error("文件须在 1 字节至 32 MB 内");
  const bytes = await file.arrayBuffer(),
    head = new Uint8Array(bytes, 0, Math.min(12, bytes.byteLength)),
    magic = String.fromCharCode(...head);
  let extra = {},
    parsed;
  if (!kind) {
    if (
      (head[0] === 137 && magic.slice(1, 4) === "PNG") ||
      (head[0] === 255 && head[1] === 216) ||
      (magic.startsWith("RIFF") && magic.endsWith("WEBP"))
    )
      kind = "图片";
    else if (magic.startsWith("glTF")) kind = "模型";
    else if (magic.startsWith("%PDF-")) kind = "文档";
    else if (/\.svg$/i.test(file.name)) {
      svgCheck(await file.text());
      kind = "矢量";
    } else {
      parsed = JSON.parse(await file.text());
      kind = parsed?.format === "lihuaji-embroidery" ? "工程" : "数据";
    }
  }
  if (kind === "工程") {
    parsed ??= JSON.parse(await file.text());
    if (parsed.formatVersion !== "1.0.0" || !validProject(parsed.project))
      throw Error("工程格式无效");
  }
  if (kind === "图片") extra = await visual(file);
  if (kind === "矢量") {
    const image = new Image(),
      url = URL.createObjectURL(new Blob([bytes], { type: "image/svg+xml" }));
    try {
      image.src = url;
      await image.decode();
      const c = document.createElement("canvas");
      c.width = 160;
      c.height = Math.max(
        1,
        Math.min(
          160,
          Math.round((160 * image.height) / Math.max(1, image.width)),
        ),
      );
      c.getContext("2d").drawImage(image, 0, 0, c.width, c.height);
      extra = await visual(await new Promise((resolve) => c.toBlob(resolve)));
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const refs =
    parsed?.format === "lihuaji-embroidery"
      ? parsed.project.layers.flatMap((l) =>
          l.objects.flatMap((o) => (o.assetRef ? [o.assetRef] : [])),
        )
      : [];
  const hash = await sha(bytes),
    now = Date.now();
  return {
    row: {
      id: crypto.randomUUID(),
      name: file.name,
      kind,
      hash,
      size: file.size,
      created: now,
      updated: now,
      rev: 1,
      tags: [],
      collection: "",
      author: "",
      source: "",
      origin: "待核实",
      license: "",
      rights: "待核实",
      favorite: false,
      deleted: false,
      refs,
      deps: [...new Set(refs.map((ref) => ref.id))],
      ...extra,
    },
    blob: file,
  };
}
export async function savePrepared(items) {
  return db.transaction("rw", assets, originals, revisions, async () => {
    const ids = [];
    for (const { row, blob } of items) {
      const match = await assets
        .where("hash")
        .equals(row.hash)
        .filter((r) => !r.deleted && r.kind === row.kind)
        .first();
      if (match) {
        ids.push(match.id);
        continue;
      }
      if (row.refs?.length)
        for (const ref of row.refs) {
          const source = await revisions.get([ref.id, ref.rev]);
          if (!source || source.hash !== ref.hash)
            throw Error("缺少引用版本，请先恢复原资产包");
        }
      if (!(await originals.get(row.hash)))
        await originals.add({ hash: row.hash, blob });
      await assets.add(row);
      await revisions.add(row);
      ids.push(row.id);
    }
    return ids;
  });
}
export async function edit(ids, change) {
  return db.transaction("rw", assets, revisions, async () => {
    for (const id of ids) {
      const old = await assets.get(id);
      if (!old) throw Error("资产不存在");
      const next = {
        ...old,
        ...change(old),
        id,
        rev: old.rev + 1,
        updated: Date.now(),
      };
      await assets.put(next);
      await revisions.add(next);
    }
  });
}
export async function trash(ids, project) {
  await db.transaction("rw", assets, revisions, db.projects, async () => {
    const all = await assets.toArray(),
      projects = await db.projects.toArray();
    for (const id of ids)
      if (
        all.some(
          (r) => !r.deleted && !ids.includes(r.id) && r.deps.includes(id),
        ) ||
        [project, ...projects].some((p) =>
          p?.layers?.some((l) => l.objects.some((o) => o.assetRef?.id === id)),
        )
      )
        throw Error("资产仍被引用，请先解除引用");
    await edit(ids, () => ({ deleted: true }));
  });
}
export function makeIndex(rows) {
  const tokens = (s) =>
    Array.from(
      new Set(s.toLowerCase().match(/[a-z0-9]+|[\u3400-\u9fff]/g) || []),
    );
  const index = new MiniSearch({ fields: ["name", "terms"], tokenize: tokens });
  index.addAll(
    rows.map((r) => ({
      id: r.id,
      name: r.name,
      terms: [...r.tags, r.collection, r.suggestion, r.author, r.source, r.kind]
        .filter(Boolean)
        .join(" "),
    })),
  );
  return index;
}
export function search(
  rows,
  index,
  {
    q = "",
    kind = "",
    rights: permission = "",
    collection = "",
    tag = "",
    favorites = false,
    deleted = false,
    similar = null,
    sort = "updated",
  } = {},
) {
  const normalized = q
    .replace(/(?:帮我|查找|寻找|搜索|找出|素材|一张|一些|为主|色调|的)/g, "")
    .replace(/青绿|绿色系|偏绿/g, "绿色")
    .replace(/暖红|偏红/g, "红色")
    .trim();
  const hits = normalized
    ? new Map(
        index
          .search(normalized, { prefix: true, fuzzy: 0.2 })
          .map((h) => [h.id, h.score]),
      )
    : null;
  const dist = (r) =>
    r.feature.reduce((s, v, i) => s + (v - similar[i]) ** 2, 0);
  return rows
    .filter(
      (r) =>
        !!r.deleted === deleted &&
        (!hits || hits.has(r.id)) &&
        (!kind || r.kind === kind) &&
        (!permission || r.rights === permission) &&
        (!collection || r.collection === collection) &&
        (!tag || r.tags.some((t) => t === tag || t.startsWith(tag + "/"))) &&
        (!favorites || r.favorite) &&
        (!similar || r.feature?.length === similar.length),
    )
    .sort((a, b) =>
      similar
        ? dist(a) - dist(b)
        : hits
          ? hits.get(b.id) - hits.get(a.id)
          : sort === "name"
            ? a.name.localeCompare(b.name, "zh")
            : b.updated - a.updated,
    );
}
export async function localSearch(q) {
  const rows = await assets.toArray();
  return search(rows, makeIndex(rows), { q }).slice(0, 8);
}
