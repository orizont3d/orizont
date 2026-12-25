import { useCallback, useMemo, useState } from 'react';
import { TOOLS_ON } from '../ui/incubator-tools';
import { userDataEnabled } from '../userdata/config';


/** Which tool or dialog is open, one flag each, with the little state some carry (the profile's line, the place
 *  card's point). No effects: the tools themselves load when their flag turns on. */
export function useToolPanels(placeId: string) {
  const [catalogOpen, setCatalogOpen] = useState(false);
  // "Your data": off unless?userdata=1 or VITE_USERDATA=1.
  const userDataOn = useMemo(() => TOOLS_ON && userDataEnabled(location.search), []);
  const [userDataOpen, setUserDataOpen] = useState(() => userDataOn && new URLSearchParams(location.search).has('data'));
  const [hengeOpen, setHengeOpen] = useState(false);
  const [joyOpen, setJoyOpen] = useState(false);
  const closeJoy = useCallback(() => setJoyOpen(false), []);
  const [profileOpen, setProfileOpen] = useState(false);
  // A step that draws a profile opens the tool with its line; leaving the step closes what the step opened.
  const [profileLine, setProfileLine] = useState<[number, number][] | undefined>(undefined);
  const [isovistOpen, setIsovistOpen] = useState(false);
  const [areaStatsOpen, setAreaStatsOpen] = useState(false);
  // The place card, open as a tool, and the point it describes.
  const [placeCardOpen, setPlaceCardOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  // The point is kept with its place: after a change of place the card waits for a new point (no old point described
  // with the new place's data).
  const [placeCardPick, setPlaceCardPick] = useState<{ place: string; at: [number, number] } | null>(null);
  const placeCardAt = placeCardPick?.place === placeId ? placeCardPick.at : null;
  const pickPlaceCard = useCallback((at: [number, number]) => setPlaceCardPick({ place: placeId, at }), [placeId]);
  const [pathOpen, setPathOpen] = useState(false);
  const [thenOpen, setThenOpen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [quizOpen, setQuizOpen] = useState(false);
  const [spheresOpen, setSpheresOpen] = useState(false);
  const [splatOpen, setSplatOpen] = useState(false);
  return { catalogOpen, setCatalogOpen, userDataOn, userDataOpen, setUserDataOpen, hengeOpen, setHengeOpen, joyOpen, setJoyOpen, closeJoy, profileOpen, setProfileOpen, profileLine, setProfileLine, isovistOpen, setIsovistOpen, areaStatsOpen, setAreaStatsOpen, placeCardOpen, setPlaceCardOpen, askOpen, setAskOpen, setPlaceCardPick, placeCardAt, pickPlaceCard, pathOpen, setPathOpen, thenOpen, setThenOpen, modelOpen, setModelOpen, quizOpen, setQuizOpen, spheresOpen, setSpheresOpen, splatOpen, setSplatOpen };
}
