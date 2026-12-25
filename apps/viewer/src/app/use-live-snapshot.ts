import { useEffect, useMemo, useState } from 'react';
import { liveSnapshotName, loadSnapshot, snapshotState, type LiveSnapshot } from '../core/live-snapshot';
import type { Story } from '../core/stories';

/** The recorded snapshot a story names (`fx.liveSnapshot`): its name and the loaded file. */
export function useLiveSnapshot(baseStory: Story | null | undefined) {
  // F6: a story that names a recorded snapshot (`fx.liveSnapshot`) draws its live layers from that file alone, in Explore, Play and every export.
  const snapName = useMemo(() => liveSnapshotName(baseStory), [baseStory]);
  const [snapFile, setSnapFile] = useState<{ name: string; snapshot: LiveSnapshot | null } | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react/set-state-in-effect -- the file of a story that is no longer open is dropped at once
    if (!snapName) { setSnapFile(null); return; }
    let gone = false;
    void import('../core/live-snapshot-store').then((m) => loadSnapshot(snapName, m.bundledSnapshot)).then((snapshot) => { if (!gone) setSnapFile({ name: snapName, snapshot }); });
    return () => { gone = true; };
  }, [snapName]);
  // F6: the snapshot's state on <html data-live-snapshot>, so an automatic export starts only once the file has settled.
  useEffect(() => {
    const ds = document.documentElement.dataset;
    ds.liveSnapshot = snapshotState(snapName, snapFile);
    return () => { delete ds.liveSnapshot; };
  }, [snapName, snapFile]);
  return { snapName, snapFile };
}
