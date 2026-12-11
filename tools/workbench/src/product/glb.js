import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
export async function readGlb(file) {
  if (!file || file.size > 4 * 1024 * 1024)
    throw Error("请使用 4 MB 以内的无贴图静态 GLB");
  const bytes = await file.arrayBuffer(),
    v = new DataView(bytes);
  if (
    bytes.byteLength < 24 ||
    v.getUint32(0, true) !== 0x46546c67 ||
    v.getUint32(4, true) !== 2 ||
    v.getUint32(8, true) !== bytes.byteLength ||
    v.getUint32(16, true) !== 0x4e4f534a
  )
    throw Error("无效的 GLB 2.0 文件");
  const doc = JSON.parse(
    new TextDecoder().decode(new Uint8Array(bytes, 20, v.getUint32(12, true))),
  );
  if (
    doc.buffers?.length !== 1 ||
    doc.buffers[0].uri ||
    doc.images?.length ||
    doc.extensionsUsed?.length ||
    doc.animations?.length ||
    doc.skins?.length ||
    doc.nodes?.length > 128 ||
    doc.accessors?.some(
      (a) =>
        !Number.isSafeInteger(a.count) ||
        a.count < 0 ||
        a.count > 300000 ||
        a.sparse,
    ) ||
    !doc.meshes?.length ||
    doc.meshes.length > 32
  )
    throw Error("支持自包含、无外部资源的静态 UV 网格");
  if (
    !doc.meshes.every((m) =>
      m.primitives.every(
        (g) =>
          g.attributes.TEXCOORD_0 !== undefined &&
          g.attributes.POSITION !== undefined &&
          (g.mode === undefined || g.mode === 4),
      ),
    )
  )
    throw Error("每个网格均需三角面及 TEXCOORD_0");
  const parents = new Set();
  for (const n of doc.nodes || [])
    for (const c of n.children || []) {
      if (!Number.isInteger(c) || !doc.nodes[c] || parents.has(c))
        throw Error("无效模型层级");
      parents.add(c);
    }
  const visited = new Set();
  function visit(i, path) {
    if (path.has(i)) throw Error("模型层级存在循环");
    if (visited.has(i)) return;
    visited.add(i);
    for (const c of doc.nodes[i].children || [])
      visit(c, new Set([...path, i]));
  }
  doc.nodes?.forEach((_, i) => visit(i, new Set()));
  const model = await new GLTFLoader().parseAsync(bytes, "");
  return model.scene;
}
export async function modelFromData(data) {
  if (
    typeof data !== "string" ||
    !data.startsWith("data:model/gltf-binary;base64,") ||
    data.length > 5600000
  )
    throw Error("无效本地模型");
  return readGlb(await (await fetch(data)).blob());
}
export function uvStats(mesh) {
  const g = mesh.geometry,
    uv = g.attributes.uv,
    pos = g.attributes.position,
    ids = g.index,
    count = ids?.count ?? pos.count;
  let invalid = 0,
    degenerate = 0,
    min = Infinity,
    max = 0;
  const vertex = (i) => (ids ? ids.getX(i) : i);
  for (let i = 0; i + 2 < count; i += 3) {
    const a = vertex(i),
      b = vertex(i + 1),
      c = vertex(i + 2);
    if (
      [a, b, c].some(
        (j) =>
          ![uv.getX(j), uv.getY(j)].every(
            (t) => Number.isFinite(t) && t >= 0 && t <= 1,
          ),
      )
    )
      invalid++;
    const area = Math.abs(
      (uv.getX(b) - uv.getX(a)) * (uv.getY(c) - uv.getY(a)) -
        (uv.getX(c) - uv.getX(a)) * (uv.getY(b) - uv.getY(a)),
    );
    if (area < 1e-9) {
      degenerate++;
      continue;
    }
    const sub = (j, k) => [
        pos.getX(j) - pos.getX(k),
        pos.getY(j) - pos.getY(k),
        pos.getZ(j) - pos.getZ(k),
      ],
      u = sub(b, a),
      v = sub(c, a);
    const density =
      Math.hypot(
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0],
      ) / area;
    if (density > 0) {
      min = Math.min(min, density);
      max = Math.max(max, density);
    }
  }
  return { invalid, degenerate, ratio: Number.isFinite(min) ? max / min : 0 };
}
