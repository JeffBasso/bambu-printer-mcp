/**
 * Sanity checks on sliced Bambu G-code before it is reported as a good slice
 * or sent to a printer.
 *
 * Why: a flattening bug once dropped the H2C's real start G-code (kept in
 * "template" profiles via `include`) and left the generic fdm_machine_common
 * stub (G28 / G29 / M109 S205 / purge lines at X10, no filament load). The
 * printer heated, never loaded filament, and "printed" air. These checks make
 * that kind of file fail loudly instead.
 */
import fs from "fs/promises";
import JSZip from "jszip";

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

const GENERIC_STUB_PATTERNS: RegExp[] = [
  /^G29\s*;\s*Home/im,
  /;\s*Draw the first line/i,
  /;\s*Draw the second line/i,
];

/** Index of the first layer start, or -1. */
function firstLayerIndex(gcode: string): number {
  const markers = [
    /;\s*layer num\/total_layer_count:\s*1\//,
    /^;\s*CHANGE_LAYER/m,
    /^;\s*LAYER_CHANGE/m,
  ];
  let best = -1;
  for (const re of markers) {
    const m = re.exec(gcode);
    if (m && (best === -1 || m.index < best)) best = m.index;
  }
  return best;
}

function modelCode(model?: string): string | undefined {
  if (!model) return undefined;
  const m = model.trim().toUpperCase().replace(/^BAMBU\s*LAB\s*/, "");
  return m.replace(/\s+/g, "");
}

/**
 * Check a plain G-code string. `model` is the configured BAMBU_MODEL
 * (e.g. "h2c"); when given, the start block marker must name it.
 */
export function checkBambuGcode(gcode: string, model?: string): GcodeCheckResult {
  const problems: string[] = [];
  const layerAt = firstLayerIndex(gcode);
  const head = layerAt >= 0 ? gcode.slice(0, layerAt) : gcode.slice(0, 200_000);
  if (layerAt < 0) problems.push("No first-layer marker found in the G-code.");

  for (const re of GENERIC_STUB_PATTERNS) {
    if (re.test(head)) {
      problems.push(
        "Start G-code is the generic stub (G29 / purge 'first line'), not Bambu's machine start G-code. " +
          "The slicer did not get the printer's real start block."
      );
      break;
    }
  }

  const marker = /;\s*=+\s*machine:\s*([A-Za-z0-9 ]+?)\s*=+/i.exec(head);
  const machineMarker = marker ? marker[1].trim() : undefined;
  if (!machineMarker) {
    problems.push("No Bambu machine start block (';===== machine: …') before the first layer.");
  } else {
    const want = modelCode(model);
    const got = machineMarker.toUpperCase().replace(/\s+/g, "");
    if (want && !got.startsWith(want)) {
      problems.push(`Start block is for "${machineMarker}", but the printer is ${model}.`);
    }
  }

  // Filament load before the first extrusion: "M620 S<n>A" or "T<n>" with n a
  // real slot (255 = unload / none).
  let loadedFilament: number | undefined;
  const loadRe = /^(?:M620\s+S(\d+)A|T(\d{1,3})(?=\s|$))/gm;
  let lm: RegExpExecArray | null;
  while ((lm = loadRe.exec(head))) {
    const n = Number(lm[1] ?? lm[2]);
    if (n !== 255 && n < 1000) {
      loadedFilament = n;
      break;
    }
  }
  if (loadedFilament === undefined) {
    problems.push("No filament load (M620 S<n>A / T<n>) before the first layer; the printer would print with nothing loaded.");
  }

  // Nozzle temperatures set before the first layer.
  const preLayerTemps: number[] = [];
  const tRe = /^M10[49]\b[^;\n]*?\bS(\d+)/gm;
  let tm: RegExpExecArray | null;
  while ((tm = tRe.exec(head))) preLayerTemps.push(Number(tm[1]));

  let expectedFirstLayerTemp: number | undefined;
  const cfg = /^;\s*nozzle_temperature_initial_layer\s*=\s*([0-9]+)/m.exec(gcode);
  if (cfg) expectedFirstLayerTemp = Number(cfg[1]);
  if (expectedFirstLayerTemp !== undefined && !preLayerTemps.includes(expectedFirstLayerTemp)) {
    problems.push(
      `First-layer nozzle temperature ${expectedFirstLayerTemp} °C (from the filament profile) is never set before the first layer ` +
        `(temperatures set: ${preLayerTemps.join(", ") || "none"}).`
    );
  }

  return {
    ok: problems.length === 0,
    problems,
    machineMarker,
    loadedFilament,
    preLayerTemps,
    expectedFirstLayerTemp,
  };
}

/** Read every Metadata/plate_N.gcode from a sliced .gcode.3mf. */
export async function readPlateGcodes(file: string): Promise<{ name: string; gcode: string }[]> {
  const data = await fs.readFile(file);
  const zip = await JSZip.loadAsync(data);
  const out: { name: string; gcode: string }[] = [];
  for (const name of Object.keys(zip.files)) {
    if (/^Metadata\/plate_\d+\.gcode$/i.test(name)) {
      out.push({ name, gcode: await zip.files[name].async("string") });
    }
  }
  return out;
}

/**
 * Check a sliced file (.gcode.3mf or plain .gcode). Returns ok:true with no
 * problems when there is no G-code inside (an unsliced 3MF), so callers that
 * auto-slice can still proceed.
 */
export async function checkSlicedFile(
  file: string,
  model?: string
): Promise<{ ok: boolean; problems: string[]; checkedPlates: number }> {
  let plates: { name: string; gcode: string }[];
  if (/\.gcode$/i.test(file)) {
    plates = [{ name: file, gcode: await fs.readFile(file, "utf8") }];
  } else {
    plates = await readPlateGcodes(file);
  }
  const problems: string[] = [];
  for (const p of plates) {
    const r = checkBambuGcode(p.gcode, model);
    for (const msg of r.problems) problems.push(`${p.name}: ${msg}`);
  }
  return { ok: problems.length === 0, problems, checkedPlates: plates.length };
}
