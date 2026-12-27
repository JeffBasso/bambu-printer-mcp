export type SlicerKind = "bambustudio" | "orcaslicer" | string;
export interface ProfilePathOptions {
    slicerPath?: string;
    slicerType?: SlicerKind;
    env?: NodeJS.ProcessEnv;
    platform?: NodeJS.Platform;
    homedir?: string;
    exists?: (p: string) => boolean;
}
/** Candidate `profiles` dirs derived from the slicer executable path. */
export declare function profilesRootsFromSlicerPath(slicerPath: string, platform?: NodeJS.Platform): string[];
/** Standard install locations of the `profiles` dir for an OS. */
export declare function defaultProfilesRoots(platform?: NodeJS.Platform, env?: NodeJS.ProcessEnv, homedir?: string, slicerType?: SlicerKind): string[];
/** Every candidate `profiles` dir, in priority order (not filtered). */
export declare function profilesRootCandidates(opts?: ProfilePathOptions): string[];
/** Candidate `profiles/BBL` vendor dirs that exist, in priority order. */
export declare function findVendorRoots(opts?: ProfilePathOptions): string[];
/** First existing `profiles` dir, or null. */
export declare function resolveProfilesRoot(opts?: ProfilePathOptions): string | null;
/** Default slicer executable for the current OS (first that exists, else a sensible guess). */
export declare function defaultSlicerPath(platform?: NodeJS.Platform, env?: NodeJS.ProcessEnv, exists?: (p: string) => boolean): string;
