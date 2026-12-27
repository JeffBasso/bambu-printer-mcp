---
name: bambu-print-prep
description: Prepare, check and start a print on a Bambu Lab printer through the bambu-printer MCP server — plate layout, orientation, supports, filament, bed check, then start and confirm. Use whenever a part or plate is about to be sliced or sent to the printer.
---

# Bambu print prep

A checklist for every print sent through the `bambu-printer` MCP tools. Work through it in order. Nothing goes to the printer until every check passes and the person has said to print.

## 1. Know what's being printed
- Get the parts from the source model (a CAD export, STL or 3MF). Export printed parts only. Leave out bought hardware (screws, nuts, rods, O-rings, gaskets, latches).
- Note each part's material and print settings from its notes: walls, infill, and whether it goes in TPU instead of the main material. TPU parts get their own plate.
- Note the quantity of each part.

## 2. Orientation: face down on purpose
- Put each part on the face the designer chose for printing (a `print_bed` frame in the model, or the part's notes). Don't take the slicer's lay-flat by default. Parts that carry a pull (latch ears, catches, hinges, clips) are oriented so the layers run along the load, and lay-flat can undo that.
- Check that every part sits at z = 0, with nothing floating, tilted or sunk into the bed.

## 3. Layout: plates come from the slicer, never by hand
- Never hand-assemble a 3MF or edit its XML. Bambu Studio can't parse hand-built projects (result code -6). Every plate is built by the slicer from STLs.
- Export each printed part as an STL with its print orientation already baked in (face down as in step 2).
- One plate per print run: slice the plate's first STL with `slice_stl` and pass the rest in `extra_stl_paths`. The slicer arranges them (`arrange` defaults to true) and writes a real Bambu Studio project. Biggest or riskiest parts first; parts that depend on a measurement (for example the real size of a bought latch) last.
- Keep everything inside the bed, and see "H2C/H2D dual-nozzle layout" below.
- Flag any part too big for the bed instead of scaling it.

### H2C/H2D dual-nozzle layout
- Each nozzle reaches only part of the bed. Right nozzle (fed by AMS 0): x 25–330. Left nozzle (fed by the AMS HT): x 0–325. Both: y 0–320. The strip both reach is 300 mm wide. There's also a keep-out zone at the back middle, x 145–251, y 310–326 (`wrapping_exclude_area`).
- Stay on the nozzle that holds the loaded filament. Don't switch heads to make a part fit.
- Lay long parts front to back (along Y). The full 320 mm depth is reachable, the width isn't. Keep them clear of the back keep-out zone (y under 310 in the middle).
- Let the slicer try first: `slice_stl` runs Bambu Studio's own arrange. If that returns -50, `auto_place` (on by default) places the part itself, Z rotation only, never off its print face, inside the chosen nozzle's area and clear of the keep-out, then slices again with `--arrange 0`. The notes say where it went.
- What -50 means: "One of the plate is empty or has no object fully inside it": no object is fully inside the build volume clipped to its nozzle's reach. The CLI always auto-arranges STLs unless `--arrange 0`, and that arrange ignores the per-nozzle area, so a long part (the 305 mm IH454 base) lands half a millimetre outside it. The GUI places it fine, which is why it "fits" there.
- If you place a part yourself, bake the position into the STL and pass `arrange: false`.
- Flattening: the server flattens the machine/process/filament JSONs (they use `inherits`), which keeps `extruder_printable_area` and the keep-out zone. Leave `BAMBU_CLI_FLATTEN` on.
- A single filament never builds a prime tower, so it doesn't take bed space here; with two filaments on different nozzles, leave room for it.
- Slice STLs only, never a hand-built 3MF (-6).

## 4. Supports
- Look for overhangs steeper than about 50° from vertical and for long unsupported bridges.
- Add supports only where needed, with the `supports` option (`none` / `normal` / `tree`) and `supports_build_plate_only`. Use tree supports, from the build plate only when that's possible. That's the right setting for small ledges like the hinge bosses on the IH454 base's front edge.
- Design out big support jobs instead: a flat bottom face prints with no supports, so features sticking out below the print face (like locating collars) are better made as separate pieces.
- Keep supports off sealing faces, gasket grooves, mating faces and seats (the surfaces that must stay clean to fit or seal).
- List which parts got supports and where.

## 5. Nozzle and extruder
- `get_nozzles` lists the installed nozzles: the two extruder positions and, on the H2C, the hotend rack (ids 16+). Each has a diameter, flow (standard / high_flow), material and wear.
- Pick `nozzle_diameter` and `nozzle_volume_type` to suit the part: 0.4 mm standard is the default for PETG/PLA/ASA; 0.6 high-flow for big, fast parts; 0.2 for fine detail. The slice checks the choice against what's installed and says if the nozzle is in the rack (the printer swaps it in).
- Abrasive filaments (CF, GF, PPA, PPS, glow, wood, metal fill) need a hardened-steel nozzle. The slice warns if none of the matching nozzles is hardened.
- Dual-nozzle printers: each filament is mapped to the nozzle its AMS feeds (read from the printer), else the right nozzle. Override with `extruder` (left/right) or `filament_map` (e.g. `1,2`). Without a map the CLI can fail with -66.

## 6. Slice with the right profiles
- Printer profile: the real model, for example "Bambu Lab H2C 0.4 nozzle". Set `BAMBU_MODEL` to match, and don't let the profile fall back to another printer.
- Filament profile: the loaded material, for example "Bambu PETG Basic @BBL H2C". Process: 0.20 mm Standard unless the part needs otherwise.
- Check the bed plate type in the slice against the plate actually on the printer.
- Walls and infill: an STL carries no per-part settings, so the slice uses the preset's 2 walls and 15% infill unless you pass `walls` and `infill`. Test or dry-run prints can stay at the preset; real parts get their own values (for example `walls: 4, infill: 40` for the IH454 structural parts in ASA).
- Verify the start G-code and filament load before printing. The server checks every slice: the G-code must start with Bambu's machine block for this printer (`;===== machine: H2C ...`), load filament (`M620 S<n>A` / `T<n>`) before layer 1, and set the filament profile's first-layer nozzle temperature (for example 245 °C for PETG Basic on the H2C). A slice that fails is deleted. Never print a file that fails, an old copy of it, or anything showing `G29 ;Home` or "Draw the first line" purge comments: that is generic G-code that heats up and prints with no filament loaded.

## 7. Pre-flight checks on the printer
- `get_printer_status`: the printer is idle (no job running), there are no HMS errors, and nothing it reports conflicts with the slice.
- Filament: find the tray the slice uses (`get_printer_filaments` / status `ams[].tray[]`). Its type must match the slice, and the remaining amount must cover the slice's filament estimate with at least 10% margin. Remaining = `remain`% × spool weight. If it's short, don't start; report the shortfall.
- If that AMS unit is drying, say so. Drying and printing from the same unit can conflict.
- `camera_snapshot`: the bed is clear and the plate is seated. Look at the picture; don't assume.
- The slicer and upload tools read files on the person's PC, so the project must be in a folder connected to the session.
- If slicing fails, read the error: it names the exit code, `result.json` message and the profile folders searched. A missing profiles folder means `SLICER_PATH` is wrong or `BAMBU_PROFILES_ROOT` needs setting.
- Return code -6 means the input 3MF wasn't written by Bambu Studio: slice the STLs instead. -66 means a filament can't reach its part from the mapped nozzle: set `extruder`/`filament_map` or rotate the part.

## 8. Preview, then wait for "go" (default for every print)
- Slice with `output_dir` set to the person's prints folder (a folder connected to the session, for example `C:\Users\<you>\Prints`) and a clear `output_name` such as `<project> plate 1 sliced.3mf`.
- Call `open_in_slicer` with that file. Bambu Studio opens on their computer; tell them to switch to the Preview tab to check layers, supports, print time and filament.
- Also give a clickable link to the file (`computer://` with the Windows path, spaces as `%20`), after confirming the file exists.
- Report the time and filament estimate and the pre-flight results, then STOP. Do not call `print_3mf` until the person says go for this plate.

## 9. Start, only with a go-ahead
- The person must have said to print this plate after seeing the preview. A go-ahead covers the plates they named, not the whole project.
- Upload and start the named plate (`print_3mf` with the plate number and AMS mapping).
- Confirm with `get_printer_status` that the state is printing, then report the plate, the estimated time and the filament use.
- Take a `camera_snapshot` once the first layer is down and share it.

## 10. After each plate
- Ask how the part fits before the next plate goes, especially for test or dry-run prints.
- Record any change (orientation, tolerance, supports) so the next run of the same plate starts from the fix.

## Using the sherlopecs bambu-mcp server (now the main one)
The same checklist applies; these are its tools for each step. Every printer command needs `confirm=true`; starting a print also needs `plate_clear=true`, which you only set after looking at a fresh camera picture.
- Setup check: `bambu_env` (Studio, presets, templates), `printer_status` (AMS units and which nozzle each feeds, spool %, drying, nozzles, HMS decoded).
- Template: slicing an STL needs a template captured once from an H2C project saved in Studio (`template_capture`). Use it for every plate so Studio's own settings and real start G-code are used.
- Build and slice: `project_build` (STLs onto a plate from the template), `project_set` (supports, walls, infill), `slice_project`.
- Check the result: `gcode_summary` / `gcode_query` (time, grams, first-layer temp, filament load), `gcode_layer_image` for a quick look.
- Preview (default, every print): `studio_open` the sliced file so Bambu Studio pops up on the person's screen with the Preview tab, give them the path too, and WAIT for an explicit "go".
- Pre-flight: `print_preflight` (filament on the right nozzle, reach, AMS match), `printer_camera` for the bed.
- Print: `printer_upload` then `print_start` (confirm + plate_clear). Then `printer_status` to confirm it is running, and a camera picture once the first layer is down.
- Errors: `hms_lookup`. Drying: `ams_dry`.
- Gaps on the H2C: not tested on it by the author, no nozzle-rack selection, no final start-G-code check (verify with `gcode_query` yourself: real Bambu start block, M620/T load before layer 1, first-layer temp matching the filament).

## Things this server can't do
- Live video can't go to a web page or artifact: the camera stream is RTSPS on the local network. Use snapshots, or Bambu Studio's Device tab or Bambu Handy for live view.
- Opening the AMS HT lid can end a running dry. Recheck the drying state with `get_printer_status` after anyone handles the spool, and restart it if needed.

## Never put in a file or commit
The printer's IP address, serial number or access code. These live in the MCP server's environment only.
