import { useEffect, useState } from 'react';
import { setDefaultClicks } from '../core/map-clicks';
import type { Map as MLMap } from 'maplibre-gl';
import { type Story } from '../core/stories';
import { buildingAt, clearChosen, setChosen as lightBuilding, visibleBuildings, watchBuildings } from '../map/building-pick';
import { chosenTarget } from '../core/step-chosen';
import type { BuildingProps, ChosenBuilding } from '../core/building-card';
import type { FxValues } from '../core/fx';

export type { ChosenBuilding };

/** A building picked on the map: a click opens its card, with the buildings in view for Previous and Next. A story
 *  may keep the map's own clicks off (`mapClicks: 'story'`). */
export function useBuildingPick({ mapInst, buildingsKey, accentGraphic, toolOpen, story }: { mapInst: MLMap | null; buildingsKey: string | null; accentGraphic: string; toolOpen: boolean; story: Story | null | undefined }) {
  // The chosen building (points 29, 83): its card, the buildings in view for Previous / Next, lit on the map.
  const [chosen, setChosen] = useState<{ list: { props: BuildingProps; at: [number, number] }[]; i: number } | null>(null);
  const asCard = (f: { properties: Record<string, unknown> | null; geometry: GeoJSON.Geometry }) => {
    const g = f.geometry.type === 'Polygon' ? f.geometry.coordinates[0] : f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates[0][0] : [];
    const at = g.reduce((a, p) => [a[0] + p[0] / g.length, a[1] + p[1] / g.length], [0, 0]) as [number, number];
    return { props: (f.properties ?? {}) as BuildingProps, at };
  };
  const chooseFrom = (id?: string) => {
    if (!mapInst) return;
    const list = visibleBuildings(mapInst).map(asCard);
    if (!list.length) return;
    setChosen({ list, i: Math.max(0, id ? list.findIndex((b) => String(b.props.id) === id) : 0) });
  };
  // A story may keep the map's own clicks off
  const storyClicksOnly = !!story && story.mapClicks === 'story';
  useEffect(() => { setDefaultClicks(!storyClicksOnly); if (storyClicksOnly) setChosen(null); return () => setDefaultClicks(true); }, [storyClicksOnly]);
  useEffect(() => {
    if (!mapInst || !buildingsKey || toolOpen || storyClicksOnly) return;
    return watchBuildings(mapInst, buildingsKey, accentGraphic, (f) => chooseFrom(String(f.properties?.id ?? '')));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapInst, buildingsKey, accentGraphic, toolOpen, storyClicksOnly]);
  return { chosen, setChosen, chooseFrom };
}

/** The building lit on the map: the card's, else the one the story step names (by id, or by a point once its tiles
 *  are loaded). */
export function useChosenLight({ stepOwn, mapInst, buildingsKey, chosen, accentGraphic, quizOpen, looks }: { stepOwn: Story['steps'][number] | undefined; mapInst: MLMap | null; buildingsKey: string | null; chosen: ChosenBuilding; accentGraphic: string; quizOpen: boolean; looks: FxValues }) {
  // The step's one object (F14): a building id at once, a point once the tiles under it are loaded (after the flight).
  const [stepPick, setStepPick] = useState<string | null>(null);
  const stepChosen = stepOwn?.chosen;
  useEffect(() => {
    const target = chosenTarget(stepChosen);
    // eslint-disable-next-line react/set-state-in-effect -- the state is reset with what the effect follows
    if (!target || !mapInst || !buildingsKey) { setStepPick(null); return; }
    if ('id' in target) { setStepPick(target.id); return; }
    setStepPick(null);
    const find = () => { const id = buildingAt(mapInst, buildingsKey, target.at); if (id) { setStepPick(id); mapInst.off('idle', find); } };
    find();
    mapInst.on('idle', find);
    return () => { mapInst.off('idle', find); };
  }, [mapInst, buildingsKey, stepChosen]);
  useEffect(() => {
    if (!mapInst || !buildingsKey) return;
    const b = chosen?.list[chosen.i];
    // The card's building wins over the step's; the quiz lights its own building, so neither clears it while it is open.
    const id = b ? String(b.props.id ?? '') : stepPick;
    if (id) lightBuilding(mapInst, buildingsKey, id, accentGraphic, looks.chosen); else if (!quizOpen) clearChosen(mapInst);
    const edge = looks.chosen.edge;
    void import('../map/three-layers').then((tl) => tl.setChosenEdges(mapInst, id && !quizOpen ? id : null, accentGraphic, edge));
  }, [mapInst, buildingsKey, chosen, stepPick, accentGraphic, quizOpen, looks.chosen]);
}
