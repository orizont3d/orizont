import { hasPrivate } from '../core/private-slots';
import { PUBLIC } from '../core/public-build';
import { ToolColumn } from '../ui/ToolColumn';
import { ToolPanels, panelsLayoutOn } from '../ui/ToolPanels';

const ToolPanelsPrivate = (p: Parameters<typeof ToolPanels>[0]) => <ToolPanels {...p} studio={p.studio ?? (!PUBLIC && hasPrivate('TunePanel'))} />;
export const Tools = panelsLayoutOn() ? ToolPanelsPrivate : ToolColumn;
