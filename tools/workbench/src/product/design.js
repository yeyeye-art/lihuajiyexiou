export const templates = [
  ["圆形团扇", "fan", 200, 200, 8, true],
  ["椭圆团扇", "fan", 180, 240, 8, true],
  ["圆形挂画", "art", 300, 300, 22, true],
  ["矩形挂画", "art", 300, 400, 25, false],
  ["方形抱枕", "pillow", 450, 450, 120, false],
  ["矩形抱枕", "pillow", 300, 500, 100, false],
  ["手提包", "bag", 300, 250, 100, false],
  ["刺绣手拿包", "clutch", 240, 150, 40, false],
];
export function createProduct(index, source) {
  const [name, kind, w, h, depth, oval] = templates[index],
    face = () => ({
      color: "#eee6d5",
      items: [{ x: 0, y: 0, scale: 0.55, angle: 0, mirror: false }],
    });
  return {
    id: crypto.randomUUID(),
    name,
    kind,
    w,
    h,
    depth,
    oval,
    source,
    front: face(),
    back: { ...face(), items: [] },
    edge: "#805e42",
    margin: 8,
    material: "棉麻",
    bom: [],
    feedback: [],
    versions: [],
  };
}
export async function snapshot(p, regions, digest) {
  if (!regions.length) throw Error("请先在工艺设计中保存区域针迹计划");
  const points = regions.flatMap((r) =>
    r.stitchSegments
      .filter((s) => s.kind === "surface")
      .flatMap((s) => [s.startMm, s.endMm]),
  );
  if (!points.length) throw Error("当前工程缺少有效表面针段");
  const b = points.reduce(
    (v, q) => [
      Math.min(v[0], q.x),
      Math.min(v[1], q.y),
      Math.max(v[2], q.x),
      Math.max(v[3], q.y),
    ],
    [Infinity, Infinity, -Infinity, -Infinity],
  );
  const w = Math.max(1, b[2] - b[0] + 1),
    h = Math.max(1, b[3] - b[1] + 1),
    scale = 1024 / Math.max(w, h);
  const c = document.createElement("canvas");
  c.width = Math.ceil(w * scale);
  c.height = Math.ceil(h * scale);
  const ctx = c.getContext("2d");
  ctx.scale(scale, scale);
  ctx.translate(0.5 - b[0], 0.5 - b[1]);
  ctx.lineWidth = 0.35;
  ctx.lineCap = "round";
  let length = 0;
  for (const r of regions) {
    ctx.strokeStyle = r.color;
    ctx.beginPath();
    for (const s of r.stitchSegments)
      if (s.kind === "surface") {
        ctx.moveTo(s.startMm.x, s.startMm.y);
        ctx.lineTo(s.endMm.x, s.endMm.y);
        length += s.lengthMm;
      }
    ctx.stroke();
  }
  return {
    id: p.id,
    name: p.name,
    digest,
    w,
    h,
    length,
    image: c.toDataURL("image/png"),
  };
}
export function corners(product, item) {
  const { w, h, source } = product,
    k = Math.min(w / source.w, h / source.h) * item.scale,
    a = (item.angle * Math.PI) / 180;
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([sx, sy]) => {
    const x = (sx * source.w * k) / 2,
      y = (sy * source.h * k) / 2;
    return [
      item.x + x * Math.cos(a) - y * Math.sin(a),
      item.y + x * Math.sin(a) + y * Math.cos(a),
    ];
  });
}
export function inside(p, item) {
  const a = p.w / 2 - p.margin,
    b = p.h / 2 - p.margin;
  return (
    a > 0 &&
    b > 0 &&
    corners(p, item).every(([x, y]) =>
      p.oval
        ? (x / a) ** 2 + (y / b) ** 2 <= 1
        : Math.abs(x) <= a && Math.abs(y) <= b,
    )
  );
}
export async function faceCanvas(
  p,
  side,
  size = 1024,
  guides = false,
  heightMap = false,
) {
  const img = new Image();
  if (!/^data:image\/png;base64,/.test(p.source.image))
    throw Error("不支持的本地纹样图像");
  img.src = p.source.image;
  await img.decode();
  const c = document.createElement("canvas"),
    k = size / Math.max(p.w, p.h);
  c.width = Math.max(1, Math.round(p.w * k));
  c.height = Math.max(1, Math.round(p.h * k));
  const ctx = c.getContext("2d");
  ctx.scale(c.width / p.w, c.height / p.h);
  ctx.translate(p.w / 2, p.h / 2);
  function path(m) {
    ctx.beginPath();
    if (p.oval) ctx.ellipse(0, 0, p.w / 2 - m, p.h / 2 - m, 0, 0, 2 * Math.PI);
    else ctx.rect(m - p.w / 2, m - p.h / 2, p.w - 2 * m, p.h - 2 * m);
  }
  path(0);
  ctx.fillStyle = heightMap ? "black" : p.edge;
  ctx.fill();
  ctx.clip();
  path(Math.min(3, p.margin));
  ctx.fillStyle = heightMap ? "black" : p[side].color;
  ctx.fill();
  for (const item of p[side].items) {
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate((item.angle * Math.PI) / 180);
    const s = Math.min(p.w / p.source.w, p.h / p.source.h) * item.scale;
    ctx.scale(item.mirror ? -s : s, s);
    ctx.drawImage(
      img,
      -p.source.w / 2,
      -p.source.h / 2,
      p.source.w,
      p.source.h,
    );
    ctx.restore();
  }
  if (heightMap) {
    const pixels = ctx.getImageData(0, 0, c.width, c.height);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const relief = Math.min(
        255,
        Math.max(pixels.data[i], pixels.data[i + 1], pixels.data[i + 2]) * 3,
      );
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = relief;
    }
    ctx.putImageData(pixels, 0, 0);
  }
  if (guides) {
    path(p.margin);
    ctx.strokeStyle = "#487b60";
    ctx.lineWidth = 0.6;
    ctx.setLineDash([3, 2]);
    ctx.stroke();
  }
  return c;
}
export function cost(p) {
  const lines = p.bom;
  if (
    !lines.length ||
    lines.some(
      (r) =>
        r.qty === "" ||
        r.price === "" ||
        ![+r.qty, +r.price].every((n) => Number.isFinite(n) && n >= 0),
    )
  )
    return null;
  return lines.reduce((n, r) => n + r.qty * r.price, 0);
}
