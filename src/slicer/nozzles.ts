/**
 * Nozzle inventory for Bambu printers that report device.nozzle.info
 * (H2D / H2C; the H2C also has a hotend rack with spare nozzles).
 *
 * Type codes (same decoding as ha-bambulab Info._nozzle_type_name):
 *   2nd char  S = standard flow, H or E = high flow, U = TPU high flow
 *   chars 3-4 00 = stainless steel, 01 = hardened steel, 05 = tungsten carbide
 * Ids 0 and 1 are the two extruder positions; ids 16+ are rack slots.
 */

export type NozzleFlow = 'standard' | 'high_flow' | 'tpu_high_flow' | 'unknown';

export interface NozzleInfo {
  id: number;
  location: 'extruder' | 'rack';
  diameter: number | null;
  type_code: string | null;
  flow: NozzleFlow;
  material: string;
  hardened: boolean;
  wear: number | null;
  last_filament: string | null;
  present: boolean;
}

const MATERIALS: Record<string, string> = {
  '00': 'stainless_steel',
  '01': 'hardened_steel',
  '05': 'tungsten_carbide',
};

export function decodeNozzleType(code: unknown): { flow: NozzleFlow; material: string; hardened: boolean } {
  const text = typeof code === 'string' ? code.trim() : '';
  if (text.length < 4) return { flow: 'unknown', material: 'unknown', hardened: false };
  const flowChar = text[1].toUpperCase();
  const flow: NozzleFlow =
    flowChar === 'U' ? 'tpu_high_flow' : flowChar === 'H' || flowChar === 'E' ? 'high_flow' : flowChar === 'S' ? 'standard' : 'unknown';
  const material = MATERIALS[text.slice(2, 4)] ?? 'unknown';
  return { flow, material, hardened: material === 'hardened_steel' || material === 'tungsten_carbide' };
}

/** Parse the raw push_status object (status.raw or the push itself). */
export function parseNozzleInventory(raw: any): NozzleInfo[] {
  const list = raw?.device?.nozzle?.info ?? raw?.raw?.device?.nozzle?.info;
  if (!Array.isArray(list)) return [];
  const out: NozzleInfo[] = [];
  for (const entry of list) {
    const id = Number(entry?.id);
    if (!Number.isFinite(id)) continue;
    const typeCode = typeof entry?.type === 'string' && entry.type ? entry.type : null;
    const decoded = decodeNozzleType(typeCode);
    const diameter = Number(entry?.diameter);
    const sn = typeof entry?.sn === 'string' ? entry.sn : '';
    const fila = typeof entry?.fila_id === 'string' && entry.fila_id.replace(/[,\s]/g, '') ? entry.fila_id : null;
    out.push({
      id,
      location: id < 16 ? 'extruder' : 'rack',
      diameter: Number.isFinite(diameter) && diameter > 0 ? diameter : null,
      type_code: typeCode,
      flow: decoded.flow,
      material: decoded.material,
      hardened: decoded.hardened,
      wear: Number.isFinite(Number(entry?.wear)) ? Number(entry.wear) : null,
      last_filament: fila,
      present: Boolean(typeCode) && sn !== 'N/A',
    });
  }
  return out;
}

/** BambuStudio's --nozzle-volume-type names. */
export function parseNozzleVolumeType(value: unknown): 'Standard' | 'High Flow' | null {
  if (value === undefined || value === null || value === '') return null;
  const text = String(value).trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (text === 'standard' || text === 'std') return 'Standard';
  if (text === 'high_flow' || text === 'highflow' || text === 'hf') return 'High Flow';
  throw new Error(`nozzle_volume_type must be standard or high_flow; got "${value}"`);
}

const ABRASIVE = /(-CF|-GF|CF$|GF$|PAHT|PPA|PPS|PET-CF|GLOW|MARBLE|METAL|WOOD)/i;

export function isAbrasiveFilament(type?: string | null): boolean {
  return Boolean(type && ABRASIVE.test(type));
}

/**
 * Check a requested nozzle against what the printer has (mounted or in the
 * rack). Returns warnings; throws when no installed nozzle matches.
 */
export function checkNozzleChoice(
  nozzles: NozzleInfo[],
  want: { diameter: number; flow?: 'standard' | 'high_flow'; filamentType?: string | null }
): string[] {
  const notes: string[] = [];
  const present = nozzles.filter((n) => n.present);
  if (present.length === 0) return notes; // printer didn't report nozzles; nothing to check
  const matches = present.filter(
    (n) => n.diameter !== null && Math.abs(n.diameter - want.diameter) < 0.01 && (!want.flow || n.flow === want.flow)
  );
  const describe = (n: NozzleInfo) => `${n.diameter} ${n.flow} ${n.material} (${n.location} ${n.id})`;
  if (matches.length === 0) {
    throw new Error(
      `No installed nozzle matches ${want.diameter} mm${want.flow ? ' ' + want.flow : ''}. Installed: ${present.map(describe).join('; ')}.`
    );
  }
  if (isAbrasiveFilament(want.filamentType) && !matches.some((n) => n.hardened)) {
    notes.push(
      `${want.filamentType} is abrasive and none of the matching nozzles is hardened: ${matches.map(describe).join('; ')}.`
    );
  }
  if (!matches.some((n) => n.location === 'extruder')) {
    notes.push(`The ${want.diameter} mm nozzle is in the rack, not mounted; the printer will swap it in.`);
  }
  return notes;
}
