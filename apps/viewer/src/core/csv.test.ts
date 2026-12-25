import { describe, expect, it } from 'vitest';
import { toCsv } from './csv';

describe('the table as CSV', () => {
  it('keeps a text that a spreadsheet would run as a formula as text, numbers as numbers', () => {
    const csv = toCsv({ caption: { ro: '', en: '' }, columns: [{ key: 'name', label: { ro: 'Nume', en: 'Name' } }, { key: 'n', label: { ro: 'N', en: 'N' } }],
      rows: [{ id: '1', name: '=HYPERLINK("x")', n: -5 }, { id: '2', name: '@cmd', n: 3 }, { id: '3', name: 'Strada Horea', n: 89 }] });
    expect(csv.split('\n')).toEqual(['"Name","N"', '"\'=HYPERLINK(""x"")","-5"', '"\'@cmd","3"', '"Strada Horea","89"']);
  });
});
