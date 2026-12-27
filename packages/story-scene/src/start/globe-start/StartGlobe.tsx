// The start globe on the page: React mounts the running globe (engine.ts) into its stage and keeps around it the
// poster until the first frames, the corner credit, the signature and the cities' names (buttons over the canvas).
// The Sun is the one of the moment in the link (utils/sun.ts), set at each render as before.
import "./start-globe.css";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { setGlobeMoment } from "./utils/sun";
import type { HomeCity } from "./city-markers";
import { CityLabels } from "./city-labels";
import type { HandoffCamera, Lang } from "@orizont3d/viewer/core/types";
import { startCredit } from "@orizont3d/viewer/core/start-credit";
import { GlobePoster } from "./poster";
import { mountStartGlobe, type StartGlobeEngine } from "./engine";
import type { SceneLoadedPart } from "./scene/globe-scene";
import { PUBLIC } from "@orizont3d/viewer/core/public-build";
import { drawnLayers, liveCredit, type GlobeImage, type LiveGlobe } from "./live-globe-data";

/** `still`: no slow turn (only=map, reduced motion). `pointPick` (flag `loc`): any point of the globe can be picked;
 *  it lands with the id `loc:<lat>,<lng>`. `start`: the opening point, read once (the Atlantic without one). */
interface Props { start?: { lng: number; lat: number }; when: Date | null; cities?: HomeCity[]; onPick?: (id: string, from?: HandoffCamera) => void; still?: boolean; accent?: string; lang?: Lang; pointPick?: boolean;
  /** The global view's layers and data (`?global=1`, its panel open): drawn on the globe (live-overlay.ts); none without. */
  live?: LiveGlobe | null }

function StartGlobe({ start, when, cities = [], onPick = () => {}, still = false, accent, lang = "en", pointPick = false, live = null }: Props) {
  // The moment from the link.
  setGlobeMoment(when);
  const stage = useRef<HTMLDivElement>(null);
  const globe = useRef<StartGlobeEngine | null>(null);
  // The latest pick, read at the landing: a new callback from the page does not remount the globe.
  const pick = useRef(onPick);
  pick.current = onPick;
  const labels = useRef(new Map<string, HTMLButtonElement>());
  // The props the globe starts with; later ones go through update().
  const initial = useRef({ cities, accent, still, start });
  // The poster stays until the globe's textures are in and two frames are drawn; then it fades and goes.
  const [ready, setReady] = useState(false);
  const [posterGone, setPosterGone] = useState(false);
  const onLoaded = useCallback((part: SceneLoadedPart) => { if (part === "globe") requestAnimationFrame(() => requestAnimationFrame(() => setReady(true))); }, []);
  useEffect(() => { if (!ready) return; const t = window.setTimeout(() => setPosterGone(true), 700); return () => window.clearTimeout(t); }, [ready]);
  // The globe itself, mounted once (its canvas, context and loop go with the page).
  useEffect(() => {
    const g = mountStartGlobe(stage.current!, { ...initial.current, labels, onLoaded, onArrive: (id, from) => pick.current(id, from) });
    globe.current = g;
    return () => { g.dispose(); globe.current = null; };
  }, [onLoaded]);
  useEffect(() => { globe.current?.update({ cities, accent, still }); }, [cities, accent, still]);
  // The point pick (flag `loc`): a click or Enter anywhere on the globe; its code is loaded only when the flag is on.
  useEffect(() => {
    if (!pointPick) return;
    let off = () => {}, gone = false;
    // the public build: the click goes through globe-click.ts below (a place's dot first), this keeps the keys
    void import("./point-pick").then(({ attachPointPick }) => { if (!gone && globe.current) off = attachPointPick(globe.current, lang, { click: !PUBLIC }); });
    return () => { gone = true; off(); };
  }, [pointPick, lang]);
  // In the public build a click anywhere on the Earth answers, and the globe keeps its places clear of the left panel
  // (globe-start/globe-click.ts). With the point pick (flag `loc`, on in the public build) an empty spot opens the
  // point's own map, through `openPoint` (globe-click.ts emptyGlobeClick: the globe's flight to the point, then its
  // map); the note "No map stories here yet" only where the point cannot be opened.
  const citiesNow = useRef(cities);
  useEffect(() => { citiesNow.current = cities; }, [cities]);
  useEffect(() => {
    if (!PUBLIC) return;
    let off = () => {}, gone = false;
    void Promise.all([import("./globe-click"), pointPick ? import("./point-pick") : null]).then(([{ attachGlobeClick }, pp]) => {
      const g = globe.current;
      if (gone || !g) return;
      off = attachGlobeClick(g, { lang, cities: () => citiesNow.current, openPoint: pp ? ({ lat, lng }) => pp.askPoint(g.flight, lat, lng) : undefined });
    });
    return () => { gone = true; off(); };
  }, [lang, pointPick]);
  const overlay = useRef<import("./live-overlay").LiveOverlay | null>(null);
  const liveNow = useRef(live);
  liveNow.current = live;
  const [imagesIn, setImagesIn] = useState<ReadonlySet<GlobeImage>>(() => new Set());
  const liveOn = !!live;
  useEffect(() => {
    if (!liveOn) return;
    let gone = false;
    void import("./live-overlay").then(({ attachLiveOverlay }) => {
      if (gone || !globe.current) return;
      overlay.current = attachLiveOverlay(globe.current, setImagesIn);
      overlay.current.update(liveNow.current);
    });
    return () => { gone = true; overlay.current?.dispose(); overlay.current = null; setImagesIn(new Set()); };
  }, [liveOn]);
  useEffect(() => { overlay.current?.update(live); }, [live]);
  const liveLine = liveCredit(drawnLayers(live, imagesIn), lang);
  const fly = (id: string) => globe.current?.fly(id);
  return (
    <>
    <div ref={stage} className="start-globe" data-ready={ready ? "1" : "0"} style={{ position: "absolute", inset: 0 }}>
      {!posterGone && <GlobePoster lang={lang} leaving={ready} />}
      {/* The start's corner credit: the sources of what this scene shows (the map's own attribution is hidden here). */}
      <p className="sg-credit">{startCredit(lang)}{liveLine ? ` ${liveLine}.` : ""}</p>
      {/* The signature, small, in the bottom left corner. */}
      <a className="sg-signature" href="https://maptheclouds.com" target="_blank" rel="noopener">
        <img src={`${import.meta.env.BASE_URL}brand/maptheclouds-mark-light.svg`} alt="MapTheClouds" width={146} height={34} />
      </a>
    </div>
    {/* The city names beside the scene, not in it: over the ring's cards (z-index 15 over 14). */}
    <CityLabels cities={cities} onPick={fly} refs={labels} />
    </>
  );
}

// Rendered again only when the moment or the cities change, not on every render of the page around it.
export default memo(StartGlobe, (a, b) => a.when?.getTime() === b.when?.getTime() && a.cities === b.cities && a.still === b.still && a.accent === b.accent && a.lang === b.lang && a.pointPick === b.pointPick && a.live === b.live);
