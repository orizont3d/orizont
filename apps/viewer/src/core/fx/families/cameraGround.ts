import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'cameraGround', label: 'Camera over terrain (drive, fly, flights)', params: [
    b('fx.cameraGround.enabled', 'smoothed terrain proxy'), n('fx.cameraGround.cell', 'cell m', 30, 400, 10), n('fx.cameraGround.window', 'window cells', 0, 5, 1),
    n('fx.cameraGround.cells', 'grid cells across', 5, 31, 2), n('fx.cameraGround.ease', 'ease /s (0 = none)', 0, 10, 0.5),
  ] };
