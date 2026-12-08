// Map a unit rectangle to four corners in the photograph using a homography.
export function projection(points) {
  if (points.length !== 4) throw Error("需要四个角点");
  const [a, b, c, d] = points;
  const cross = points.map((p, i) => {
    const q = points[(i + 1) % 4],
      r = points[(i + 2) % 4];
    return (q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x);
  });
  if (cross.some((v) => !Number.isFinite(v) || v < 4))
    throw Error("请按左上、右上、右下、左下重新选择四个不同角点");
  const u = b.x - c.x,
    v = d.x - c.x,
    w = a.x - b.x + c.x - d.x;
  const U = b.y - c.y,
    V = d.y - c.y,
    W = a.y - b.y + c.y - d.y;
  const den = u * V - v * U,
    g = (w * V - v * W) / den,
    h = (u * W - w * U) / den;
  return (s, t) => ({
    x:
      ((b.x - a.x + g * b.x) * s + (d.x - a.x + h * d.x) * t + a.x) /
      (1 + g * s + h * t),
    y:
      ((b.y - a.y + g * b.y) * s + (d.y - a.y + h * d.y) * t + a.y) /
      (1 + g * s + h * t),
  });
}
export function rectify(img, points) {
  const map = projection(points),
    src = document.createElement("canvas");
  src.width = img.naturalWidth;
  src.height = img.naturalHeight;
  const sc = src.getContext("2d");
  sc.drawImage(img, 0, 0);
  const pixels = sc.getImageData(0, 0, src.width, src.height).data;
  const dst = document.createElement("canvas"),
    distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  dst.width = Math.max(
    2,
    Math.round(
      (distance(points[0], points[1]) + distance(points[2], points[3])) / 2,
    ),
  );
  dst.height = Math.max(
    2,
    Math.round(
      (distance(points[1], points[2]) + distance(points[3], points[0])) / 2,
    ),
  );
  const ctx = dst.getContext("2d"),
    out = ctx.createImageData(dst.width, dst.height);
  for (let y = 0; y < dst.height; y++)
    for (let x = 0; x < dst.width; x++) {
      const p = map(x / (dst.width - 1), y / (dst.height - 1)),
        sx = Math.max(0, Math.min(src.width - 1, Math.round(p.x))),
        sy = Math.max(0, Math.min(src.height - 1, Math.round(p.y)));
      const i = 4 * (sy * src.width + sx),
        j = 4 * (y * dst.width + x);
      out.data[j] = pixels[i];
      out.data[j + 1] = pixels[i + 1];
      out.data[j + 2] = pixels[i + 2];
      out.data[j + 3] = 255;
    }
  ctx.putImageData(out, 0, 0);
  return dst.toDataURL("image/jpeg", 0.94);
}
