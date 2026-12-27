import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  amsConnectedSide,
  sideToExtruder,
  parseExtruder,
  normalizeFilamentMap,
  buildFilamentMap,
  countLoadFilaments,
  chooseAutoRotate,
  parseSupportMode,
  supportOverrides,
  slicerReturnCodeHint,
  isMultiExtruderModel,
} from "../../dist/slicer/extruder-map.js";
import {
  decodeNozzleType,
  parseNozzleInventory,
  parseNozzleVolumeType,
  checkNozzleChoice,
  isAbrasiveFilament,
} from "../../dist/slicer/nozzles.js";
import { STLManipulator } from "../../dist/stl/stl-manipulator.js";

test("AMS info nibble decodes to the nozzle side (ha-bambulab mapping)", () => {
  assert.equal(amsConnectedSide("10001003"), "right"); // AMS 2 Pro on an H2C
  assert.equal(amsConnectedSide("11402124"), "left");  // AMS HT on the left
  assert.equal(amsConnectedSide(0x100), "left");
  assert.equal(amsConnectedSide(undefined), null);
  assert.equal(amsConnectedSide("zz"), null);
  assert.equal(sideToExtruder("left"), 1);
  assert.equal(sideToExtruder("right"), 2);
});

test("extruder and filament map parsing", () => {
  assert.equal(parseExtruder("Left"), 1);
  assert.equal(parseExtruder(2), 2);
  assert.equal(parseExtruder("middle"), null);
  assert.equal(normalizeFilamentMap(" 1, 2 ,2"), "1,2,2");
  assert.throws(() => normalizeFilamentMap("3"), /1 \(left\) or 2 \(right\)/);
  assert.equal(buildFilamentMap(2, 2), "2,2");
  assert.equal(buildFilamentMap(0, 1), "1");
  assert.equal(countLoadFilaments("a.json;b.json; "), 2);
  assert.equal(countLoadFilaments(undefined), 0);
  assert.ok(isMultiExtruderModel("H2C"));
  assert.ok(isMultiExtruderModel("h2d"));
  assert.ok(!isMultiExtruderModel("h2s"));
});

test("auto-rotate turns a 305 mm part to run front to back on H2 beds", () => {
  assert.equal(chooseAutoRotate({ x: 305, y: 128 }), 90);
  assert.equal(chooseAutoRotate({ x: 128, y: 305 }), undefined);
  assert.equal(chooseAutoRotate({ x: 200, y: 150 }), undefined);
  assert.equal(chooseAutoRotate({ x: 325, y: 310 }), undefined); // won't fit either way
});

test("support modes map to BambuStudio process keys", () => {
  assert.equal(parseSupportMode("Tree"), "tree");
  assert.equal(parseSupportMode(undefined), null);
  assert.throws(() => parseSupportMode("lattice"));
  assert.deepEqual(supportOverrides("tree", true), {
    enable_support: "1",
    support_type: "tree(auto)",
    support_on_build_plate_only: "1",
  });
  assert.deepEqual(supportOverrides("none"), { enable_support: "0" });
});

test("return-code hints for -6 and -66", () => {
  assert.match(slicerReturnCodeHint(-6), /hand-assembled/);
  assert.match(slicerReturnCodeHint("-66"), /nozzle/);
  assert.equal(slicerReturnCodeHint(-1), null);
});

test("applyProcessOverrides writes a patched temp copy of the process profile", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bmcp-sup-"));
  const machine = path.join(dir, "machine.json");
  const proc = path.join(dir, "process.json");
  fs.writeFileSync(machine, JSON.stringify({ name: "m" }));
  fs.writeFileSync(proc, JSON.stringify({ name: "p", enable_support: "0" }));
  const stl = new STLManipulator(dir);
  const out = stl.applyProcessOverrides(
    { settingsArg: `${machine};${proc}`, filamentPaths: [] },
    { supports: "tree", supportsBuildPlateOnly: true }
  );
  const [m2, p2] = out.settingsArg.split(";");
  assert.equal(m2, machine);
  assert.notEqual(p2, proc);
  const patched = JSON.parse(fs.readFileSync(p2, "utf8"));
  assert.equal(patched.enable_support, "1");
  assert.equal(patched.support_type, "tree(auto)");
  assert.equal(patched.support_on_build_plate_only, "1");
  assert.equal(JSON.parse(fs.readFileSync(proc, "utf8")).enable_support, "0"); // original untouched
  // no supports options: bundle returned as-is
  const same = stl.applyProcessOverrides({ settingsArg: `${machine};${proc}`, filamentPaths: [] }, {});
  assert.equal(same.settingsArg, `${machine};${proc}`);
});

test("nozzle type codes and inventory (H2C with hotend rack)", () => {
  assert.deepEqual(decodeNozzleType("HS01"), { flow: "standard", material: "hardened_steel", hardened: true });
  assert.deepEqual(decodeNozzleType("HH01"), { flow: "high_flow", material: "hardened_steel", hardened: true });
  assert.deepEqual(decodeNozzleType("HS00"), { flow: "standard", material: "stainless_steel", hardened: false });
  const raw = {
    device: {
      nozzle: {
        info: [
          { id: 0, diameter: 0.4, type: "HS01", wear: 128, fila_id: "GFG00", sn: "A" },
          { id: 1, diameter: 0.4, type: "HS01", wear: 0, fila_id: "", sn: "N/A" },
          { id: 17, diameter: 0.2, type: "HS00", wear: 128, fila_id: "", sn: "B" },
          { id: 21, diameter: 0.6, type: "HH01", wear: 128, fila_id: ",", sn: "C" },
        ],
      },
    },
  };
  const inv = parseNozzleInventory(raw);
  assert.equal(inv.length, 4);
  assert.equal(inv[0].location, "extruder");
  assert.equal(inv[1].present, false);
  assert.equal(inv[2].location, "rack");
  assert.equal(inv[3].last_filament, null);
  assert.equal(parseNozzleVolumeType("high flow"), "High Flow");
  assert.equal(parseNozzleVolumeType("standard"), "Standard");
  assert.throws(() => parseNozzleVolumeType("turbo"));

  assert.deepEqual(checkNozzleChoice(inv, { diameter: 0.4, flow: "standard", filamentType: "PETG" }), []);
  assert.throws(() => checkNozzleChoice(inv, { diameter: 0.8 }), /No installed nozzle/);
  const rackNote = checkNozzleChoice(inv, { diameter: 0.6, flow: "high_flow" });
  assert.match(rackNote.join(" "), /in the rack/);
  const abrasive = checkNozzleChoice(inv, { diameter: 0.2, filamentType: "PPA-CF" });
  assert.match(abrasive.join(" "), /abrasive/);
  assert.ok(isAbrasiveFilament("PETG-CF"));
  assert.ok(!isAbrasiveFilament("PETG"));
});
