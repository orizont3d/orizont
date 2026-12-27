// The cities' names on the start globe: real buttons in a plain layer over the canvas (outside the scene), placed each
// frame by city-markers.ts. One tab stop each; a click flies to the city. A pointer over a name or the focus on it
// warms the place (core/place-warm.ts): its files are asked for from then on, not before. With a city's `count` the
// button shows the name and keeps the count in its own text (read out with the name); on hover or the keyboard's focus
// the count opens under the name (start-globe.css). On a touch screen, with no hover, the count stays on the point
// ("Cluj-Napoca · 3 map stories").
import { useEffect, useRef } from "react";
import { GLOBE_F2_FLAG } from "@orizont3d/viewer/core/globe-f2-flag";
import type { HomeCity, LabelRefs } from "./city-markers";
import { warmPlace } from "@orizont3d/viewer/core/place-warm";

export function CityLabels({ cities, onPick, refs }: { cities: HomeCity[]; onPick: (id: string) => void; refs: LabelRefs }) {
  const layer = useRef<HTMLDivElement>(null);
  const apart = cities.some((c) => c.count);
  // WCAG 1.4.13: the count shown on hover or focus goes with Escape (until the pointer or the focus leaves the point)
  useEffect(() => {
    if (!apart) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      layer.current?.querySelectorAll(".sg-city-label.has-count:hover, .sg-city-label.has-count:focus-visible").forEach((el) => el.classList.add("is-dismissed"));
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [apart]);
  const undismiss = (e: { currentTarget: HTMLElement }) => e.currentTarget.classList.remove("is-dismissed");
  return (
    <div ref={layer} className={GLOBE_F2_FLAG.enabled ? 'sg-city-labels is-f2' : 'sg-city-labels'}>
      {cities.map((c) => (
        <button key={c.id} type="button" className={`sg-city-label${c.count ? " has-count" : ""}`} data-facing="1"
          ref={(el) => { if (el) refs.current.set(c.id, el); else refs.current.delete(c.id); }}
          onPointerEnter={() => warmPlace(c.id)} onFocus={() => warmPlace(c.id)}
          onClick={() => onPick(c.id)} {...(c.count ? { onPointerLeave: undismiss, onBlur: undismiss } : {})}>
          {c.count ? <><span className="sg-name">{c.name}</span><span className="sg-count"><span className="visually-hidden">, </span>{c.count}</span></> : c.name}
        </button>
      ))}
    </div>
  );
}
