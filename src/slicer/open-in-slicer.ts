/**
 * Open a file in the Bambu Studio / OrcaSlicer GUI on the machine this server
 * runs on, without waiting for the window to close.
 *
 *   Windows  spawn "<...>\bambu-studio.exe" "<file>"   (detached, no shell)
 *   macOS    open -a "/Applications/BambuStudio.app" "<file>"
 *   Linux    spawn "<bambu-studio binary>" "<file>"     (detached)
 */
import { spawn as nodeSpawn, type SpawnOptions } from "child_process";
import fs from "fs";
import path from "path";

export interface OpenInSlicerOptions {
  filePath: string;
  slicerPath: string;
  platform?: NodeJS.Platform;
  spawn?: (command: string, args: string[], options: SpawnOptions) => { unref: () => void; pid?: number; on?: (event: string, cb: (...args: any[]) => void) => unknown };
  exists?: (p: string) => boolean;
}

export interface OpenInSlicerPlan {
  command: string;
  args: string[];
  options: SpawnOptions;
}

/** The .app bundle that contains a macOS executable path, if any. */
export function macAppBundle(slicerPath: string): string | null {
  const idx = slicerPath.indexOf(".app");
  return idx === -1 ? null : slicerPath.slice(0, idx + 4);
}

/** Work out the command to run, without running it. */
export function planOpenInSlicer(opts: OpenInSlicerOptions): OpenInSlicerPlan {
  const platform = opts.platform ?? process.platform;
  const filePath = platform === "win32" ? path.win32.resolve(opts.filePath) : path.posix.resolve(opts.filePath);
  const options: SpawnOptions = {
    detached: true,
    stdio: "ignore",
    shell: false,
    windowsHide: false,
  };

  if (platform === "darwin") {
    const app = macAppBundle(opts.slicerPath);
    if (app) {
      return { command: "open", args: ["-a", app, filePath], options };
    }
    return { command: opts.slicerPath, args: [filePath], options };
  }

  // Windows and Linux: run the slicer binary directly with the file argument.
  // Args array + shell:false keeps paths with spaces intact.
  return { command: opts.slicerPath, args: [filePath], options };
}

/** Launch the slicer GUI with the file loaded and return immediately. */
export function openInSlicer(opts: OpenInSlicerOptions): { command: string; args: string[]; pid?: number } {
  const exists = opts.exists ?? fs.existsSync;
  if (!exists(opts.filePath)) {
    throw new Error(`File not found: ${opts.filePath}`);
  }
  const platform = opts.platform ?? process.platform;
  const app = platform === "darwin" ? macAppBundle(opts.slicerPath) : null;
  if (!exists(app ?? opts.slicerPath)) {
    throw new Error(
      `Slicer not found at ${app ?? opts.slicerPath}. Set SLICER_PATH to Bambu Studio's executable ` +
        `(Windows: C:\\Program Files\\Bambu Studio\\bambu-studio.exe).`
    );
  }
  const plan = planOpenInSlicer(opts);
  const spawn = opts.spawn ?? nodeSpawn;
  const child = spawn(plan.command, plan.args, plan.options);
  child.on?.("error", (err: unknown) => {
    console.error(`[open_in_slicer] failed to launch: ${String(err)}`);
  });
  child.unref();
  return { command: plan.command, args: plan.args, pid: child.pid };
}
