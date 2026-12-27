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
export declare const H2_BED: Record<string, BedGeometry>;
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
/**
 * Find a placement for a part with the given footprint inside `area`,
 * avoiding `exclude`. Keeps the drawn orientation if it fits, else turns it
 * 90° about Z (never off its print face). Returns null if nothing fits.
 */
export declare function planPlacement(part: Footprint, area: Rect, exclude?: Rect[], margin?: number): Placement | null;
/** True when a slicer failure message carries BambuStudio's -50 (no object fully inside). */
export declare function isNoObjectInsideError(message: string): boolean;
