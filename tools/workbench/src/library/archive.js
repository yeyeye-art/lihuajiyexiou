import { zipSync, unzipSync, strToU8, strFromU8 } from "fflate";
import { db } from "../db/database";
import {
  assets,
  originals,
  revisions,
  folders,
  sha,
  kinds,
  rights,
} from "./store";
const limit = 96 * 1024 * 1024;
const digest = /^[a-f0-9]{64}$/;
function valid(r) {
  return (
    r &&
    typeof r.id === "string" &&
    typeof r.name === "string" &&
    kinds.includes(r.kind) &&
    digest.test(r.hash) &&
    Number.isSafeInteger(r.rev) &&
    r.rev > 0 &&
    Number.isSafeInteger(r.size) &&
    r.size >= 0 &&
    rights.includes(r.rights) &&
    ["author", "source", "license", "collection", "origin"].every(
      (k) => typeof r[k] === "string",
    ) &&
    ["tags", "deps"].every(
      (k) => Array.isArray(r[k]) && r[k].every((x) => typeof x === "string"),
    ) &&
    (!r.refs ||
      (Array.isArray(r.refs) &&
        r.refs.every(
          (x) =>
            x &&
            typeof x.id === "string" &&
            Number.isSafeInteger(x.rev) &&
            digest.test(x.hash),
        ))) &&
    (!r.thumb ||
      /^data:image\/(?:webp|png);base64,[A-Za-z0-9+/=]+$/.test(r.thumb)) &&
    (!r.feature ||
      (Array.isArray(r.feature) &&
        r.feature.length === 48 &&
        r.feature.every((x) => Number.isInteger(x) && x >= 0 && x <= 255)))
  );
}
export async function bundle(selected, mode) {
  const snapshot = await db.transaction(
    "r",
    assets,
    revisions,
    folders,
    async () => ({
      all: await assets.toArray(),
      history: await revisions.toArray(),
      folders: mode === "backup" ? await folders.toArray() : [],
    }),
  );
  const all = snapshot.all,
    ids = new Set(mode === "backup" ? all.map((r) => r.id) : selected);
  for (const id of ids) {
    const row = all.find((r) => r.id === id);
    if (!row) throw Error("依赖资产缺失");
    for (const dep of row.deps) ids.add(dep);
  }
  const rows = all.filter((r) => ids.has(r.id)),
    history = mode === "backup" ? snapshot.history : [...rows];
  const versions = new Map(
    snapshot.history.map((r) => [r.id + ":" + r.rev, r]),
  );
  for (const r of history)
    for (const ref of r.refs || []) {
      const pinned = versions.get(ref.id + ":" + ref.rev);
      if (!pinned || pinned.hash !== ref.hash) throw Error("引用原件版本缺失");
      if (!history.some((v) => v.id === pinned.id && v.rev === pinned.rev))
        history.push(pinned);
    }
  if (
    mode === "share" &&
    history.some(
      (r) =>
        r.deleted ||
        r.rights !== "允许再分发" ||
        !r.license.trim() ||
        !r.source.trim(),
    )
  )
    throw Error("分享包要求每项资产及依赖均填写来源、许可并允许再分发");
  const manifest = {
    format: "lihuaji-assets",
    version: 1,
    mode,
    rows,
    history,
    folders: snapshot.folders,
  };
  const files = { "manifest.json": strToU8(JSON.stringify(manifest)) };
  let total = files["manifest.json"].length;
  for (const hash of new Set(history.map((r) => r.hash))) {
    const item = await originals.get(hash);
    if (!item) throw Error("原始文件缺失");
    if ((total += item.blob.size) > limit) throw Error("包超过 96 MB");
    const bytes = new Uint8Array(await item.blob.arrayBuffer());
    if ((await sha(bytes)) !== hash) throw Error("原文件校验失败");
    files["files/" + hash] = bytes;
  }
  const result = zipSync(files, { level: 0 });
  if (result.length > limit) throw Error("包超过 96 MB");
  return result;
}
export async function restore(file) {
  if (file.size > limit) throw Error("包超过 96 MB");
  let total = 0;
  const seen = new Set(),
    files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: (f) => {
        if (
          seen.has(f.name) ||
          seen.size >= 20001 ||
          f.compression !== 0 ||
          f.size !== f.originalSize ||
          (total += f.size) > limit ||
          !(f.name === "manifest.json" || /^files\/[a-f0-9]{64}$/.test(f.name))
        )
          throw Error("不支持的资产包条目");
        seen.add(f.name);
        return true;
      },
    });
  const m = JSON.parse(strFromU8(files["manifest.json"]));
  if (
    m.format !== "lihuaji-assets" ||
    m.version !== 1 ||
    !Array.isArray(m.rows) ||
    !Array.isArray(m.history) ||
    !Array.isArray(m.folders) ||
    !m.rows.every(valid) ||
    !m.history.every(valid)
  )
    throw Error("资产包清单无效");
  const ids = new Set(m.rows.map((r) => r.id)),
    keys = new Map(m.history.map((r) => [JSON.stringify([r.id, r.rev]), r]));
  if (
    ids.size !== m.rows.length ||
    keys.size !== m.history.length ||
    m.history.some((r) => !ids.has(r.id)) ||
    m.rows.some(
      (r) =>
        JSON.stringify(r) !==
          JSON.stringify(keys.get(JSON.stringify([r.id, r.rev]))) ||
        r.deps.some((id) => !ids.has(id)),
    )
  )
    throw Error("版本或引用不完整");
  for (const hash of new Set(m.history.map((r) => r.hash)))
    if (!files["files/" + hash] || (await sha(files["files/" + hash])) !== hash)
      throw Error("资产哈希校验失败");
  if (
    m.history.some((r) => files["files/" + r.hash].length !== r.size) ||
    m.folders.some(
      (f) =>
        !f ||
        typeof f.id !== "string" ||
        typeof f.name !== "string" ||
        !f.filter ||
        typeof f.filter !== "object",
    )
  )
    throw Error("清单尺寸或筛选条件无效");
  await db.transaction(
    "rw",
    assets,
    originals,
    revisions,
    folders,
    async () => {
      for (const r of m.rows) {
        const old = await assets.get(r.id);
        if (old && JSON.stringify(old) !== JSON.stringify(r))
          throw Error("本机已有不同版本的同 ID 资产，请在空库恢复");
        await assets.put(r);
      }
      for (const r of m.history) {
        const old = await revisions.get([r.id, r.rev]);
        if (old && JSON.stringify(old) !== JSON.stringify(r))
          throw Error("历史版本冲突");
        await revisions.put(r);
        if (!(await originals.get(r.hash)))
          await originals.add({
            hash: r.hash,
            blob: new Blob([files["files/" + r.hash]]),
          });
      }
      for (const f of m.folders) {
        const old = await folders.get(f.id);
        if (old && JSON.stringify(old) !== JSON.stringify(f))
          throw Error("动态文件夹冲突");
        await folders.put(f);
      }
    },
  );
  return m.rows.length;
}
