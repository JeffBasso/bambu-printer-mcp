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

## 3. Layout
- One project, one plate per print run. Biggest or riskiest parts first, and parts that depend on a measurement (for example the real size of a bought latch) last.
- Use auto-arrange for spacing only, after orientation is set. Leave at least 5 mm between parts and keep everything inside the bed's usable area (H2C: about 325 × 320 mm, single nozzle).
- Flag any part too big for the bed instead of scaling it.

## 4. Supports
- Look for overhangs steeper than about 50° from vertical and for long unsupported bridges.
- Add supports only where needed. Use tree supports, from the build plate only when that's possible.
- Keep supports off sealing faces, gasket grooves, mating faces and seats (the surfaces that must stay clean to fit or seal).
- List which parts got supports and where.

## 5. Slice with the right profiles
- Printer profile: the real model, for example "Bambu Lab H2C 0.4 nozzle". Set `BAMBU_MODEL` to match, and don't let the profile fall back to another printer.
- Filament profile: the loaded material, for example "Bambu PETG Basic @BBL H2C". Process: 0.20 mm Standard unless the part needs otherwise.
- Check the bed plate type in the slice against the plate actually on the printer.

## 6. Pre-flight checks on the printer
- `get_printer_status`: the printer is idle (no job running), there are no HMS errors, and nothing it reports conflicts with the slice.
- Filament: find the tray the slice uses (`get_printer_filaments` / status `ams[].tray[]`). Its type must match the slice, and the remaining amount must cover the slice's filament estimate with at least 10% margin. Remaining = `remain`% × spool weight. If it's short, don't start; report the shortfall.
- If that AMS unit is drying, say so. Drying and printing from the same unit can conflict.
- `camera_snapshot`: the bed is clear and the plate is seated. Look at the picture; don't assume.
- The slicer and upload tools read files on the person's PC, so the project must be in a folder connected to the session.
- If slicing fails, read the error: it names the exit code, `result.json` message and the profile folders searched. A missing profiles folder means `SLICER_PATH` is wrong or `BAMBU_PROFILES_ROOT` needs setting.

## 7. Preview, then wait for "go" (default for every print)
- Slice with `output_dir` set to the person's prints folder (a folder connected to the session, for example `C:\Users\<you>\Prints`) and a clear `output_name` such as `<project> plate 1 sliced.3mf`.
- Call `open_in_slicer` with that file. Bambu Studio opens on their computer; tell them to switch to the Preview tab to check layers, supports, print time and filament.
- Also give a clickable link to the file (`computer://` with the Windows path, spaces as `%20`), after confirming the file exists.
- Report the time and filament estimate and the pre-flight results, then STOP. Do not call `print_3mf` until the person says go for this plate.

## 8. Start, only with a go-ahead
- The person must have said to print this plate after seeing the preview. A go-ahead covers the plates they named, not the whole project.
- Upload and start the named plate (`print_3mf` with the plate number and AMS mapping).
- Confirm with `get_printer_status` that the state is printing, then report the plate, the estimated time and the filament use.
- Take a `camera_snapshot` once the first layer is down and share it.

## 9. After each plate
- Ask how the part fits before the next plate goes, especially for test or dry-run prints.
- Record any change (orientation, tolerance, supports) so the next run of the same plate starts from the fix.

## Things this server can't do
- Live video can't go to a web page or artifact: the camera stream is RTSPS on the local network. Use snapshots, or Bambu Studio's Device tab or Bambu Handy for live view.
- Opening the AMS HT lid can end a running dry. Recheck the drying state with `get_printer_status` after anyone handles the spool, and restart it if needed.

## Never put in a file or commit
The printer's IP address, serial number or access code. These live in the MCP server's environment only.
