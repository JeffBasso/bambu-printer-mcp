import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import JSZip from "jszip";

import { checkBambuGcode, checkSlicedFile } from "../../dist/slicer/gcode-check.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const fx = (n) => fs.readFileSync(path.join(here, "../fixtures/gcode", n), "utf8");

test("generic fdm_machine_common stub is rejected (no load, wrong temp, no Bambu block)", () => {
  const r = checkBambuGcode(fx("generic-stub-start.gcode"), "h2c");
  assert.equal(r.ok, false);
  const all = r.problems.join("\n");
  assert.match(all, /generic stub/);
  assert.match(all, /No Bambu machine start block/);
  assert.match(all, /No filament load/);
  assert.match(all, /245/);
  assert.equal(r.loadedFilament, undefined);
});

test("real H2C start block passes", () => {
  const r = checkBambuGcode(fx("bambu-h2c-start.gcode"), "h2c");
  assert.deepEqual(r.problems, []);
  assert.equal(r.ok, true);
  assert.equal(r.machineMarker, "H2C");
  assert.equal(r.loadedFilament, 0);
  assert.ok(r.preLayerTemps.includes(245));
});

test("start block for another model is rejected", () => {
  const r = checkBambuGcode(fx("bambu-h2c-start.gcode"), "h2d");
  assert.equal(r.ok, false);
  assert.match(r.problems.join("\n"), /for "H2C", but the printer is h2d/);
});

test("checkSlicedFile reads plate G-code out of a .gcode.3mf", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gchk-"));
  for (const [name, fixture, ok] of [["bad", "generic-stub-start.gcode", false], ["good", "bambu-h2c-start.gcode", true]]) {
    const zip = new JSZip();
    zip.file("Metadata/plate_1.gcode", fx(fixture));
    const f = path.join(dir, `${name}.gcode.3mf`);
    fs.writeFileSync(f, await zip.generateAsync({ type: "nodebuffer" }));
    const r = await checkSlicedFile(f, "h2c");
    assert.equal(r.checkedPlates, 1);
    assert.equal(r.ok, ok, r.problems.join("; "));
  }
});

test("unsliced 3MF (no plate G-code) is not blocked", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gchk-"));
  const zip = new JSZip();
  zip.file("3D/3dmodel.model", "<model/>");
  const f = path.join(dir, "raw.3mf");
  fs.writeFileSync(f, await zip.generateAsync({ type: "nodebuffer" }));
  const r = await checkSlicedFile(f, "h2c");
  assert.equal(r.checkedPlates, 0);
  assert.equal(r.ok, true);
});

// Flattening must resolve `include` (H2C keeps its G-code in template profiles).
import { flattenForCli } from "../../dist/slicer/profile-flatten.js";

test("flatten pulls machine G-code from `include` template profiles", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "inc-"));
  const m = path.join(root, "BBL", "machine"); const p = path.join(root, "BBL", "process"); const fl = path.join(root, "BBL", "filament");
  for (const d of [m, p, fl]) fs.mkdirSync(d, { recursive: true });
  const w = (dir, file, obj) => fs.writeFileSync(path.join(dir, file), JSON.stringify(obj));
  w(m, "common.json", { name: "fdm_machine_common", type: "machine", machine_start_gcode: "G29 ;Home", change_filament_gcode: "generic" });
  w(m, "tpl.json", { name: "X template machine_start_gcode", instantiation: "false", machine_start_gcode: ";===== machine: H2C =====\nM620 S[initial_no_support_filament_id]A" });
  w(m, "tpl2.json", { name: "X template change_filament_gcode", instantiation: "false", change_filament_gcode: ";== H2C filament_change ==" });
  w(m, "leaf.json", { name: "X", type: "machine", from: "system", inherits: "fdm_machine_common", include: ["X template machine_start_gcode", "X template change_filament_gcode"], nozzle_diameter: ["0.4", "0.4"] });
  w(p, "proc.json", { name: "P", type: "process", compatible_printers: ["X"] });
  w(fl, "fil.json", { name: "F", type: "filament", compatible_printers: ["X"] });
  const r = await flattenForCli({ profilesRoot: root, machineLeaf: "X", processLeaf: "P", filamentLeaves: ["F"], tempDir: path.join(root, "out") });
  const flat = JSON.parse(fs.readFileSync(r.machinePath, "utf8"));
  assert.match(flat.machine_start_gcode, /machine: H2C/);
  assert.match(flat.change_filament_gcode, /H2C filament_change/);
  assert.equal("include" in flat, false);
});

test("flatten refuses a missing include instead of falling back to generic G-code", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "inc-"));
  const m = path.join(root, "BBL", "machine"); const p = path.join(root, "BBL", "process"); const fl = path.join(root, "BBL", "filament");
  for (const d of [m, p, fl]) fs.mkdirSync(d, { recursive: true });
  const w = (dir, file, obj) => fs.writeFileSync(path.join(dir, file), JSON.stringify(obj));
  w(m, "leaf.json", { name: "X", type: "machine", include: ["missing template"], machine_start_gcode: "G29 ;Home" });
  w(p, "proc.json", { name: "P", type: "process" });
  w(fl, "fil.json", { name: "F", type: "filament" });
  await assert.rejects(
    flattenForCli({ profilesRoot: root, machineLeaf: "X", processLeaf: "P", filamentLeaves: ["F"], tempDir: path.join(root, "out") }),
    /includes "missing template"/
  );
});

import { detectProfilesRoot } from "../../dist/slicer/profile-flatten.js";

test("real H2C profile flattens with its own start G-code (needs BambuStudio profiles)", async (t) => {
  let root;
  try { root = detectProfilesRoot(); } catch { t.skip("BambuStudio profiles tree not present"); return; }
  if (!fs.existsSync(path.join(root, "BBL", "machine", "Bambu Lab H2C 0.4 nozzle.json"))) { t.skip("no H2C profile"); return; }
  const r = await flattenForCli({
    profilesRoot: root,
    machineLeaf: "Bambu Lab H2C 0.4 nozzle",
    processLeaf: "0.20mm Standard @BBL H2C",
    filamentLeaves: ["Bambu PETG Basic @BBL H2C 0.4 nozzle"],
    tempDir: fs.mkdtempSync(path.join(os.tmpdir(), "h2c-")),
  });
  const flat = JSON.parse(fs.readFileSync(r.machinePath, "utf8"));
  assert.match(flat.machine_start_gcode, /machine: H2C/);
  assert.match(flat.machine_start_gcode, /M620 S\[initial_no_support_filament_id\]A/);
  assert.match(flat.change_filament_gcode, /H2C filament_change/);
});
