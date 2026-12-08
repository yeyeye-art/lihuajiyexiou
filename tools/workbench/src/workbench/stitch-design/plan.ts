import { regionMillimeters } from "../../pro-editor/tracing/regionMillimeters";
import { clipSegmentToRegion } from "../../embroidery/geometry/clipping";
import {
  StitchSegment,
  EmbroideryRegionV2,
} from "../../embroidery/stitch-types";
import { generateStraightStitches } from "../../embroidery/stitches/straight";
import { generateTaoStitches } from "../../embroidery/stitches/tao";
import { generateGunStitches } from "../../embroidery/stitches/gun";
import { diagnoseStitches } from "../../embroidery/diagnostics/boundary-check";
import { Point } from "../../embroidery/geometry/containment";

import type {
  DesignObject,
  EmbroideryProject,
} from "../../pro-editor/embroidery/types";
export function buildPlan(
  project: EmbroideryProject,
  object: DesignObject,
  stitchType: "straight" | "tao" | "gun",
  angleDeg: number,
  spacingMm: number,
  stitchLengthMm: number,
  batches: number,
) {
  const { outer, holes } = regionMillimeters(project, object);
  let result: StitchSegment[] = [];

  if (stitchType === "straight") {
    result = generateStraightStitches(
      outer,
      holes,
      {
        angleDeg,
        spacingMm,
        stitchLengthMm,
      },
      42,
    );
  } else if (stitchType === "tao") {
    result = generateTaoStitches(
      outer,
      holes,
      {
        angleDeg,
        spacingMm,
        stitchLengthMm,
        batches,
        overlapMm: 1,
        lengthVariation: 0.3,
      },
      42,
    );
  } else if (stitchType === "gun") {
    const centerline = [...outer, outer[0]];
    result = generateGunStitches(centerline, {
      centerline,
      spacingMm,
      stitchLengthMm,
      curvatureShorten: 0.5,
    });
  }

  result = result
    .flatMap((s) =>
      clipSegmentToRegion(s.startMm, s.endMm, outer, holes).map(
        ({ start, end }) => ({
          ...s,
          startMm: start,
          endMm: end,
          lengthMm: Math.hypot(end.x - start.x, end.y - start.y),
        }),
      ),
    )
    .map((s, i) => ({
      ...s,
      id: object.id + "-" + i,
      regionId: object.id,
      order: i,
    }));

  const path = (ring: Point[]) =>
    ring.map((p, i) => (i ? "L" : "M") + p.x + " " + p.y).join("") + "Z";
  const area = (ring: Point[]) =>
    Math.abs(
      ring.reduce((sum, p, i) => {
        const q = ring[(i + 1) % ring.length];
        return sum + p.x * q.y - p.y * q.x;
      }, 0),
    ) / 2;
  const region: EmbroideryRegionV2 = {
    id: object.id,
    name: object.name,
    color: object.fillColor,
    outerPathMm: path(outer),
    holesMm: holes.map(path),
    areaMm2: area(outer) - holes.reduce((sum, h) => sum + area(h), 0),
    layerId: project.layers.find((l) =>
      l.objects.some((o) => o.id === object.id),
    )!.id,
    sourceImageId: object.trace!.sourceId,
    stitchType,
    directionDeg: angleDeg,
    spacingMm,
    stitchLengthMm,
    batchId: result[0]?.batchId || "",
    stitchSegments: result,
    knots: [],
    isManualEdited: false,
    algorithmVersion: "3.7",
    seed: 42,
  };

  return {
    region,
    diagnosis: diagnoseStitches(result, object.id, outer, holes),
  };
}
