# bambu-printer-mcp

## Release Rules

- **Always bump the npm version** (`npm version patch`) and `npm publish` after any change that gets pushed to main -- code, docs, config, anything.
- Commit the version bump and push it as part of the same push.

## Changelog & Release Notes

- **Every commit that changes src/, scripts/, or printer behavior must include a CHANGELOG.md entry** under the `## Unreleased` heading.
- Entries go under the appropriate subsection (`### Added`, `### Fixed`, `### Changed`, `### Removed`, `### Known issues`).
- Each entry is a bullet describing what changed and why, in present tense. Include PR/issue links when relevant.
- If the commit is a standalone CHANGELOG update (e.g. retroactive entry for a prior commit), the commit message should start with `docs(changelog):`.
- **When cutting a release** (bump + push to main), create a GitHub Release with the accumulated `## Unreleased` entries as the body:
  ```
  gh release create v<version> --title "v<version>" --notes "$(cat CHANGELOG.md | awk '/^## Unreleased/{flag=1; next} /^## \[/{flag=0} flag' | sed '/^$/d')"
  ```
  This extracts everything under `## Unreleased` (stopping at the next `##` heading) and passes it as the release body.

## Build & Test

- `npm run build` must pass clean (zero tsc errors) before committing.
- `node --test tests/behavior.test.mjs` must pass 4/4 before pushing.
- Tests use the compiled `dist/index.js` -- always build before testing.

## Architecture

- Bambu-only fork of mcp-3D-printer-server. No OctoPrint/Klipper/Duet/Repetier/Prusa/Creality.
- Transports: stdio (default) and streamable-http.
- Printer communication: MQTT (port 8883) for commands/status, FTPS (port 990) for file ops.
- Uses `basic-ftp` directly (not bambu-js) for uploads to avoid double-path bug.
- Uses `bambu-node` directly for MQTT project_file command (not bambu-js) for correct AMS mapping.

## Slicing notes

- BambuStudio's CLI doesn't resolve `inherits`; profiles are flattened before `--load-settings` (`BAMBU_CLI_FLATTEN`, default on). Flattening keeps `extruder_printable_area` and `wrapping_exclude_area`.
- Profiles are found from `BAMBU_PROFILES_ROOT`, then next to `SLICER_PATH`, then per-OS installs. Never hard-code Mac paths.
- H2C/H2D are dual-nozzle: right nozzle x 25–330, left x 0–325, y 0–320, keep-out at x 145–251, y 310–326. Always send `--filament-map-mode Manual --filament-map` (else -66).
- -50 = no object fully inside the build volume clipped to its nozzle's area. The CLI force-arranges STLs unless `--arrange 0`, and its arrange ignores the nozzle area, so long parts fail. `sliceWithH2Placement` lets the slicer try first, then places the part itself (Z rotation only, inside the chosen nozzle's area, clear of the keep-out) and retries with `--arrange 0`. Don't add a blind `--rotate`.
- Stay on the nozzle that holds the loaded filament; don't switch heads to make a part fit.
- Slice STLs only; the CLI can't parse hand-built 3MFs (-6). Multi-part plates come from `extra_stl_paths`.
- STLs carry no per-part settings: pass `walls`/`infill` (patched into a temp copy of the process profile) or the preset's 2 walls / 15% apply.
- Flattening must resolve `include`: H2C/H3C machine and some filament profiles keep their G-code in "template" profiles. Losing them gives generic G-code with no filament load.
- Every slice is checked (`gcode-check.ts`): Bambu start block for the model, filament load before layer 1, first-layer temp from the filament profile. Never bypass this to print.
- After slicing, `open_in_slicer` shows the result in the GUI; never print without an explicit go-ahead.

## Safety

- `BAMBU_MODEL` is required for any print operation. The server uses MCP elicitation to ask if missing.
- Never skip model validation -- wrong model = wrong G-code = potential hardware damage.
