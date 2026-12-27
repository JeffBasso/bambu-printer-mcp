/**
 * Placing a single STL inside one nozzle's reach on H2-series dual-nozzle
 * printers.
 *
 * Why this exists: BambuStudio's CLI always auto-arranges a loaded STL
 * (need_arrange is forced on for non-3MF inputs unless `--arrange 0`). Its
 * arrange packs against the whole bed and the "wrapping detection" keep-out
 * zone, not the chosen nozzle's printable area, so a long part (the IH454
 * base, 305 mm) gets dropped partly outside the right nozzle's x 25-330 strip
 * and the slicer then exits with return_code -50, "One of the plate is empty
 * or has no object fully inside it" (CLI_NO_SUITABLE_OBJECTS: the object is
 * not fully inside the build volume intersected with its extruder's area).
 *
 * The fix: let the slicer's own arrange try first; if it returns -50, place
 * the part ourselves (Z rotation only, never flipping it off its print face)
 * inside the chosen nozzle's area and clear of the keep-out zone, then slice
 * with `--arrange 0` so the CLI keeps that placement.
 */

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface BedGeometry {
  /** Printable area per extruder, index 0 = left (extruder 1), 1 = right (extruder 2). */
  extruderAreas: [Rect, Rect];
  /** Keep-out zones (e.g. wrapping_exclude_area). */
  exclude: Rect[];
}

/** From Bambu Studio's machine profiles (Bambu Lab H2C/H2D 0.4 nozzle). */
export const H2_BED: Record<string, BedGeometry> = {
  h2c: {
    extruderAreas: [
      { x0: 0, y0: 0, x1: 325, y1: 320 },
      { x0: 25, y0: 0, x1: 330, y1: 320 },
    ],
    exclude: [{ x0: 145, y0: 310, x1: 251, y1: 326 }],
  },
  h2d: {
    extruderAreas: [
      { x0: 0, y0: 0, x1: 325, y1: 320 },
      { x0: 25, y0: 0, x1: 350, y1: 320 },
    ],
    exclude: [{ x0: 145, y0: 310, x1: 251, y1: 326 }],
  },
};

export interface Footprint {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface Placement {
  /** Z rotation to apply about the part's own centre first (0 or 90). */
  rotateZ: 0 | 90;
  /** Translation to apply after the rotation. */
  dx: number;
  dy: number;
  /** The resulting footprint on the bed. */
  footprint: Footprint;
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
}

/**
 * Find a placement for a part with the given footprint inside `area`,
 * avoiding `exclude`. Keeps the drawn orientation if it fits, else turns it
 * 90° about Z (never off its print face). Returns null if nothing fits.
 */
export function planPlacement(
  part: Footprint,
  area: Rect,
  exclude: Rect[] = [],
  margin = 0.5
): Placement | null {
  const w = part.maxX - part.minX;
  const d = part.maxY - part.minY;
  const cx = (part.minX + part.maxX) / 2;
  const cy = (part.minY + part.maxY) / 2;

  // Keep the part as drawn when it fits; otherwise turn it a quarter turn
  // (for long parts on H2 beds that runs the long side front to back, where
  // the full 320 mm depth is reachable by either nozzle).
  const rotations: Array<0 | 90> = [0, 90];

  for (const rot of rotations) {
    const fw = rot === 90 ? d : w;
    const fd = rot === 90 ? w : d;
    const ax0 = area.x0 + margin;
    const ax1 = area.x1 - margin;
    const ay0 = area.y0 + margin;
    const ay1 = area.y1 - margin;
    if (fw > ax1 - ax0 || fd > ay1 - ay0) continue;

    // Candidate centres: area centre, then pushed to each edge.
    const xs = [(ax0 + ax1) / 2, ax0 + fw / 2, ax1 - fw / 2];
    const ys = [(ay0 + ay1) / 2, ay0 + fd / 2, ay1 - fd / 2];
    for (const y of ys) {
      for (const x of xs) {
        const r: Rect = { x0: x - fw / 2, x1: x + fw / 2, y0: y - fd / 2, y1: y + fd / 2 };
        if (exclude.some((e) => overlaps(r, e))) continue;
        return {
          rotateZ: rot,
          dx: x - cx,
          dy: y - cy,
          footprint: { minX: r.x0, maxX: r.x1, minY: r.y0, maxY: r.y1 },
        };
      }
    }
  }
  return null;
}

/** True when a slicer failure message carries BambuStudio's -50 (no object fully inside). */
export function isNoObjectInsideError(message: string): boolean {
  return /return_code=-50\b/.test(message) || /no object fully inside/i.test(message);
}
