// The license mark on every export. One module the export points call: `guardExport` first (the commercial profile
// stops B / D / unconfirmed sources with a message), then the `mark*` of the format.
export { buildMark, guardExport, type Guard } from './mark';
export { fromCredits, fromLayerMeta, fromModules, fromPlaceKeys, fromStudioLayers, toRecords } from './sources';
export { embedCaption, exportRequestMark, markCsv, markEmbed, markGeoJson, markJson, markPng, markSvg, markText, pdfFooterHtml, pdfFooterLines, sidecar, sourcesFile } from './apply';
export { PRESS_WIDTH, renderPress, type Logo, type PressLayout, type PressOptions, type PressResult, type PressSurface } from './press';
export type { Blocked, ExportKind, ExportMark, MarkFlag, MarkInput, MarkOptions, MarkSource } from './types';
export { CREDIT, citation, citedCsv, tableFor, type Citation, type CiteInput, type DataScope } from './cite';
