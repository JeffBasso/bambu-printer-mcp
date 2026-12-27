# Changelog

## Unreleased

### Fixed (1.1.5)

- Profile flattening now resolves `include`. H2C (and other newer BBL machines and filaments) keep their start, end, layer-change and filament-change G-code in separate "template" profiles; ignoring `include` left the generic fdm_machine_common stub (G28/G29/M109 S205, purge lines at X10, no filament load), and a real H2C print heated up and ran with no filament. A missing include now fails the flatten instead of falling back.

### Added (1.1.5)

- G-code safety check (`src/slicer/gcode-check.ts`). `slice_stl` and `slice_with_template` reject and delete a slice unless its G-code has the Bambu machine start block for the configured model, a filament load (M620 S<n>A / T<n>) before the first layer, and the filament profile's first-layer nozzle temperature. `print_3mf` refuses pre-sliced files that fail the same check. `BAMBU_SKIP_GCODE_CHECK=true` turns it off.

### Fixed
- **Long parts on H2C/H2D no longer fail with -50 ("no object fully inside").** The CLI force-arranges every STL unless `--arrange 0`, and its arrange ignores each nozzle's reachable area, so a 305 mm part landed just outside the right nozzle's x 25–330 strip. `slice_stl` now lets the slicer's own arrange try first and, on -50, places a single STL itself (Z rotation only; drawn orientation if it fits, else a quarter turn front to back), inside the chosen nozzle's area and clear of the back keep-out zone (x 145–251, y 310–326), then retries with `--arrange 0` (`auto_place`, default on). The blind `--rotate 90` (`auto_rotate`) is gone; `auto_rotate: false` still disables auto placement. Verified live on an H2C with the IH454 base.
- -50 failures now carry a hint explaining the per-nozzle areas.

### Added
- **`walls` and `infill` on the slice tools.** STLs carry no per-part settings, so slices used the preset's 2 walls / 15% infill; these patch `wall_loops` and `sparse_infill_density` into the temp process profile.
- `skills/bambu-print-prep`: an H2C/H2D dual-nozzle layout section (nozzle areas, keep-out zone, -50, slicer-first then explicit placement, stay on the loaded nozzle), walls/infill, and designing out big support jobs. `CLAUDE.md` gains "Slicing notes".

### Fixed (1.1.3)
- **H2C/H2D slicing no longer fails with -66 ("Some filaments cannot be mapped to correct extruders").** `slice_stl` and `slice_with_template` now send `--filament-map-mode Manual --filament-map …` on dual-nozzle printers, mapping each filament to the nozzle its AMS feeds (decoded from the AMS `info` bits like ha-bambulab: 0 = right, 1 = left), else the right nozzle. Override with the new `extruder` or `filament_map` params. Inventory trays and the recommended tray now carry `extruder`.
- **Profile flattening is on by default for BambuStudio.** The CLI doesn't resolve `inherits`, so leaf JSONs lost machine and extruder data. Set `BAMBU_CLI_FLATTEN=false` to opt out.
- **Long parts on H2 beds are turned to fit.** A single STL longer than the 300 mm band both nozzles reach is rotated 90° (`auto_rotate`, default on) so it runs front to back.
- Slicer failures with return code -6 (unparsable, hand-built 3MF) or -66 now include a hint on how to fix them.

### Added
- **Multi-part plates from STLs:** `extra_stl_paths` puts more STLs on the same plate; the slicer arranges them and writes a real Bambu Studio project, so plates never need hand-built 3MFs.
- **`supports` (none / normal / tree) and `supports_build_plate_only`** on the slice tools. They patch a temp copy of the process profile (`enable_support`, `support_type`, `support_on_build_plate_only`).
- **`get_nozzles` tool** and nozzle choice: lists mounted and rack nozzles (diameter, standard/high-flow, material, wear, last filament). `nozzle_volume_type` (standard / high_flow) is sent as `--nozzle-volume-type`, and the requested nozzle is checked against what's installed, with warnings for rack swaps and abrasive filament on a non-hardened nozzle.
- `skills/bambu-print-prep`: plates are built from STLs by the slicer only, plus a nozzle-and-extruder step.
- Tests for AMS side decoding, filament maps, auto-rotate, support overrides, nozzle inventory and failure hints.

## [1.1.2] – 2026-12-27

### Fixed
- **Slicing and profile lookup work on Windows and Linux, not just macOS.** Profile folders were hard-coded to `/Applications/BambuStudio.app/...`, so on Windows the CLI got no printer/process/filament presets and quit silently, and `get_printer_filaments` reported every tray as `unresolved`. A new `src/slicer/profile-paths.ts` resolves the `profiles` folder from `BAMBU_PROFILES_ROOT`, then from `SLICER_PATH` (`resources\profiles` next to `bambu-studio.exe`, `Contents/Resources/profiles` in a macOS `.app`, `<prefix>/resources/profiles` on Linux), then from standard installs per OS (Program Files, `/Applications`, `/opt`, `/usr/share`, `~/.local/share`, Flatpak), Orca first when `SLICER_TYPE=orcaslicer`. The default slicer path is also chosen per OS.
- **Slicer failures are loud.** A failed slice now reports the exit code, Bambu Studio's `result.json` return code and message, the profile folders searched, the last lines of stderr/stdout and the exact command. A stale output file or `result.json` is removed first, so a failed run can't look like success.
- **stdout stays clean in stdio mode.** `console.log` output from slicing code went to stdout and could corrupt the MCP stream; all console output now goes to stderr.
- `listJsonFiles` scans nested filament folders, and the filament-id index prefers `@base` profiles. Paths are joined with `path.join` throughout (3MF metadata extraction used `/`).

### Added
- **`open_in_slicer` tool.** Opens a 3MF in the Bambu Studio GUI on the computer running the server so the person can check the Preview tab (layers, supports, time, filament) before printing. Detached and shell-free: runs the exe directly on Windows and Linux, `open -a <app>` on macOS.
- **`output_dir` / `output_name` on `slice_stl` and `slice_with_template`.** Write the sliced 3MF to a chosen folder, such as the person's prints folder, instead of the server temp dir.
- **`skills/bambu-print-prep`** now makes preview-then-go the default: slice to the prints folder, `open_in_slicer`, share a link, and wait for an explicit go before `print_3mf`.
- Tests for Windows, macOS and Linux path resolution, slicer failure messages and `open_in_slicer` spawn plans (mocked `child_process`).

## [1.1.1] – 2026-04-29

### Fixed
- **`auto_match_ams` now handles same-SKU different-color filaments.** Previously the matcher keyed only on `tray_info_idx`, so a 3MF needing two GFG02 (PETG HF) trays — one black, one white — would error out as "could not find loaded AMS trays for: GFG02, GFG02" even when both were present. The matcher now joins on `(tray_info_idx, tray_color)` (RGB-normalized; alpha bytes ignored) and tracks already-claimed slots so two requirements can't collapse onto the same physical slot. Falls back to SKU-only matching when the 3MF carries no color or only one tray of that SKU is loaded. Returns a structured `missing` report with reasons (`no_loaded_match` / `color_mismatch` / `exhausted` / `no_sku`) when resolution fails.
- **`get_printer_filaments` retries when AMS data hasn't arrived yet.** The first MQTT push from an idle printer is sparse (model/modules only); AMS data arrives on a second push that often misses the 500ms settle window in `waitForInitialReport()`. Adds a 1.5s retry in `getResolvedPrinterFilamentInventory()` when trays are empty, matching the same retry pattern already used by the HMS resource handler. Validated on Parker H2S (4 loaded trays, all profiles resolved) and Kingpin H2D (no AMS connected — accepted gracefully).
- **HMS resource retries when first status push has no HMS data.** Same root cause — the first MQTT push is sparse (model/modules only); HMS/error fields arrive on a subsequent push. Added 1.5s settle-and-retry in the `printer://{host}/hms` resource handler. Validated on Parker H2S and Kingpin H2D: both returned `hms_errors: 1` (`code: 131099`).

### Added
- **`set_ams_drying` tool** — start or stop the AMS filament drying cycle on heated AMS units (AMS Pro / AMS-HT). Sends `print.ams_control` MQTT command with `start_drying`/`stop_drying` param. Includes input validation (action must be start/stop, ams_id must be 0-3) and 4 new unit tests covering validation and correct command payload shape.
- **`scripts/validate-printer.mjs`** — reusable MCP-over-stdio validation harness that tests HMS resource, set_light, set_fan_speed, set_airduct_mode, clear_hms_errors, get_printer_status, and get_printer_filaments against a live printer. Spawns the MCP server as a child process, sends JSON-RPC messages over stdin/stdout, reports pass/fail per test.
- **`PrinterFilamentInventory` now includes `summary`, `profile_resolution`, `match_confidence`, and `display_name`.** Each tray entry carries a resolution tier (`exact-model-nozzle` / `model` / `generic` / `unresolved`) and a human-readable display name combining sub-brand, type, and color. Top-level `summary` object reports loaded/resolved/empty slot counts and a recommended slot with a human-readable reason. Helps callers make informed `auto_match_ams` decisions without reading raw MQTT status.
- **`scripts/build-charm-3mf.mjs`** — constructs a multi-object source `.3mf` from two STLs (body + face/detail). Volume-based body/face detection (signed-tetrahedron sum, robust to OpenSCAD's uniform facet density). Inline meshes in `3D/3dmodel.model`, per-object `<metadata key="extruder" value="N"/>` in `Metadata/model_settings.config`, plate-level `filament_maps` for H2D dual-extruder routing. Carries `project_settings.config` from a known-good template 3MF. Output is a valid Bambu source project that the CLI parses cleanly; only the upstream slicer-setup SIGSEGV blocks it from being end-to-end useful today.

### Changed
- **Validation script now tests `get_printer_filaments`.** `scripts/validate-printer.mjs` added as test 8 with live tray output. Also fixed the AMS inspection in the `get_printer_status` test to read the correct raw structure (`data.ams.ams` array) instead of the nonexistent `.trays` path. Accepts "no AMS connected" as a valid printer state.

### Known issues
- **Multi-color CLI slicing is blocked upstream.** BambuStudio CLI 02.06.00.51 SIGSEGVs in `load_nozzle_infos_with_compatibility` for any H2D dual-extruder, multi-color project, regardless of input geometry. Verified via a two-cube minimal repro and filed as [bambulab/BambuStudio#10408](https://github.com/bambulab/BambuStudio/issues/10408). Workaround until upstream ships a fix: pre-slice in Bambu Studio GUI and hand the resulting `.gcode.3mf` to `print_3mf`. The dispatch path is fully functional. `scripts/build-charm-3mf.mjs` is ready to drive the CLI once #10408 lands.

## [1.1.0] – 2026-04-27

### Added
- **BambuStudio CLI auto-flatten** (`BAMBU_CLI_FLATTEN=true`): walks the BBL profile `inherits` chain and emits CLI-ready configs, working around upstream BambuStudio issues [#9636](https://github.com/bambulab/BambuStudio/issues/9636) and [#9968](https://github.com/bambulab/BambuStudio/issues/9968). Verified on H2S, H2D, X1C, P1S.
- **pause_print / resume_print** tools — MQTT pause and resume alongside the existing cancel_print.
- **AMS RFID slot resolution** — `resolve_3mf_ams_slots` dry-run tool matches sliced 3MF filament requirements against live AMS inventory; opt-in `auto_match_ams` flag on `print_3mf`.
- **HMS diagnostics resource** — `printer://{host}/hms` MCP resource for read-only HMS error summary.
- **set_light / set_fan_speed** — MQTT wrappers for chamber light and fan speed control.
- **skip_objects** — list object IDs from a sliced 3MF plate (`list_3mf_plate_objects`) and skip them during a running print (`skip_objects`).
- **Utility controls** — `set_print_speed`, `set_airduct_mode`, `clear_hms_errors`, `reread_ams_rfid`.
- **Bed-aware slicing** — `bed_type` parameter on `slice_stl` and `print_3mf` maps to BambuStudio CLI `--bed-type`.
- **Collar charm wrapper** (`print_collar_charm`) — fixed tray policy for two-colour dog collar charm projects.
- **delete_printer_file** — destructive FTPS DELETE with `confirm:true` gate, allowlist on `cache/`, `timelapse/`, `logs/`, and explicit rejection of `..` segments.
- **camera_snapshot** — capture a single JPEG from the printer's chamber camera. Two transports wired in:
  - **TCP-on-6000** (per OpenBambuAPI `video.md`) for **A1, A1 mini, P1S, P1P**.
  - **RTSPS via ffmpeg** (`rtsps://bblp:<token>@<host>:322/streaming/live/1`) for **X1, X1 Carbon, X1E, P2S** and **H2, H2S, H2D, H2C, H2D Pro**. Verified live against Parker (H2S), Kingpin (H2D), and an X1C — all return real chamber JPEGs in ~1.5s. The H2 series wasn't documented upstream; root cause and fix recorded in `PROGRESS.md` ("H2 camera RESOLVED via RTSP").
  - Response includes a `transport` field so callers can tell which path produced the frame.
  - `experimental` flag from interim work is now a no-op (kept on the schema for compatibility).
  - Requires `ffmpeg` in `PATH` for the RTSP path; `ffmpeg_path` argument allows override.

### Fixed
- BambuStudio `--load-machine` flag replaced with the correct flag; 3MF inputs now accepted by `get_stl_info`.
- **H2/H2D mapping safety** — `print_3mf` now fails fast on H2 series pre-sliced jobs with declared filaments unless one of `ams_slots`, raw `ams_mapping`, or `auto_match_ams: true` is provided. Avoids sending an under-specified `project_file` that the printer accepts but does not visibly start. For H2/H2D, the embedded `slicerConfig.ams_mapping` parsed from the 3MF is no longer trusted (stale-metadata risk). Regression test locks in the recovered working H2 mapping shape.
- **SuperTack on CLI slicing** — `supertack_plate` is accepted on the pre-sliced print path (the only verified case) but rejected fast on the BambuStudio CLI auto-slice path because the CLI bed identifier is unverified and earlier attempts produced gcode that fell back to Cool Plate.

## [1.0.5] – prior release

Initial public release with core print, upload, slice, and status tooling.

[1.1.1]: https://github.com/rowbotik/bambu-printer-mcp/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/rowbotik/bambu-printer-mcp/compare/v1.0.5...v1.1.0
[1.0.5]: https://github.com/rowbotik/bambu-printer-mcp/releases/tag/v1.0.5
