// The title in the scene: the place's name, huge and condensed, standing as a wall in the 3D scene a little
// beyond the view's centre and facing the camera, so the towers in front cover parts of the letters ("CLUJ"
// behind the Cathedral, "MANHATTAN" behind Midtown). For the clips' title cards; off by default.
export interface SceneTitleLook { enabled: boolean; text: string; distance: number; height: number; color: string; opacity: number; condense: number; /** A halo round the letters in this colour (empty: none). */ halo?: string }
export const SCENE_TITLE: SceneTitleLook = { enabled: false, text: '', distance: 600, height: 220, color: '', opacity: 0.92, condense: 0.62 };

/** The title's text: the look's, else the place's name, in capitals. */
export const titleText = (look: Pick<SceneTitleLook, 'text'>, placeName: string): string => (look.text.trim() || placeName).toLocaleUpperCase('ro-RO');

/** Where the wall stands in the map's local metres (x east, y north) and how it turns (radians about the vertical):
 *  `distance` metres from the centre along the camera's bearing, facing back at the camera. */
export function titlePlacement(bearingDeg: number, distance: number): { x: number; y: number; rot: number } {
  const b = (bearingDeg * Math.PI) / 180;
  return { x: Math.sin(b) * distance, y: Math.cos(b) * distance, rot: -b };
}
