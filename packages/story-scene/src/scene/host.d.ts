// SPDX-License-Identifier: Apache-2.0
// The types of the scene engine's entry (host.tsx, the Map Stories examples' file as is), for the app's type check. The
// app reads host.tsx through this file (apps/viewer/tsconfig.app.json `paths`), so the examples' file is bundled as
// written and not held to the app's stricter settings (two unused imports, two casts). The interface is host.tsx's own.
import type { Map as MLMap } from 'maplibre-gl';
import type { Story } from '@orizont3d/viewer/core/stories';

type Lang = 'en' | 'ro';
type Listener = (e: { type: 'step' | 'video' | 'end' | 'pause' | 'notes'; index: number; open?: boolean }) => void;

export interface Scene {
  map: MLMap;
  story: Story;
  shown: { rule: string; of: number; steps: number[]; /** every step and panel asked for (`?all-steps=1`) */ all?: boolean };
  show(i: number, running?: boolean, left?: number): void;
  notes(): { scale: string | null; source: string | null }[];
  relief(): string;
  scroll(progress: number, step: number, share?: number): void;
  arrival(i: number): number;
  docked: readonly string[];
  charts(at: Map<number, HTMLElement>): void;
  fill(text: string): string | null;
  epoch(): number | null;
  /** The year of the step's year run as the reading shows it now (the video's year counter), else null. */
  year(): number | null;
  buildings(i: number): { mode: string; facades: boolean; ink: boolean } | null;
  pitches(i: number): { count: number; head: string; sub: string } | null;
  /** The Video's own legend rows of step i (fx.legend), with their words and symbols, for "Layers and legend". */
  legend(i: number): { kind: 'title' | 'line' | 'dashed' | 'fill' | 'icons' | 'text'; label: string; color?: string; width?: number; dash?: number[]; icons?: string[] }[];
  run(on: boolean, left?: number): void;
  video(open: boolean, from?: number): void;
  on(cb: Listener): () => void;
  destroy(): void;
}

export function mountScene(container: HTMLElement, opts: { id?: string; story?: Record<string, unknown>; lang: Lang; north?: boolean; allSteps?: boolean }): Promise<Scene>;
