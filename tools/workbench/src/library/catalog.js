import records from "../xiaoli/records.json";
import motifs from "../xiaoli/motifs.json";
import colors from "./brand-colors.json";
import { prepare, savePrepared } from "./store";
export async function migrateReferences() {
  const catalog = [...records, ...motifs].map((r) => ({
    id: r.id,
    name: r.title,
    links: r.sources.map((s) => s.url),
    sourceIds: r.sources.map((s) => s.id),
    license: "原始资料逐项核对",
    kind: "文化资料",
  }));
  for (const c of colors) catalog.push({ ...c, kind: "配色材质" });
  for (let i = 0; i < catalog.length; i += 30) {
    const batch = await Promise.all(
      catalog.slice(i, i + 30).map(async (r) => {
        const payload =
          r.kind === "配色材质"
            ? { color: r.hex, weave: "silk", threads: [], reference: r }
            : r;
        const item = await prepare(
          new File([JSON.stringify(payload)], r.name),
          r.kind,
        );
        Object.assign(item.row, {
          source: r.links.join(" "),
          origin: "外部资料",
          license: r.license,
          rights: "仅内部使用",
          collection: "主站来源索引 v1",
          tags: ["主站/" + r.kind],
          originalId: r.id,
        });
        return item;
      }),
    );
    await savePrepared(batch);
  }
  return "主站来源索引已同步 · " + catalog.length + " 项";
}
