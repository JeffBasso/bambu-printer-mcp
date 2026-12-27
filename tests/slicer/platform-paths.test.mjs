import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  profilesRootCandidates,
  profilesRootsFromSlicerPath,
  findVendorRoots,
  resolveProfilesRoot,
  defaultSlicerPath,
} from "../../dist/slicer/profile-paths.js";
import { planOpenInSlicer, openInSlicer } from "../../dist/slicer/open-in-slicer.js";
import { STLManipulator } from "../../dist/stl/stl-manipulator.js";

function makeTree(root, files) {
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(root, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content ?? "{}");
  }
}

test("Windows: profiles root derived from SLICER_PATH next to the exe", () => {
  const roots = profilesRootsFromSlicerPath("C:\\Program Files\\Bambu Studio\\bambu-studio.exe", "win32");
  assert.equal(roots[0], "C:\\Program Files\\Bambu Studio\\resources\\profiles");
});

test("macOS: profiles root derived from the .app bundle", () => {
  const roots = profilesRootsFromSlicerPath("/Applications/BambuStudio.app/Contents/MacOS/BambuStudio", "darwin");
  assert.equal(roots[0], "/Applications/BambuStudio.app/Contents/Resources/profiles");
});

test("Linux: profiles root derived from <prefix>/bin", () => {
  const roots = profilesRootsFromSlicerPath("/opt/bambu-studio/bin/bambu-studio", "linux");
  assert.ok(roots.includes("/opt/bambu-studio/resources/profiles"));
});

test("Windows: default candidates include Program Files and honour env", () => {
  const c = profilesRootCandidates({
    platform: "win32",
    env: { ProgramFiles: "D:\\Apps" },
    homedir: "C:\\Users\\me",
  });
  assert.ok(c.includes("D:\\Apps\\Bambu Studio\\resources\\profiles"));
  assert.ok(c.includes("C:\\Program Files\\Bambu Studio\\resources\\profiles"));
});

test("BAMBU_PROFILES_ROOT wins and accepts the BBL folder itself", () => {
  const c = profilesRootCandidates({
    platform: "win32",
    env: { BAMBU_PROFILES_ROOT: "E:\\profiles\\BBL\\" },
    slicerPath: "C:\\Program Files\\Bambu Studio\\bambu-studio.exe",
  });
  assert.equal(c[0], "E:\\profiles");
});

test("orcaslicer puts Orca installs first", () => {
  const c = profilesRootCandidates({ platform: "darwin", env: { SLICER_TYPE: "orcaslicer" }, homedir: "/Users/me" });
  assert.match(c[0], /OrcaSlicer\.app/);
});

test("Linux: real temp tree is found via SLICER_PATH and via BAMBU_PROFILES_ROOT", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bpm-linux-"));
  makeTree(tmp, {
    "bin/bambu-studio": "",
    "resources/profiles/BBL/machine/Bambu Lab H2C 0.4 nozzle.json": JSON.stringify({ name: "Bambu Lab H2C 0.4 nozzle" }),
  });
  const viaExe = resolveProfilesRoot({ platform: "linux", env: {}, slicerPath: path.join(tmp, "bin", "bambu-studio"), homedir: tmp });
  assert.equal(path.resolve(viaExe), path.join(tmp, "resources", "profiles"));
  const viaEnv = findVendorRoots({ platform: "linux", env: { BAMBU_PROFILES_ROOT: path.join(tmp, "resources", "profiles") }, homedir: tmp });
  assert.equal(viaEnv[0], path.join(tmp, "resources", "profiles", "BBL"));
});

test("Windows layout: profile lookup and slicer output resolve with a mocked exists()", () => {
  const files = new Set([
    "C:\\Program Files\\Bambu Studio\\resources\\profiles\\BBL",
    "C:\\Program Files\\Bambu Studio\\bambu-studio.exe",
  ]);
  const exists = (p) => files.has(p);
  const vendor = findVendorRoots({ platform: "win32", env: {}, homedir: "C:\\Users\\me", exists });
  assert.deepEqual(vendor, ["C:\\Program Files\\Bambu Studio\\resources\\profiles\\BBL"]);
  assert.equal(defaultSlicerPath("win32", {}, exists), "C:\\Program Files\\Bambu Studio\\bambu-studio.exe");
});

test("STLManipulator finds H2C profiles from a Windows-style install folder (via BAMBU_PROFILES_ROOT)", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bpm-win-"));
  const profiles = path.join(tmp, "Bambu Studio", "resources", "profiles");
  makeTree(profiles, {
    "BBL/machine/Bambu Lab H2C 0.4 nozzle.json": JSON.stringify({ name: "Bambu Lab H2C 0.4 nozzle" }),
    "BBL/filament/Bambu PETG Basic @BBL H2C.json": JSON.stringify({ name: "Bambu PETG Basic @BBL H2C", inherits: "Bambu PETG Basic @base" }),
    "BBL/filament/Bambu PETG Basic @base.json": JSON.stringify({ name: "Bambu PETG Basic @base", filament_id: "GFG00" }),
  });
  const prev = process.env.BAMBU_PROFILES_ROOT;
  process.env.BAMBU_PROFILES_ROOT = profiles;
  try {
    const m = new STLManipulator(fs.mkdtempSync(path.join(os.tmpdir(), "bpm-tmp-")));
    const found = m["findProfileFile"]("filament", "Bambu PETG Basic @BBL H2C");
    assert.equal(found, path.join(profiles, "BBL", "filament", "Bambu PETG Basic @BBL H2C.json"));
    const machine = m["findProfileFile"]("machine", "Bambu Lab H2C 0.4 nozzle");
    assert.ok(machine && machine.endsWith("Bambu Lab H2C 0.4 nozzle.json"));
  } finally {
    if (prev === undefined) delete process.env.BAMBU_PROFILES_ROOT; else process.env.BAMBU_PROFILES_ROOT = prev;
  }
});

test("slicer failure message is loud: exit code, result.json, profile search, command", () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "bpm-out-"));
  fs.writeFileSync(path.join(out, "result.json"), JSON.stringify({ return_code: -5, error_string: "no printer preset" }));
  const m = new STLManipulator(fs.mkdtempSync(path.join(os.tmpdir(), "bpm-tmp-")));
  const msg = m.describeSlicerFailure({
    reason: "Slicer finished but produced no output file",
    exitCode: 0,
    stdout: "",
    stderr: "boom",
    outputDir: out,
    slicerPath: "C:\\Program Files\\Bambu Studio\\bambu-studio.exe",
    args: ["--slice", "1", "C:\\Users\\me\\Prints\\a b.3mf"],
    profileWarning: "No slicer profiles folder found",
  });
  assert.match(msg, /Exit code: 0/);
  assert.match(msg, /return_code=-5/);
  assert.match(msg, /no printer preset/);
  assert.match(msg, /Profile folders searched/);
  assert.match(msg, /"C:\\Users\\me\\Prints\\a b\.3mf"/);
});

test("open_in_slicer: Windows spawns the exe directly, detached, no shell", () => {
  const plan = planOpenInSlicer({
    filePath: "C:\\Users\\me\\Prints\\IH454 plate 1.3mf",
    slicerPath: "C:\\Program Files\\Bambu Studio\\bambu-studio.exe",
    platform: "win32",
  });
  assert.equal(plan.command, "C:\\Program Files\\Bambu Studio\\bambu-studio.exe");
  assert.deepEqual(plan.args, ["C:\\Users\\me\\Prints\\IH454 plate 1.3mf"]);
  assert.equal(plan.options.detached, true);
  assert.equal(plan.options.shell, false);
});

test("open_in_slicer: macOS uses open -a with the app bundle", () => {
  const plan = planOpenInSlicer({
    filePath: "/Users/me/Prints/x.3mf",
    slicerPath: "/Applications/BambuStudio.app/Contents/MacOS/BambuStudio",
    platform: "darwin",
  });
  assert.equal(plan.command, "open");
  assert.deepEqual(plan.args, ["-a", "/Applications/BambuStudio.app", "/Users/me/Prints/x.3mf"]);
});

test("open_in_slicer: Linux runs the binary and unrefs the child", () => {
  const calls = [];
  let unrefCalled = false;
  const res = openInSlicer({
    filePath: "/home/me/x.3mf",
    slicerPath: "/usr/bin/bambu-studio",
    platform: "linux",
    exists: () => true,
    spawn: (cmd, args, options) => {
      calls.push({ cmd, args, options });
      return { pid: 4242, unref: () => { unrefCalled = true; }, on: () => {} };
    },
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].cmd, "/usr/bin/bambu-studio");
  assert.deepEqual(calls[0].args, ["/home/me/x.3mf"]);
  assert.equal(calls[0].options.detached, true);
  assert.equal(unrefCalled, true);
  assert.equal(res.pid, 4242);
});

test("open_in_slicer: missing file is a clear error", () => {
  assert.throws(
    () => openInSlicer({ filePath: "/nope.3mf", slicerPath: "/usr/bin/bambu-studio", platform: "linux", exists: () => false, spawn: () => ({ unref() {} }) }),
    /File not found/
  );
});
