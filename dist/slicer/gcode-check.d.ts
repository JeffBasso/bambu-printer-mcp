export interface GcodeCheckResult {
    ok: boolean;
    problems: string[];
    /** Model named in the start block marker, e.g. "H2C" (if found). */
    machineMarker?: string;
    /** Tray/filament index loaded before the first layer (if found). */
    loadedFilament?: number;
    /** Nozzle temperatures set before the first layer. */
    preLayerTemps: number[];
    /** nozzle_temperature_initial_layer from the embedded config (first value). */
    expectedFirstLayerTemp?: number;
}
/**
 * Check a plain G-code string. `model` is the configured BAMBU_MODEL
 * (e.g. "h2c"); when given, the start block marker must name it.
 */
export declare function checkBambuGcode(gcode: string, model?: string): GcodeCheckResult;
/** Read every Metadata/plate_N.gcode from a sliced .gcode.3mf. */
export declare function readPlateGcodes(file: string): Promise<{
    name: string;
    gcode: string;
}[]>;
/**
 * Check a sliced file (.gcode.3mf or plain .gcode). Returns ok:true with no
 * problems when there is no G-code inside (an unsliced 3MF), so callers that
 * auto-slice can still proceed.
 */
export declare function checkSlicedFile(file: string, model?: string): Promise<{
    ok: boolean;
    problems: string[];
    checkedPlates: number;
}>;
