import React, { useState, useEffect, useMemo } from "react";
import { liveQuery } from "dexie";
import { useProjectStore } from "../store/projectStore";
import { db } from "../db/database";
import {
  assets,
  originals,
  revisions,
  folders,
  prepare,
  savePrepared,
  visual,
  edit,
  trash,
  makeIndex,
  search,
  kinds,
  rights,
  sha,
} from "./store";
import { capture, reuse } from "./components";
import { bundle, restore } from "./archive";
import "./library.css";
function download(data, name) {
  const url = URL.createObjectURL(
    data instanceof Blob ? data : new Blob([data]),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function observe(query, set, error) {
  const sub = liveQuery(query).subscribe({
    next: set,
    error: (e) => error(e.message),
  });
  return () => sub.unsubscribe();
}
export default function Library() {
  const store = useProjectStore(),
    p = store.project,
    [rows, setRows] = useState([]),
    [saved, setSaved] = useState([]),
    [filter, setFilter] = useState({}),
    [selection, select] = useState([]),
    [message, say] = useState(""),
    [busy, wait] = useState(false),
    [page, turn] = useState(0),
    [history, setHistory] = useState([]),
    [version, setVersion] = useState(""),
    [captureKind, setKind] = useState("工程");
  useEffect(() => observe(() => assets.toArray(), setRows, say), []);
  useEffect(() => observe(() => folders.toArray(), setSaved, say), []);
  const index = useMemo(() => makeIndex(rows), [rows]),
    results = useMemo(() => search(rows, index, filter), [rows, index, filter]),
    active = rows.find((r) => r.id === selection[0]),
    chosen = history.find((r) => r.rev === +version);
  useEffect(() => {
    setVersion("");
    setHistory([]);
    if (active)
      return observe(
        () => revisions.where("id").equals(active.id).toArray(),
        setHistory,
        say,
      );
  }, [active?.id, active?.rev]);
  function filters(next) {
    setFilter(next);
    turn(0);
    select([]);
  }
  async function run(fn) {
    wait(true);
    try {
      say((await fn()) || "已完成");
    } catch (e) {
      say(e.message);
    } finally {
      wait(false);
    }
  }
  async function imports(list) {
    const ids = [],
      errors = [];
    for (let i = 0; i < list.length; i += 40) {
      const chunk = [];
      for (const file of list.slice(i, i + 40)) {
        try {
          chunk.push(await prepare(file));
        } catch (e) {
          errors.push(file.name + " · " + e.message);
        }
      }
      ids.push(...(await savePrepared(chunk)));
    }
    return (
      "已处理 " +
      ids.length +
      " 个文件，批内独立资产 " +
      new Set(ids).size +
      " 项" +
      (errors.length
        ? "；跳过 " + errors.length + " 项：" + errors.slice(0, 3).join("、")
        : "")
    );
  }
  function fileInput(label, accept, multiple, fn) {
    return (
      <label>
        {label}
        <input
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={busy}
          onChange={(e) => {
            const files = Array.from(e.target.files);
            e.target.value = "";
            if (files.length) run(() => fn(files));
          }}
        />
      </label>
    );
  }
  async function insert(linked) {
    const next = await reuse(active, p, store.selectedObjectIds, linked);
    if (useProjectStore.getState().project !== p)
      throw Error("工程已更改，请重试");
    store.updateProject(() => next, "使用资产 " + active.name);
  }
  async function check() {
    let bytes = 0;
    for (const o of await originals.toArray()) {
      bytes += o.blob.size;
      if ((await sha(await o.blob.arrayBuffer())) !== o.hash)
        throw Error("原件校验失败 " + o.hash);
    }
    for (const r of await revisions.toArray())
      if (!(await originals.get(r.hash))) throw Error("版本原件缺失");
    const storage = await navigator.storage?.estimate?.();
    return (
      "原件校验通过 · " +
      bytes +
      " 字节 · 浏览器配额 " +
      (storage?.quota ?? "未知")
    );
  }
  const last = Math.max(0, Math.ceil(results.length / 48) - 1),
    offset = Math.min(page, last) * 48;
  return (
    <main className="asset-library">
      <h2>数字资产中心</h2>
      <fieldset disabled={busy}>
        <legend>入库与迁移</legend>
        <button
          onClick={() =>
            run(async () => (await import("./catalog")).migrateReferences())
          }
        >
          同步主站来源索引
        </button>
        {fileInput(
          "批量导入文件",
          ".png,.jpg,.jpeg,.webp,.svg,.json,.lhdesign,.pdf,.glb",
          true,
          imports,
        )}
        <label>
          当前工程入库类型
          <select value={captureKind} onChange={(e) => setKind(e.target.value)}>
            {["工程", "组件", "工艺预设", "配色材质", "产品模板"].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <button
          onClick={() =>
            run(async () => {
              const id = await capture(p, store.selectedObjectIds, captureKind);
              select([id]);
            })
          }
        >
          保存为资产
        </button>
        <button
          onClick={() =>
            run(async () =>
              download(await bundle([], "backup"), "本机资产库-私用备份.zip"),
            )
          }
        >
          备份全库
        </button>
        {fileInput(
          "恢复资产包",
          ".zip",
          false,
          async ([file]) => "已恢复 " + (await restore(file)) + " 项资产",
        )}
        <button onClick={() => run(check)}>检查容量与完整性</button>
      </fieldset>
      <p role="status">{message}</p>
      <div className="asset-grid">
        <section>
          <h3>查找资产</h3>
          <label>
            搜索资产
            <input
              value={filter.q || ""}
              onChange={(e) => filters({ ...filter, q: e.target.value })}
            />
          </label>
          {[
            ["kind", "类型", kinds],
            ["rights", "授权范围", rights],
            [
              "collection",
              "资源集",
              [...new Set(rows.map((r) => r.collection).filter(Boolean))],
            ],
            [
              "tag",
              "标签",
              [
                ...new Set(
                  rows.flatMap((r) =>
                    r.tags.flatMap((t) =>
                      t.split("/").map((_, i) =>
                        t
                          .split("/")
                          .slice(0, i + 1)
                          .join("/"),
                      ),
                    ),
                  ),
                ),
              ],
            ],
          ].map(([key, label, opts]) => (
            <label key={key}>
              {label}
              <select
                value={filter[key] || ""}
                onChange={(e) => filters({ ...filter, [key]: e.target.value })}
              >
                <option value="">全部</option>
                {opts.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          ))}
          <label>
            <input
              type="checkbox"
              checked={!!filter.favorites}
              onChange={(e) =>
                filters({ ...filter, favorites: e.target.checked })
              }
            />
            仅收藏
          </label>
          <label>
            <input
              type="checkbox"
              checked={!!filter.deleted}
              onChange={(e) =>
                filters({ ...filter, deleted: e.target.checked })
              }
            />
            回收站
          </label>
          <label>
            排序
            <select
              value={filter.sort || "updated"}
              onChange={(e) => filters({ ...filter, sort: e.target.value })}
            >
              <option value="updated">最近修改</option>
              <option value="name">名称</option>
            </select>
          </label>
          {fileInput("以图搜图", "image/*", false, async ([f]) => {
            if (f.size > 32000000) throw Error("文件过大");
            filters({ ...filter, similar: (await visual(f)).feature });
          })}
          <button onClick={() => filters({})}>清除条件</button>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const name = new FormData(e.currentTarget).get("name");
              run(async () => {
                await folders.add({ id: crypto.randomUUID(), name, filter });
              });
            }}
          >
            <input aria-label="动态文件夹名称" name="name" required />
            <button>保存动态文件夹</button>
          </form>
          {saved.map((f) => (
            <button key={f.id} onClick={() => filters(f.filter)}>
              {f.name}
            </button>
          ))}
          <p>{results.length} 项资产</p>
          <button onClick={() => select(results.map((r) => r.id))}>
            选中全部结果
          </button>
          <button onClick={() => select([])}>取消选择</button>
          <div className="asset-cards">
            {results.slice(offset, offset + 48).map((r) => (
              <label key={r.id}>
                <input
                  type="checkbox"
                  checked={selection.includes(r.id)}
                  onChange={(e) =>
                    select(
                      e.target.checked
                        ? [r.id, ...selection]
                        : selection.filter((i) => i !== r.id),
                    )
                  }
                />
                {r.thumb && <img src={r.thumb} alt="" />}
                <strong>{r.name}</strong>
                <small>
                  {r.kind} · {r.rights} · v{r.rev}
                </small>
              </label>
            ))}
          </div>
          <button disabled={!offset} onClick={() => turn(page - 1)}>
            上一页
          </button>
          {Math.min(page, last) + 1}/{last + 1}
          <button disabled={page >= last} onClick={() => turn(page + 1)}>
            下一页
          </button>
        </section>
        {active && (
          <section key={active.id}>
            <h3>资产详情 · 已选 {selection.length} 项</h3>
            <p>
              {active.name} · {active.size} 字节 ·{" "}
              {new Date(active.created).toLocaleDateString()}
            </p>
            <code>{active.id}</code>
            <p>SHA-256 {active.hash}</p>
            <p>
              依赖 {active.deps.join("、") || "无"} · 被引用{" "}
              {rows
                .filter((r) => r.deps.includes(active.id) && !r.deleted)
                .map((r) => r.name)
                .join("、") || "无"}
            </p>
            <button
              disabled={!active.feature}
              onClick={() =>
                filters({ ...filter, q: "", similar: active.feature })
              }
            >
              查找相似纹样与配色
            </button>
            <p>颜色建议 {active.suggestion || "暂无"}</p>
            <fieldset disabled={busy}>
              <button
                onClick={() =>
                  run(() =>
                    edit(selection, () => ({ favorite: !active.favorite })),
                  )
                }
              >
                {active.favorite ? "取消收藏" : "加入收藏"}
              </button>
              <button
                onClick={() =>
                  run(() =>
                    active.deleted
                      ? edit(selection, () => ({ deleted: false }))
                      : trash(selection, p),
                  )
                }
              >
                {active.deleted ? "从回收站恢复" : "移入回收站"}
              </button>
              {!active.deleted && (
                <>
                  <button onClick={() => run(() => insert(false))}>
                    作为独立副本使用
                  </button>
                  {["组件", "图片", "矢量"].includes(active.kind) && (
                    <button onClick={() => run(() => insert(true))}>
                      插入固定版本引用
                    </button>
                  )}
                </>
              )}
              <button
                onClick={() =>
                  run(async () =>
                    download(
                      (await originals.get(active.hash)).blob,
                      active.name,
                    ),
                  )
                }
              >
                下载原件
              </button>
              <button
                onClick={() =>
                  run(async () =>
                    download(
                      await bundle(selection, "share"),
                      "已授权资产.zip",
                    ),
                  )
                }
              >
                导出授权分享包
              </button>
              <button
                onClick={() =>
                  run(async () =>
                    download(
                      await bundle(selection, "private"),
                      "所选资产-私用迁移.zip",
                    ),
                  )
                }
              >
                迁移所选资产
              </button>
              <button
                onClick={() =>
                  download(
                    new Blob([
                      JSON.stringify(
                        rows
                          .filter((r) => selection.includes(r.id))
                          .map(
                            ({
                              id,
                              name,
                              author,
                              created,
                              source,
                              license,
                              rights,
                              hash,
                            }) => ({
                              id,
                              name,
                              author,
                              created,
                              source,
                              license,
                              rights,
                              hash,
                            }),
                          ),
                        null,
                        2,
                      ),
                    ]),
                    "资产授权清单.json",
                  )
                }
              >
                导出授权清单
              </button>
              <form
                key={active.rev + "-" + selection.length}
                onSubmit={(e) => {
                  e.preventDefault();
                  const values = Object.fromEntries(
                      new FormData(e.currentTarget),
                    ),
                    batch = selection.length > 1;
                  run(() =>
                    edit(selection, (r) => {
                      const changes = {};
                      for (const [k, v] of Object.entries(values)) {
                        if (batch && !v.trim()) continue;
                        changes[k] =
                          k === "tags"
                            ? v
                                .split(/[,，]/)
                                .map((t) => t.trim())
                                .filter(Boolean)
                            : v.trim();
                      }
                      if (!changes.name && !batch) throw Error("名称不能为空");
                      if (batch && changes.name)
                        changes.name += "-" + r.id.slice(0, 8);
                      return changes;
                    }),
                  );
                }}
              >
                {[
                  ["name", "资产名称"],
                  ["tags", "标签（分层用 /）"],
                  ["collection", "资源集名称"],
                  ["author", "作者"],
                  ["source", "出处"],
                  ["license", "许可及用途"],
                  ["creationDate", "创作日期"],
                ].map(([k, l]) => (
                  <label key={k}>
                    {l}
                    <input
                      name={k}
                      defaultValue={
                        selection.length > 1
                          ? ""
                          : k === "tags"
                            ? active.tags.join(",")
                            : active[k] || ""
                      }
                    />
                  </label>
                ))}
                {[
                  ["rights", "使用范围", rights],
                  ["origin", "来源类别", ["待核实", "原创", "外部资料"]],
                ].map(([k, l, options]) => (
                  <label key={k}>
                    {l}
                    <select
                      name={k}
                      defaultValue={selection.length > 1 ? "" : active[k]}
                    >
                      {selection.length > 1 && (
                        <option value="">保留原值</option>
                      )}
                      {options.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                ))}
                <button>保存元数据</button>
              </form>
              {fileInput("更新原件并保留旧版", "", false, async ([file]) => {
                const fresh = await prepare(file);
                if (fresh.row.kind !== active.kind)
                  throw Error("新原件类型不同");
                await db.transaction(
                  "rw",
                  assets,
                  originals,
                  revisions,
                  async () => {
                    const latest = await assets.get(active.id);
                    if (latest.rev !== active.rev) throw Error("资产已改变");
                    await originals.put({ hash: fresh.row.hash, blob: file });
                    await edit([active.id], () => ({
                      hash: fresh.row.hash,
                      size: file.size,
                      deps: fresh.row.deps,
                      refs: fresh.row.refs,
                      thumb: fresh.row.thumb,
                      feature: fresh.row.feature,
                      suggestion: fresh.row.suggestion,
                    }));
                  },
                );
              })}
              <button onClick={() => run(() => edit(selection, () => ({})))}>
                创建快照
              </button>
              <label>
                历史版本
                <select
                  value={version}
                  onChange={(e) => setVersion(e.target.value)}
                >
                  <option value="">选择版本</option>
                  {history.map((r) => (
                    <option key={r.rev} value={r.rev}>
                      v{r.rev}
                    </option>
                  ))}
                </select>
              </label>
              {chosen && (
                <>
                  <p>
                    变化字段{" "}
                    {Object.keys(active)
                      .filter(
                        (k) =>
                          !["updated", "rev", "thumb", "feature"].includes(k) &&
                          JSON.stringify(active[k]) !==
                            JSON.stringify(chosen[k]),
                      )
                      .join("、") || "无"}
                  </p>
                  <button
                    onClick={() =>
                      run(() =>
                        edit([active.id], () => ({
                          ...chosen,
                          deleted: active.deleted,
                        })),
                      )
                    }
                  >
                    恢复为新版本
                  </button>
                  <button
                    onClick={() =>
                      run(async () => {
                        const copy = {
                          ...chosen,
                          id: crypto.randomUUID(),
                          name: chosen.name + " 副本",
                          rev: 1,
                          created: Date.now(),
                          updated: Date.now(),
                          deleted: false,
                        };
                        await db.transaction(
                          "rw",
                          assets,
                          revisions,
                          async () => {
                            await assets.add(copy);
                            await revisions.add(copy);
                          },
                        );
                        select([copy.id]);
                      })
                    }
                  >
                    历史版本另存
                  </button>
                </>
              )}
            </fieldset>
          </section>
        )}
      </div>
    </main>
  );
}
