import { n, b, sel, txt, type FxFamily } from '../params';

export const family: FxFamily = { id: 'cards', label: 'Clip cards (M7)', params: [
    b('fx.cards.letterbox', 'cinema bands 2.35:1 (16:9 clips)'), sel('fx.cards.titleStyle', 'title card (print: offset shadow, black heads)', ['box', 'bar', 'print']), n('fx.cards.titleBar', 'title bar width (% frame h)', 0.2, 1.5, 0.05),
    n('fx.cards.hookSeconds', 'hook seconds', 0.5, 4, 0.25), n('fx.cards.hookSize', 'hook size (% frame h)', 3, 10, 0.25), b('fx.cards.hookOutline', 'hook second line outlined'),
    n('fx.cards.clockSize', 'big clock size (% frame h)', 4, 14, 0.5), b('fx.cards.clockDate', 'big clock shows the date'),
    sel('fx.cards.cartouchePosition', 'cartouche position', ['bottom-right', 'bottom-left', 'top-right']), n('fx.cards.cartoucheWidth', 'cartouche width (% frame w)', 18, 45, 1),
    b('fx.cards.cartoucheScale', 'cartouche: scale bar'), b('fx.cards.cartoucheNorth', 'cartouche: north'), b('fx.cards.cartoucheSources', 'cartouche: sources'), n('fx.cards.cartoucheOpacity', 'cartouche opacity', 0.3, 1, 0.05),
    txt('fx.cards.drawnBy', 'drawn by (cartouche; empty = no row)'), b('fx.cards.cartoucheInApp', 'cartouche in photo mode (p=1)'), b('fx.cards.stack.enabled', 'split 9:16: map band + panel'), n('fx.cards.stack.wordsPerSecond', 'split 9:16: words a second', 1, 5, 0.1), n('fx.cards.stack.mapTop', 'split 9:16: map top (share)', 0, 0.3, 0.01),
    n('fx.cards.countUp', 'number counts up over s (0 = off)', 0, 4, 0.1), b('fx.cards.accentBar', 'number: accent bar'), n('fx.cards.sparkHeight', 'number: sparkline height (% frame h, 0 = off)', 0, 8, 0.25),
  ] };
