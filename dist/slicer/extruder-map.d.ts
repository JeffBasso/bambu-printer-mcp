/**
 * Filament-to-extruder mapping and slicer hints for multi-extruder Bambu
 * printers (H2D, H2C).
 *
 * BambuStudio's CLI exits with code -66 ("Some filaments cannot be mapped to
 * correct extruders for multi-extruder Printer") when, in its default auto
 * mapping mode, a filament's object can't be reached by either nozzle. Passing
 * an explicit map (`--filament-map-mode Manual --filament-map 2,2`) pins each
 * filament to the nozzle its AMS feeds, which is what the printer will
 * actually do.
 *
 * Extruder numbering in BambuStudio: 1 = left nozzle, 2 = right nozzle.
 * AMS `info` bits 8-11 name the nozzle an AMS feeds: 0 = right, 1 = left
 * (same decoding as ha-bambulab's AMS_CONNECTED_NOZZLES).
 */
export declare const MULTI_EXTRUDER_MODELS: Set<string>;
export declare function isMultiExtruderModel(model?: string | null): boolean;
export type NozzleSide = 'left' | 'right';
/** Decode which nozzle an AMS unit feeds from its `info` field (hex string or number). */
export declare function amsConnectedSide(info: unknown): NozzleSide | null;
export declare function sideToExtruder(side: NozzleSide): 1 | 2;
/** Accepts 1, 2, "1", "2", "left", "right" (any case). Returns null when unparseable. */
export declare function parseExtruder(value: unknown): 1 | 2 | null;
/** Validate a user-supplied filament map like "2" or "1,2,2". Returns the normalised string. */
export declare function normalizeFilamentMap(value: string): string;
/** Map every filament to one extruder: buildFilamentMap(2, 2) -> "2,2". */
export declare function buildFilamentMap(filamentCount: number, extruder: 1 | 2): string;
/** Count filament profiles in a semicolon-separated --load-filaments value. */
export declare function countLoadFilaments(loadFilaments?: string | null): number;
/**
 * H2-series nozzles each reach only part of the bed (H2C/H2D: left x 0-325,
 * right x 25-330, both y 0-320), so a part longer than the 300 mm band both
 * can reach should run front to back. Returns 90 when turning the footprint
 * a quarter turn puts it inside the shared band, otherwise undefined.
 */
export declare function chooseAutoRotate(size: {
    x: number;
    y: number;
}, opts?: {
    sharedBandX?: number;
    bedY?: number;
}): 90 | undefined;
export type SupportMode = 'none' | 'normal' | 'tree';
export declare function parseSupportMode(value: unknown): SupportMode | null;
/** Process-config keys BambuStudio uses for supports (values are strings in profile JSON). */
export declare function supportOverrides(mode: SupportMode, buildPlateOnly?: boolean): Record<string, string>;
/** Process-config keys for wall count and infill (values are strings in profile JSON). */
export declare function strengthOverrides(walls?: number, infill?: number): Record<string, string>;
/** Extra hint appended to a slicer failure message, keyed by BambuStudio return code. */
export declare function slicerReturnCodeHint(returnCode: unknown): string | null;
