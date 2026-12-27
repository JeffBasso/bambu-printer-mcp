/**
 * Cross-platform discovery of Bambu Studio / OrcaSlicer install paths and
 * their bundled `profiles` directory (the folder that contains `BBL/`).
 *
 * Layouts:
 *   macOS   /Applications/BambuStudio.app/Contents/MacOS/BambuStudio
 *           /Applications/BambuStudio.app/Contents/Resources/profiles/BBL
 *   Windows C:\Program Files\Bambu Studio\bambu-studio.exe
 *           C:\Program Files\Bambu Studio\resources\profiles\BBL
 *   Linux   <install or AppImage-extracted dir>/bin/bambu-studio
 *           <install>/resources/profiles/BBL  (also share/BambuStudio/profiles)
 *
 * Resolution order for the profiles root:
 *   1. BAMBU_PROFILES_ROOT env (either the `profiles` dir or its `BBL` child)
 *   2. derived from SLICER_PATH / BAMBU_STUDIO_PATH
 *   3. standard installs for the current OS (Orca paths first when
 *      SLICER_TYPE is orcaslicer)
 */
import fs from "fs";
import os from "os";
import path from "path";

export type SlicerKind = "bambustudio" | "orcaslicer" | string;

export interface ProfilePathOptions {
  slicerPath?: string;
  slicerType?: SlicerKind;
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  homedir?: string;
  exists?: (p: string) => boolean;
}

const VENDOR = "BBL";

function pathFor(platform: NodeJS.Platform) {
  return platform === "win32" ? path.win32 : path.posix;
}

function normalizeRoot(p: string, platform: NodeJS.Platform): string {
  const P = pathFor(platform);
  const trimmed = p.replace(/[\\/]+$/, "");
  // Accept either ".../profiles" or ".../profiles/BBL".
  if (P.basename(trimmed).toUpperCase() === VENDOR) {
    return P.dirname(trimmed);
  }
  return trimmed;
}

/** Candidate `profiles` dirs derived from the slicer executable path. */
export function profilesRootsFromSlicerPath(
  slicerPath: string,
  platform: NodeJS.Platform = process.platform
): string[] {
  const P = pathFor(platform);
  const exeDir = P.dirname(slicerPath);
  const out: string[] = [];

  // macOS bundle: .../X.app/Contents/MacOS/X -> .../X.app/Contents/Resources/profiles
  const appIdx = slicerPath.indexOf(".app");
  if (appIdx !== -1) {
    const appRoot = slicerPath.slice(0, appIdx + 4);
    out.push(P.join(appRoot, "Contents", "Resources", "profiles"));
  }
  // Windows / portable: <exeDir>/resources/profiles
  out.push(P.join(exeDir, "resources", "profiles"));
  // Linux install: <prefix>/bin/bambu-studio -> <prefix>/resources/profiles
  out.push(P.join(exeDir, "..", "resources", "profiles"));
  // Linux share layouts
  out.push(P.join(exeDir, "..", "share", "BambuStudio", "profiles"));
  out.push(P.join(exeDir, "..", "share", "OrcaSlicer", "profiles"));
  // macOS fallback for a non-.app path next to Resources
  out.push(P.join(exeDir, "..", "Resources", "profiles"));

  return out.map((p) => P.normalize(p));
}

/** Standard install locations of the `profiles` dir for an OS. */
export function defaultProfilesRoots(
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
  homedir: string = os.homedir(),
  slicerType: SlicerKind = "bambustudio"
): string[] {
  const P = pathFor(platform);
  const bambu: string[] = [];
  const orca: string[] = [];

  if (platform === "win32") {
    const pf = [env["ProgramFiles"], env["ProgramW6432"], env["ProgramFiles(x86)"], "C:\\Program Files", "C:\\Program Files (x86)"]
      .filter((v): v is string => Boolean(v));
    const local = env["LOCALAPPDATA"] || P.join(homedir, "AppData", "Local");
    for (const base of [...new Set(pf)]) {
      bambu.push(P.join(base, "Bambu Studio", "resources", "profiles"));
      bambu.push(P.join(base, "BambuStudio", "resources", "profiles"));
      orca.push(P.join(base, "OrcaSlicer", "resources", "profiles"));
    }
    bambu.push(P.join(local, "Programs", "Bambu Studio", "resources", "profiles"));
    orca.push(P.join(local, "Programs", "OrcaSlicer", "resources", "profiles"));
  } else if (platform === "darwin") {
    for (const base of ["/Applications", P.join(homedir, "Applications")]) {
      bambu.push(P.join(base, "BambuStudio.app", "Contents", "Resources", "profiles"));
      bambu.push(P.join(base, "Bambu Studio.app", "Contents", "Resources", "profiles"));
      orca.push(P.join(base, "OrcaSlicer.app", "Contents", "Resources", "profiles"));
    }
  } else {
    bambu.push(
      "/opt/bambu-studio/resources/profiles",
      "/opt/BambuStudio/resources/profiles",
      "/usr/share/bambu-studio/profiles",
      "/usr/share/BambuStudio/profiles",
      "/usr/local/share/BambuStudio/profiles",
      P.join(homedir, ".local", "share", "BambuStudio", "profiles"),
      P.join(homedir, "squashfs-root", "resources", "profiles"),
      P.join(homedir, "Applications", "BambuStudio", "resources", "profiles"),
      "/var/lib/flatpak/app/com.bambulab.BambuStudio/current/active/files/share/BambuStudio/profiles",
      P.join(homedir, ".local", "share", "flatpak", "app", "com.bambulab.BambuStudio", "current", "active", "files", "share", "BambuStudio", "profiles")
    );
    orca.push(
      "/opt/OrcaSlicer/resources/profiles",
      "/usr/share/OrcaSlicer/profiles",
      P.join(homedir, ".local", "share", "OrcaSlicer", "profiles"),
      "/var/lib/flatpak/app/io.github.softfever.OrcaSlicer/current/active/files/share/OrcaSlicer/profiles"
    );
  }

  return slicerType === "orcaslicer" ? [...orca, ...bambu] : [...bambu, ...orca];
}

/** Every candidate `profiles` dir, in priority order (not filtered). */
export function profilesRootCandidates(opts: ProfilePathOptions = {}): string[] {
  const env = opts.env ?? process.env;
  const platform = opts.platform ?? process.platform;
  const homedir = opts.homedir ?? os.homedir();
  const slicerType = opts.slicerType ?? env["SLICER_TYPE"] ?? "bambustudio";
  const slicerPath = opts.slicerPath ?? env["BAMBU_STUDIO_PATH"] ?? env["SLICER_PATH"];

  const out: string[] = [];
  const override = env["BAMBU_PROFILES_ROOT"];
  if (override) out.push(normalizeRoot(override, platform));
  if (slicerPath) out.push(...profilesRootsFromSlicerPath(slicerPath, platform));
  out.push(...defaultProfilesRoots(platform, env, homedir, slicerType));
  return [...new Set(out)];
}

/** Candidate `profiles/BBL` vendor dirs that exist, in priority order. */
export function findVendorRoots(opts: ProfilePathOptions = {}): string[] {
  const platform = opts.platform ?? process.platform;
  const P = pathFor(platform);
  const exists = opts.exists ?? fs.existsSync;
  return profilesRootCandidates(opts)
    .map((root) => P.join(root, VENDOR))
    .filter((dir) => exists(dir));
}

/** First existing `profiles` dir, or null. */
export function resolveProfilesRoot(opts: ProfilePathOptions = {}): string | null {
  const platform = opts.platform ?? process.platform;
  const P = pathFor(platform);
  const vendor = findVendorRoots(opts)[0];
  return vendor ? P.dirname(vendor) : null;
}

/** Default slicer executable for the current OS (first that exists, else a sensible guess). */
export function defaultSlicerPath(
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
  exists: (p: string) => boolean = fs.existsSync
): string {
  const candidates: string[] = [];
  if (platform === "win32") {
    const pf = [env["ProgramFiles"], "C:\\Program Files"].filter((v): v is string => Boolean(v));
    for (const base of pf) candidates.push(path.win32.join(base, "Bambu Studio", "bambu-studio.exe"));
  } else if (platform === "darwin") {
    candidates.push("/Applications/BambuStudio.app/Contents/MacOS/BambuStudio");
  } else {
    candidates.push("/usr/bin/bambu-studio", "/opt/bambu-studio/bin/bambu-studio", "/usr/local/bin/bambu-studio");
  }
  return candidates.find((c) => exists(c)) ?? candidates[0];
}
