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

export const MULTI_EXTRUDER_MODELS = new Set(['h2d', 'h2c']);

export function isMultiExtruderModel(model?: string | null): boolean {
  return Boolean(model && MULTI_EXTRUDER_MODELS.has(model.toLowerCase()));
}

export type NozzleSide = 'left' | 'right';

/** Decode which nozzle an AMS unit feeds from its `info` field (hex string or number). */
export function amsConnectedSide(info: unknown): NozzleSide | null {
  if (info === undefined || info === null || info === '') return null;
  let value: number;
  if (typeof info === 'number') value = info;
  else {
    value = Number.parseInt(String(info), 16);
    if (!Number.isFinite(value)) return null;
  }
  const nibble = (value >> 8) & 0xf;
  if (nibble === 0) return 'right';
  if (nibble === 1) return 'left';
  return null;
}

export function sideToExtruder(side: NozzleSide): 1 | 2 {
  return side === 'left' ? 1 : 2;
}

/** Accepts 1, 2, "1", "2", "left", "right" (any case). Returns null when unparseable. */
export function parseExtruder(value: unknown): 1 | 2 | null {
  if (value === undefined || value === null || value === '') return null;
  const text = String(value).trim().toLowerCase();
  if (text === '1' || text === 'left' || text === 'l') return 1;
  if (text === '2' || text === 'right' || text === 'r') return 2;
  return null;
}

/** Validate a user-supplied filament map like "2" or "1,2,2". Returns the normalised string. */
export function normalizeFilamentMap(value: string): string {
  const parts = value.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) throw new Error('filament_map is empty');
  for (const part of parts) {
    if (part !== '1' && part !== '2') {
      throw new Error(`filament_map entries must be 1 (left) or 2 (right); got "${part}"`);
    }
  }
  return parts.join(',');
}

/** Map every filament to one extruder: buildFilamentMap(2, 2) -> "2,2". */
export function buildFilamentMap(filamentCount: number, extruder: 1 | 2): string {
  const count = Math.max(1, Math.floor(filamentCount));
  return Array.from({ length: count }, () => String(extruder)).join(',');
}

/** Count filament profiles in a semicolon-separated --load-filaments value. */
export function countLoadFilaments(loadFilaments?: string | null): number {
  if (!loadFilaments) return 0;
  return loadFilaments.split(';').map((s) => s.trim()).filter(Boolean).length;
}

/**
 * H2-series nozzles each reach only part of the bed (H2C/H2D: left x 0-325,
 * right x 25-330, both y 0-320), so a part longer than the 300 mm band both
 * can reach should run front to back. Returns 90 when turning the footprint
 * a quarter turn puts it inside the shared band, otherwise undefined.
 */
export function chooseAutoRotate(
  size: { x: number; y: number },
  opts: { sharedBandX?: number; bedY?: number } = {}
): 90 | undefined {
  const band = opts.sharedBandX ?? 300;
  const bedY = opts.bedY ?? 320;
  if (size.x > band && size.y <= band && size.x <= bedY) return 90;
  return undefined;
}

export type SupportMode = 'none' | 'normal' | 'tree';

export function parseSupportMode(value: unknown): SupportMode | null {
  if (value === undefined || value === null || value === '') return null;
  const text = String(value).trim().toLowerCase();
  if (text === 'none' || text === 'off' || text === 'false') return 'none';
  if (text === 'normal' || text === 'grid') return 'normal';
  if (text === 'tree' || text === 'organic') return 'tree';
  throw new Error(`supports must be none, normal or tree; got "${value}"`);
}

/** Process-config keys BambuStudio uses for supports (values are strings in profile JSON). */
export function supportOverrides(
  mode: SupportMode,
  buildPlateOnly?: boolean
): Record<string, string> {
  const out: Record<string, string> = {};
  if (mode === 'none') {
    out.enable_support = '0';
  } else {
    out.enable_support = '1';
    out.support_type = mode === 'tree' ? 'tree(auto)' : 'normal(auto)';
  }
  if (buildPlateOnly !== undefined) out.support_on_build_plate_only = buildPlateOnly ? '1' : '0';
  return out;
}

/** Process-config keys for wall count and infill (values are strings in profile JSON). */
export function strengthOverrides(walls?: number, infill?: number): Record<string, string> {
  const out: Record<string, string> = {};
  if (walls !== undefined) {
    if (!Number.isInteger(walls) || walls < 1 || walls > 20) throw new Error(`walls must be a whole number 1-20; got ${walls}`);
    out.wall_loops = String(walls);
  }
  if (infill !== undefined) {
    if (!Number.isFinite(infill) || infill < 0 || infill > 100) throw new Error(`infill must be 0-100 (percent); got ${infill}`);
    out.sparse_infill_density = `${infill}%`;
  }
  return out;
}

/** Extra hint appended to a slicer failure message, keyed by BambuStudio return code. */
export function slicerReturnCodeHint(returnCode: unknown): string | null {
  const code = Number(returnCode);
  if (code === -6) {
    return 'Hint: the input 3MF is not one BambuStudio wrote (hand-assembled or edited XML is not parsable). Slice the STLs directly (pass extra_stl_paths for more parts on one plate) so the slicer builds the project itself.';
  }
  if (code === -50) {
    return 'Hint: -50 means no object sits fully inside the build volume as clipped to its nozzle\'s reach. On H2C/H2D the right nozzle reaches x 25-330 and the left x 0-325, and a keep-out zone sits at the back middle (x 145-251, y 310-326). The CLI always auto-arranges STLs unless --arrange 0, and its arrange ignores the nozzle area, so long parts land outside it. slice_stl now retries with the part placed explicitly (auto_place).';
  }
  if (code === -66) {
    return 'Hint: on dual-nozzle printers each filament must map to a nozzle that can reach the part. Pass extruder (left/right) or filament_map, or rotate the part so it fits the 300 mm band both nozzles reach.';
  }
  return null;
}
