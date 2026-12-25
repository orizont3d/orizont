import { TASTE_RELIEF } from '../../taste-relief';

// The continuous surface of the food places (core/taste-relief.ts); off unless a step asks for it.
export const tasteRelief = () => ({ ...TASTE_RELIEF, breaks: [...TASTE_RELIEF.breaks], ramp: [...TASTE_RELIEF.ramp] });
