import {
  createBlankProject,
  importProject,
} from "../pro-editor/utils/projectIO";
import { readMaterial } from "../pro-editor/utils/material";
import { prepare, savePrepared, originals } from "./store";
const wrap = (p) => ({
  format: "lihuaji-embroidery",
  formatVersion: "1.0.0",
  project: p,
});
export async function capture(project, selection, kind) {
  let value;
  if (kind === "组件") {
    const ids = new Set(selection),
      objects = project.layers
        .filter((l) => l.visible)
        .flatMap((l) => l.objects.filter((o) => ids.has(o.id)));
    if (!objects.length) throw Error("先在工作台选择一个或多个对象");
    const fragment = createBlankProject("组件");
    fragment.fabric = project.fabric;
    fragment.settings = project.settings;
    fragment.layers[0].objects = objects.map(({ assetRef, ...o }) => o);
    fragment.threads = project.threads.filter((t) =>
      objects.some((o) => o.stitch?.threadId === t.id),
    );
    value = wrap(fragment);
  } else if (kind === "配色材质")
    value = {
      color: project.fabric.color,
      weave: project.fabric.weave,
      threads: project.threads,
    };
  else if (kind === "工艺预设") {
    const region = project.stitchPlans?.[selection[0]]?.region;
    if (!region) throw Error("请选择有针迹计划的区域");
    value = {
      type: region.stitchType,
      direction: region.directionDeg,
      density: region.spacingMm,
    };
  } else if (kind === "产品模板") {
    if (!project.products?.length) throw Error("当前工程暂无文创产品");
    const fragment = createBlankProject("产品模板");
    fragment.products = project.products;
    value = wrap(fragment);
  } else value = wrap(project);
  const prepared = await prepare(
    new File([JSON.stringify(value)], project.name + "-" + kind + ".json"),
    kind,
  );
  if (kind === "工程")
    prepared.row.deps = [
      ...new Set(
        project.layers.flatMap((l) =>
          l.objects.flatMap((o) => (o.assetRef ? [o.assetRef.id] : [])),
        ),
      ),
    ];
  return (await savePrepared([prepared]))[0];
}
export async function reuse(row, p, selection, linked) {
  const original = await originals.get(row.hash);
  if (!original) throw Error("原件缺失");
  const blob = original.blob;
  if (row.kind === "图片" || row.kind === "矢量") {
    const head = new Uint8Array(await blob.slice(0, 12).arrayBuffer()),
      mime =
        row.kind === "矢量"
          ? "image/svg+xml"
          : head[0] === 137
            ? "image/png"
            : head[0] === 255
              ? "image/jpeg"
              : "image/webp";
    const layer = await readMaterial(
      new File([blob], row.name, { type: mime }),
    );
    layer.order = p.layers.length;
    if (linked)
      layer.objects = layer.objects.map((o) => ({
        ...o,
        assetRef: { id: row.id, rev: row.rev, hash: row.hash },
      }));
    return { ...p, layers: [...p.layers, layer] };
  }
  if (row.kind === "工程") return importProject(blob);
  if (row.kind === "组件" || row.kind === "产品模板") {
    const fragment = await importProject(blob);
    if (row.kind === "产品模板")
      return {
        ...p,
        products: [
          ...(p.products || []),
          ...(fragment.products || []).map((q) => ({
            ...q,
            id: crypto.randomUUID(),
            versions: [],
          })),
        ],
      };
    const id = crypto.randomUUID(),
      remap = new Map(fragment.threads.map((t) => [t.id, crypto.randomUUID()]));
    return {
      ...p,
      threads: [
        ...p.threads,
        ...fragment.threads.map((t) => ({ ...t, id: remap.get(t.id) })),
      ],
      layers: [
        ...p.layers,
        {
          ...fragment.layers[0],
          name: row.name,
          id,
          order: p.layers.length,
          objects: fragment.layers.flatMap((l) =>
            l.objects.map((o) => ({
              ...o,
              id: crypto.randomUUID(),
              stitch: {
                ...o.stitch,
                threadId: remap.get(o.stitch.threadId) || "",
              },
              ...(linked
                ? { assetRef: { id: row.id, rev: row.rev, hash: row.hash } }
                : {}),
            })),
          ),
        },
      ],
    };
  }
  const v = JSON.parse(await blob.text());
  if (row.kind === "配色材质") {
    if (
      !/^#[\da-f]{6}$/i.test(v.color) ||
      typeof v.weave !== "string" ||
      !Array.isArray(v.threads)
    )
      throw Error("无效配色");
    return {
      ...p,
      fabric: { ...p.fabric, color: v.color, weave: v.weave },
      threads: [
        ...p.threads,
        ...v.threads.filter(
          (t) =>
            typeof t.hexColor === "string" &&
            !p.threads.some((k) => k.id === t.id),
        ),
      ],
    };
  }
  if (row.kind === "工艺预设") {
    if (
      !selection.length ||
      !["straight", "tao", "gun"].includes(v.type) ||
      !Number.isFinite(v.direction) ||
      !(v.density > 0 && v.density <= 20)
    )
      throw Error("缺少可用目标或参数无效");
    const plans = { ...p.stitchPlans };
    const layers = p.layers.map((l) =>
      !l.visible || l.locked
        ? l
        : {
            ...l,
            objects: l.objects.map((o) => {
              if (!selection.includes(o.id)) return o;
              delete plans[o.id];
              return {
                ...o,
                stitch: { ...o.stitch, type: v.type, density: v.density },
                assetStitchPreset: v,
              };
            }),
          },
    );
    return { ...p, layers, stitchPlans: plans };
  }
  throw Error("该类型支持查看及导出原件");
}
