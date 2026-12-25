import { gpuParam } from './gpu-tier';

export const GPU_TIER_FLAG = 'gpu-tier';

/** True = the GPU tier for every visitor at launch; false = only on request. */
export const GPU_TIER_DEFAULT = true;

/** True when the GPU tier is on for this link: on at launch, else when the query string turns it on. */
export function gpuTierOn(search: string, byDefault: boolean = GPU_TIER_DEFAULT): boolean {
  if (byDefault || gpuParam(search)) return true;
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim().toLowerCase()).includes(GPU_TIER_FLAG);
}

/** Read once at load (the app rewrites the link as Play moves). */
export const GPU_TIER_ON = typeof window !== 'undefined' && !!window.location && gpuTierOn(window.location.search);

export const tierLevel = (level: number, on: boolean = GPU_TIER_ON): number => (on ? level : 0);
