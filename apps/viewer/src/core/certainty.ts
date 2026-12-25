// How certain a layer is, on the four steps planners use for what may happen (the uncertainty log of transport
// appraisal): near certain, more than likely, reasonably foreseeable, hypothetical. A recorded or measured layer is
// near certain; a model on measured data more than likely; an estimate resting on assumed figures reasonably
// foreseeable; an illustration or a what-if hypothetical. A module says its step (`certainty`); a model that does not
// say is "more than likely". The step is shown only below "near certain": the measured map stays as it is.
import type { OdModule } from './module';
import type { Lang } from './types';

export const CERTAINTY_STEPS = ['near', 'likely', 'foreseeable', 'hypothetical'] as const;
export type Certainty = (typeof CERTAINTY_STEPS)[number];

export const CERTAINTY_TEXT: Record<Lang, Record<Certainty, [string, string]>> = {
  ro: {
    near: ['Aproape sigur', 'măsurat sau înregistrat'],
    likely: ['Mai probabil decât nu', 'un model pe date măsurate'],
    foreseeable: ['Rezonabil de prevăzut', 'o estimare pe cifre presupuse'],
    hypothetical: ['Ipotetic', 'o ilustrare, un "ce-ar fi dacă"'],
  },
  en: {
    near: ['Near certain', 'measured or recorded'],
    likely: ['More than likely', 'a model on measured data'],
    foreseeable: ['Reasonably foreseeable', 'an estimate on assumed figures'],
    hypothetical: ['Hypothetical', 'an illustration, a what-if'],
  },
};

export function certaintyStep(mod: Pick<OdModule, 'certainty' | 'simulation'>): Certainty {
  return mod.certainty ?? (mod.simulation ? 'likely' : 'near');
}
