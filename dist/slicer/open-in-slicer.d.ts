/**
 * Open a file in the Bambu Studio / OrcaSlicer GUI on the machine this server
 * runs on, without waiting for the window to close.
 *
 *   Windows  spawn "<...>\bambu-studio.exe" "<file>"   (detached, no shell)
 *   macOS    open -a "/Applications/BambuStudio.app" "<file>"
 *   Linux    spawn "<bambu-studio binary>" "<file>"     (detached)
 */
import { type SpawnOptions } from "child_process";
export interface OpenInSlicerOptions {
    filePath: string;
    slicerPath: string;
    platform?: NodeJS.Platform;
    spawn?: (command: string, args: string[], options: SpawnOptions) => {
        unref: () => void;
        pid?: number;
        on?: (event: string, cb: (...args: any[]) => void) => unknown;
    };
    exists?: (p: string) => boolean;
}
export interface OpenInSlicerPlan {
    command: string;
    args: string[];
    options: SpawnOptions;
}
/** The .app bundle that contains a macOS executable path, if any. */
export declare function macAppBundle(slicerPath: string): string | null;
/** Work out the command to run, without running it. */
export declare function planOpenInSlicer(opts: OpenInSlicerOptions): OpenInSlicerPlan;
/** Launch the slicer GUI with the file loaded and return immediately. */
export declare function openInSlicer(opts: OpenInSlicerOptions): {
    command: string;
    args: string[];
    pid?: number;
};
