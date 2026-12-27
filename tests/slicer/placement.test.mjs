import test from "node:test";
import assert from "node:assert/strict";

import { H2_BED, planPlacement, isNoObjectInsideError } from "../../dist/slicer/placement.js";
import { strengthOverrides, slicerReturnCodeHint } from "../../dist/slicer/extruder-map.js";

const right = H2_BED.h2c.extruderAreas[1];
const exclude = H2_BED.h2c.exclude;

// The IH454 base as exported: 304.8 x 127.75, centred on the origin.
const base = { minX: -152.4, maxX: 152.4, minY: -63.875, maxY: 63.875 };

test("long part is turned front to back and kept inside the right nozzle's reach", () => {
  const p = planPlacement(base, right, exclude);
  assert.ok(p);
  assert.equal(p.rotateZ, 90);
  const f = p.footprint;
  assert.ok(f.minX >= 25 && f.maxX <= 330, `x ${f.minX}-${f.maxX}`);
  assert.ok(f.minY >= 0 && f.maxY <= 320, `y ${f.minY}-${f.maxY}`);
  assert.ok(Math.abs(f.maxY - f.minY - 304.8) < 1e-6);
  // Clear of the back keep-out zone (x 145-251, y 310-326).
  const hitsKeepOut = f.minX < 251 && f.maxX > 145 && f.maxY > 310;
  assert.equal(hitsKeepOut, false);
});

test("small part stays unrotated and lands in the area centre", () => {
  const p = planPlacement({ minX: 0, maxX: 40, minY: 0, maxY: 20 }, right, exclude);
  assert.ok(p);
  assert.equal(p.rotateZ, 0);
  assert.ok(Math.abs((p.footprint.minX + p.footprint.maxX) / 2 - 177.5) < 1e-6);
});

test("part too big either way returns null", () => {
  assert.equal(planPlacement({ minX: 0, maxX: 340, minY: 0, maxY: 330 }, right, exclude), null);
});

test("detects BambuStudio -50", () => {
  assert.ok(isNoObjectInsideError('result.json: return_code=-50, "One of the plate is empty or has no object fully inside it."'));
  assert.ok(!isNoObjectInsideError("return_code=-66"));
  assert.match(slicerReturnCodeHint(-50), /arrange 0/);
});

test("walls and infill map to process keys", () => {
  assert.deepEqual(strengthOverrides(4, 40), { wall_loops: "4", sparse_infill_density: "40%" });
  assert.deepEqual(strengthOverrides(undefined, undefined), {});
  assert.throws(() => strengthOverrides(0, 40));
  assert.throws(() => strengthOverrides(3, 140));
});
