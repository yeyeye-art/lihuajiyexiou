export function validateProducts(rows) {
  if (rows === undefined) return true;
  const number = (v, min, max) => Number.isFinite(v) && v >= min && v <= max;
  const color = (v) => typeof v === "string" && /^#[\da-f]{6}$/i.test(v);
  const text = (v) => typeof v === "string";
  function valid(p, revision) {
    if (
      !p ||
      !text(p.id) ||
      !text(p.name) ||
      !["fan", "art", "pillow", "bag", "clutch"].includes(p.kind) ||
      ![p.w, p.h].every((n) => number(n, 20, 1000)) ||
      !number(p.depth, 1, 1000) ||
      !number(p.margin, 1, Math.min(p.w, p.h) / 2 - 1) ||
      !color(p.edge)
    )
      return false;
    if (
      !p.source ||
      !text(p.source.image) ||
      !/^data:image\/png;base64,/.test(p.source.image) ||
      !number(p.source.w, 0.001, 1e6) ||
      !number(p.source.h, 0.001, 1e6) ||
      !text(p.source.digest) ||
      !text(p.source.name)
    )
      return false;
    for (const part of [p.front, p.back])
      if (
        !part ||
        !color(part.color) ||
        !Array.isArray(part.items) ||
        part.items.some(
          (i) =>
            !i ||
            !number(i.x, -1000, 1000) ||
            !number(i.y, -1000, 1000) ||
            !number(i.scale, 0.05, 3) ||
            !number(i.angle, -180, 180),
        )
      )
        return false;
    if (
      p.model &&
      (!text(p.model) ||
        !p.model.startsWith("data:model/gltf-binary;base64,") ||
        !Array.isArray(p.modelParts) ||
        !p.modelParts.every(text))
    )
      return false;
    if (
      !Array.isArray(p.bom) ||
      !p.bom.every(
        (r) =>
          r &&
          text(r.name) &&
          [r.price, r.qty].every(
            (v) => v !== "" && Number.isFinite(+v) && +v >= 0,
          ),
      )
    )
      return false;
    if (
      !Array.isArray(p.feedback) ||
      !p.feedback.every(
        (r) =>
          r &&
          text(r.note) &&
          text(r.author) &&
          (!r.photo || /^data:image\/jpeg;base64,/.test(r.photo)),
      )
    )
      return false;
    return (
      revision ||
      (Array.isArray(p.versions) &&
        p.versions.every(
          (v) => v && text(v.id) && text(v.date) && valid(v.state, true),
        ))
    );
  }
  return (
    Array.isArray(rows) &&
    rows.every((p) => valid(p, false)) &&
    new Set(rows.map((p) => p.id)).size === rows.length
  );
}
