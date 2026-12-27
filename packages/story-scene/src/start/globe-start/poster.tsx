// The start globe's poster, shown until the first frame of the real globe is drawn. A still picture of the same globe at
// the opening view (public/start/globe-poster.webp, 22 KB, made from the day texture the globe uses, Solar System Scope
// CC BY 4.0, by scripts/start-poster.py), placed where the globe will be (the same sums as free-space-view.ts: centred
// in the space the panel leaves, 0.3 of the height in radius, smaller when the space is narrow), and one sentence,
// "Loading the globe", in a role="status" line. On a slow GPU or when WebGL never draws, the poster stays and the
// places stay in the panel; nothing else waits for it.
import { useLayoutEffect, useRef, useState } from "react";
import type { Lang } from "@orizont3d/viewer/core/types";
import { isBelow } from "@orizont3d/viewer/core/breakpoints";

/** The poster's file, its size and the globe's radius in it (px). */
export const POSTER = { src: "start/globe-poster.webp", size: 640, radius: 300 } as const;
/** The globe's radius on screen as a share of the height at zoom 1 (camera at 3 radii, 60 degree view: sin^-1(1/3)). */
const GLOBE_R = Math.tan(Math.asin(1 / 3)) / Math.tan(Math.PI / 6) / 2;
const RING_RX = 0.42, FILL = 0.72;

/** How far the start panel reaches into the stage (ui/StartRing.tsx panelEdge, repeated here so the poster, which shows
 *  before the globe's code loads, does not pull that chunk into the entry). */
function panelEdge(el: HTMLElement): number {
  const panel = document.querySelector<HTMLElement>(".home");
  if (!panel || isBelow(window.innerWidth, 'large') || getComputedStyle(panel).display === "none") return 0;
  return Math.max(0, Math.round(panel.getBoundingClientRect().right - el.getBoundingClientRect().left));
}

export const POSTER_TEXT: Record<Lang, string> = { en: "Loading the globe", ro: "Se încarcă globul" };

/** Where the poster stands in a stage of `w` x `h` with the panel reaching `left` px into it: its centre and its side. */
export function posterBox(w: number, h: number, left: number): { cx: number; cy: number; side: number } {
  const l = Math.min(left, w * 0.6), free = w - l;
  const zoom = Math.min(1, (free * RING_RX * FILL) / (h * 0.3));
  const r = GLOBE_R * h * zoom;
  return { cx: l + free / 2, cy: h / 2, side: (r * POSTER.size) / POSTER.radius };
}

export function GlobePoster({ lang, leaving = false }: { lang: Lang; leaving?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<ReturnType<typeof posterBox> | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const place = () => { const r = el.getBoundingClientRect(); if (r.width && r.height) setBox(posterBox(r.width, r.height, panelEdge(el))); };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, []);
  return (
    // The layout is inline: while the globe's code loads (the Suspense fallback) its stylesheet is not there yet.
    <div ref={ref} className={leaving ? "sg-poster is-leaving" : "sg-poster"} style={{ position: "absolute", inset: 0, zIndex: 5, pointerEvents: "none" }}>
      {box && <img src={`${import.meta.env.BASE_URL}${POSTER.src}`} alt="" width={POSTER.size} height={POSTER.size} decoding="async"
        style={{ position: "absolute", display: "block", left: box.cx - box.side / 2, top: box.cy - box.side / 2, width: box.side, height: box.side }} />}
      <p className="sg-poster-status" role="status" style={{ position: "absolute", left: 0, right: 0, bottom: "18%", margin: 0, textAlign: "center", color: "#e6edf5", font: "500 14px/1.4 var(--font-ui, sans-serif)", textShadow: "0 0 4px #03060c" }}>{leaving ? "" : POSTER_TEXT[lang]}</p>
    </div>
  );
}
