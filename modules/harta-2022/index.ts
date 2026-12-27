// Reuse R1: the Cluj County map of the 2022 #30DayMapChallenge (Cluj Globe, its georeferenced texture) draped
// over today's terrain, the same contract as the old maps (istorie).
import { historicModule } from '@orizont3d/modules/istorie/index.ts';

export default historicModule('harta-2022', 'historic-2022',
  { ro: 'Harta județului din 2022', en: 'The county map of 2022' },
  { ro: 'Cum arată județul pe harta făcută în 2022, pe relieful de azi?', en: 'What does the county look like on the 2022 map, on today\'s terrain?' });
