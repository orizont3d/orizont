import { parseFlags } from '../feature-flags';
import { CommandBus } from './bus';
import { ProjectStore } from '../project/store';

export const EDITOR_FLAG = 'editor-harta';
export const editorFlagOn = (search: string = typeof location === 'undefined' ? '' : location.search): boolean => parseFlags(search, [EDITOR_FLAG]).length > 0;

let viewer: CommandBus | null = null;
/** The one bus of the viewer (made on first use). */
export const viewerBus = (): CommandBus => (viewer ??= new CommandBus());

let project: ProjectStore | null = null;
/** The viewer's one project on the viewer's bus: the theme overrides the style editor writes, the page settings. Made
 *  on first use; it lives as long as the page, so closing a panel loses neither the work nor its history. */
export const viewerProject = (): ProjectStore => (project ??= new ProjectStore({ bus: viewerBus() }));
