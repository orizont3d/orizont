// The licence switches of the modeled height steps. ONE file, read by the pipeline too: licence-switches.json. Off =
// the step gives no height: the building is "unknown" (9 m, said so) and the step is not credited. check:public
// (scripts/check-public-heights.mjs) fails when a public data manifest counts heights from an off step.
import switches from './licence-switches.json';

/** The modeled height steps that sit behind a licence switch (the cascade's ids, as in h_src). */
export const SWITCHED_HEIGHT_STEPS = ['ua', 'globfp'] as const;
export type SwitchedHeightStep = (typeof SWITCHED_HEIGHT_STEPS)[number];
export type LicenceSwitches = Record<SwitchedHeightStep, boolean>;

/** As committed: ua on (tier A), globfp OFF (licence of the files unconfirmed). */
export const LICENCE_SWITCHES: LicenceSwitches = { ua: switches.ua === true, globfp: switches.globfp === true };

/** The global registry's height-step ids (layer-cascade/global-registry.json) for the same steps. */
export const REGISTRY_HEIGHT_ID: Record<string, SwitchedHeightStep> = { 'urban-atlas-bbh': 'ua', '3d-globfp': 'globfp' };

/** False only for a switched step whose switch is off; any other step (OSM, unknown) is not behind a switch. */
export function heightStepLicensed(step: string, sw: LicenceSwitches = LICENCE_SWITCHES): boolean {
  const k = (REGISTRY_HEIGHT_ID[step] ?? step) as SwitchedHeightStep;
  return (SWITCHED_HEIGHT_STEPS as readonly string[]).includes(k) ? sw[k] === true : true;
}

/** The switched steps that are off (their heights must not be shown or shipped). */
export const offHeightSteps = (sw: LicenceSwitches = LICENCE_SWITCHES): SwitchedHeightStep[] => SWITCHED_HEIGHT_STEPS.filter((k) => !sw[k]);
