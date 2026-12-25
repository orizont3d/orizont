// The names of the commands: one line each, with a label and a description, so the command search and the History
// list read the same words. A store that adds a command type adds its line here (catalog.test.ts checks every id used
// by the stores is listed).
import type { CommandInfo } from './bus';

export const COMMANDS: readonly CommandInfo[] = [
  // the layer store
  { id: 'layer.add', label: 'Add a layer', description: 'Adds a layer to the top of the list (a file, a place layer, a tool result).' },
  { id: 'layer.remove', label: 'Remove a layer', description: 'Removes the layer from the map and the list; undo brings it back in place.' },
  { id: 'layer.move', label: 'Move a layer', description: 'Changes the drawing order: the top of the list is drawn on top.' },
  { id: 'layer.group', label: 'Put a layer in a group', description: 'Moves the layer into a group of the list, or out of it.' },
  { id: 'layer.visible', label: 'Show or hide a layer', description: 'Shows or hides the layer on the map; the legend follows.' },
  { id: 'layer.rename', label: 'Rename a layer', description: 'Changes the name shown in the list, the legend and the page.' },
  { id: 'layer.style', label: 'Change a layer style', description: 'Color, opacity, width, size: fixed, by zoom or by a field (classes, categories).' },
  { id: 'layer.filter', label: 'Filter a layer', description: 'Shows only the features that match conditions on their fields.' },
  { id: 'layer.labels', label: 'Label a layer', description: 'Writes a field of each feature on the map.' },
  { id: 'layer.popup', label: 'Choose the pop-up fields', description: 'The fields shown when a feature is clicked.' },
  { id: 'layer.provenance', label: 'Edit a layer source', description: 'Source, license, data tier (A-D), year and certainty.' },
  { id: 'group.add', label: 'Add a group', description: 'A new group of layers in the list.' },
  { id: 'group.remove', label: 'Remove a group', description: 'Removes the group; its layers stay, outside any group.' },
  { id: 'group.move', label: 'Move a group', description: 'Moves a whole group up or down in the drawing order.' },
  { id: 'group.rename', label: 'Rename a group' },
  { id: 'project.open', label: 'Open a project', description: 'Replaces the current work with a project file (.od.json).' },
  { id: 'project.meta', label: 'Edit the project', description: 'The title, the print page and the publish settings.' },
  { id: 'project.widgets', label: 'Edit the indicator cards', description: 'Add, change or remove a figure card bound to a layer, a field and a statistic.' },
  { id: 'project.annotations', label: 'Edit the drawings', description: 'Pins, lines, areas and texts drawn on the map.' },
  // several synchronized views (COADA #18)
  { id: 'views.layout', label: 'Change the views layout', description: 'One map, two side by side, two stacked, or four in a grid.' },
  { id: 'views.edit', label: 'Edit a view', description: 'The year, theme, layers or label of one of the side by side views.' },
  { id: 'views.link', label: 'Link or unlink a view', description: 'A linked view follows the shared camera; an unlinked one keeps its own.' },
  { id: 'project.charts', label: 'Edit the charts', description: 'Adds, changes or removes a chart made from a table (source and license kept with it).' },
  // the features of the person's own layers (the work board, COADA #30)
  { id: 'feature.edit', label: 'Edit a feature value', description: 'Changes a value of a feature in your own layer (a table cell, a card moved to another column).' },
  { id: 'project.sections', label: 'Edit the sections', description: 'Vertical sections and cut-away boxes drawn through the ground and the buildings.' },
  // the review notes, the map brief
  { id: 'notes.add', label: 'Add a review note', description: 'A comment pinned on the map (review notes).' },
  { id: 'notes.edit', label: 'Edit a review note', description: 'Changes the text of a review note.' },
  { id: 'notes.status', label: 'Resolve or reopen a review note', description: 'Marks a review note done, or open again.' },
  { id: 'notes.reply', label: 'Reply to a review note', description: 'Adds a reply under a review note.' },
  { id: 'notes.remove', label: 'Remove a review note', description: 'Removes a review note; undo brings it back.' },
  { id: 'notes.import', label: 'Import review notes', description: 'Adds the notes of a file; notes already there are kept.' },
  { id: 'notes.clear', label: 'Delete all review notes', description: 'Removes every review note; undo brings them back.' },
  { id: 'brief.set', label: 'Change the map brief', description: 'The choices made at the start (purpose, field or objects, intensive or extensive, unit).' },
  { id: 'studio.run', label: 'Run a tool', description: 'A Processing Toolbox run and its result layer.' },
  // the style editor: the base map's overrides are `project.meta` (the project's theme); these are what the project
  // has no field for yet
  { id: 'style.palette', label: 'Change the theme palette', description: 'Background, ink, accent or a color of the data ramp.' },
  { id: 'style.font', label: 'Change the label font', description: 'The font of the base map labels (open license fonts only).' },
  { id: 'style.import', label: 'Import a style file', description: 'Replaces the style changes with those of a theme file or a style.json the editor exported (one step).' },
  // the viewer's tools
  { id: 'tune.set', label: 'Change an effect setting', description: 'A value of the Tune panel.' },
  { id: 'path.edit', label: 'Edit the camera path', description: 'Add, move, change or remove a keyframe.' },
  // the story editor and its blocks: one catalog for the whole app, these lines scoped to the editor (`scope:
  // 'story'`), so the command search elsewhere does not offer them
  { id: 'story.open', scope: 'story', label: 'Open a story', description: 'Opens a story file (stories/<id>.json) in the story editor.' },
  { id: 'story.step.move', scope: 'story', label: 'Move a step', description: 'Changes the order of the steps; the cuts, the cover and the camera tracks follow.' },
  { id: 'story.step.add', scope: 'story', label: 'Add a step', description: 'A new step from a layout template, or a copy of a step.' },
  { id: 'story.step.remove', scope: 'story', label: 'Remove a step', description: 'Removes the step; undo brings it back in place.' },
  { id: 'story.step.text', scope: 'story', label: 'Edit a step text', description: 'The title, the text or the subtitle of a step, in English or Romanian.' },
  { id: 'story.step.timing', scope: 'story', label: 'Change a step timing', description: 'The step duration and the camera hold after landing.' },
  { id: 'story.step.camera', scope: 'story', label: 'Capture the view', description: 'Writes the current map view into the step camera.' },
  { id: 'story.step.layers', scope: 'story', label: 'Change the step layers', description: 'The layers shown during the step.' },
  { id: 'story.step.fx', scope: 'story', label: 'Switch a step effect', description: 'Turns an effect of the step on or off.' },
  { id: 'story.step.look', scope: 'story', label: 'Change the step look', description: 'The theme and the local time (start, end) of a step.' },
  { id: 'story.step.motion', scope: 'story', label: 'Change the step motion', description: 'How the clip goes into the step, how the old look leaves, the flight (arc, seconds, curve).' },
  { id: 'story.to-project', scope: 'story', label: 'Put the steps in the project', description: 'Writes the story steps into the project file (title, text, view, layers).' },
  { id: 'story.block.add', scope: 'story', label: 'Add a story block', description: 'Adds a swipe, sidecar, timeline or tour block to the story.' },
  { id: 'story.block.remove', scope: 'story', label: 'Remove a story block', description: 'Removes the block; undo brings it back in place.' },
  { id: 'story.block.move', scope: 'story', label: 'Move a story block', description: 'Changes the order of the blocks on the page.' },
  { id: 'story.block.edit', scope: 'story', label: 'Edit a story block', description: 'Changes a setting of a block (sides, range, stops, video).' },
  // the timeline editor (apps/viewer/src/adopt/timeline-editor/commands.ts TIMELINE_COMMANDS, copied here as that module asks)
  { id: 'timeline.step.trim', label: 'Trim a step', description: 'Changes where a step ends on the timeline (its duration, whole frames).' },
  { id: 'timeline.cue.move', label: 'Move a subtitle line', description: 'Moves a short line on the timeline, inside its step.' },
  { id: 'timeline.key.move', label: 'Move a camera key', description: 'Moves a camera keyframe in time, between its neighbors.' },
];

export const commandInfo = (id: string): CommandInfo | undefined => COMMANDS.find((c) => c.id === id);

/** The commands a page offers: the unscoped ones everywhere, the scoped ones only in their mode. */
export const commandsFor = (scope?: CommandInfo['scope']): CommandInfo[] => COMMANDS.filter((c) => !c.scope || c.scope === scope);
