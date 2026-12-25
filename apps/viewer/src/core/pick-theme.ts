import { isLocId } from './loc-id';

export function themeForPick(fromHome: boolean, id: string, current: string, placeDefault: string): string {
  if (fromHome) return 'noapte';
  return isLocId(id) && current ? current : placeDefault;
}
