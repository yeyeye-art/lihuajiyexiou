import { buildPlan } from "../workbench/stitch-design/plan";
import { regionMillimeters } from "../pro-editor/tracing/regionMillimeters";
import { diagnoseStitches } from "../embroidery/diagnostics/boundary-check";
import type {
  EmbroideryProject,
  DesignObject,
} from "../pro-editor/embroidery/types";
/** Split scanlines at the central axis. Both halves retain V3's hole clipping. */
export function leafPlan(
  p: EmbroideryProject,
  o: DesignObject,
  axis: number,
  spread: number,
  spacing: number,
  length: number,
) {
  const { outer, holes } = regionMillimeters(p, o);
  const rad = (axis * Math.PI) / 180,
    nx = -Math.sin(rad),
    ny = Math.cos(rad);
  const offset = outer.reduce(
    (s, q) => s + (q.x * nx + q.y * ny) / outer.length,
    0,
  );
  const sides = [-1, 1].map((side) => {
    const { region } = buildPlan(
      p,
      o,
      "straight",
      (axis + side * spread + 180) % 180,
      spacing,
      length,
      1,
    );
    const segments = region.stitchSegments.flatMap((s) => {
      const a = s.startMm,
        b = s.endMm,
        u = side * (a.x * nx + a.y * ny - offset),
        v = side * (b.x * nx + b.y * ny - offset);
      if (u < 0 && v < 0) return [];
      let start = a,
        end = b;
      if (u < 0 !== v < 0) {
        const t = u / (u - v),
          q = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
        if (u < 0) start = q;
        else end = q;
      }
      const lengthMm = Math.hypot(end.x - start.x, end.y - start.y);
      return lengthMm < 1e-7
        ? []
        : [{ ...s, startMm: start, endMm: end, lengthMm }];
    });
    return { region, segments };
  });
  const stitchSegments = sides
    .flatMap((s) => s.segments)
    .map((s, i) => ({ ...s, id: o.id + "-" + i, order: i }));
  const region = {
    ...sides[0].region,
    stitchSegments,
    directionDeg: axis,
    algorithmVersion: "6.0-leaf",
    directionModel: { type: "leaf", axis, spread, offset },
  };
  return {
    region,
    diagnosis: diagnoseStitches(stitchSegments, o.id, outer, holes),
  };
}
