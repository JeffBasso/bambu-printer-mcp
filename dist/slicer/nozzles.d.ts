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
export declare function decodeNozzleType(code: unknown): {
    flow: NozzleFlow;
    material: string;
    hardened: boolean;
};
/** Parse the raw push_status object (status.raw or the push itself). */
export declare function parseNozzleInventory(raw: any): NozzleInfo[];
/** BambuStudio's --nozzle-volume-type names. */
export declare function parseNozzleVolumeType(value: unknown): 'Standard' | 'High Flow' | null;
export declare function isAbrasiveFilament(type?: string | null): boolean;
/**
 * Check a requested nozzle against what the printer has (mounted or in the
 * rack). Returns warnings; throws when no installed nozzle matches.
 */
export declare function checkNozzleChoice(nozzles: NozzleInfo[], want: {
    diameter: number;
    flow?: 'standard' | 'high_flow';
    filamentType?: string | null;
}): string[];
