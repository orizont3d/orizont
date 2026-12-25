// Reuse R2: a sheet of the series S topographic map of Cluj (1:200,000) from the 2021 challenge, a new stop among
// the old maps (the same contract as istorie); its year is not confirmed and the title says so.
import { historicModule } from '../istorie/index.ts';

export default historicModule('istorie-200k', 'historic-s-200k',
  { ro: 'Harta seria S, 1:200.000', en: 'Series S map, 1:200,000' },
  { ro: 'Cum arată Clujul pe foaia la 1:200.000?', en: 'What does Cluj look like on the 1:200,000 sheet?' });
