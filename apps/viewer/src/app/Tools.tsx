import { PRELAUNCH_TUNE_BUTTON } from '../core/prelaunch';
import { PUBLIC } from '../core/public-build';
import { ToolColumn } from '../ui/ToolColumn';
import { ToolPanels, panelsLayoutOn } from '../ui/ToolPanels';

const ToolPanelsPrivate = (p: Parameters<typeof ToolPanels>[0]) => <ToolPanels {...p} studio={p.studio ?? (!PUBLIC && PRELAUNCH_TUNE_BUTTON)} />;
export const Tools = panelsLayoutOn() ? ToolPanelsPrivate : ToolColumn;
