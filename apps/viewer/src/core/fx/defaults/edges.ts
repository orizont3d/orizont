import type { Theme } from '../../types';

export const edges = (theme?: Pick<Theme, 'ui'>) => ({ enabled: true, color: theme?.ui?.['border-strong'] ?? '#1f5a66', opacity: 0.55 });
