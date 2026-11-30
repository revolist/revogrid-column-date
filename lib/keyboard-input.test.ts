import { expect, it } from 'vitest';
import {
  createDate,
  isoAdapter,
  isoDate,
} from './keyboard-input';
it('rejects impossible and incomplete civil dates including leap years', () => {
  for (const text of [
    '2026-02-29',
    '2026-02-30',
    '2026-13-01',
    '2026-11-',
    '20261111',
    '0099-01-01',
  ])
    expect(isoAdapter.parse(text, createDate)).toBeUndefined();
  for (const text of ['2024-02-29', '2026-11-11', '0100-01-01'])
    expect(isoDate(isoAdapter.parse(text, createDate)!)).toBe(text);
});
