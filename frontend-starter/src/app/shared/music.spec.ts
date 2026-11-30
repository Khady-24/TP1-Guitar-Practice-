import { describe, it, expect } from 'vitest';
import { OTHER_STYLE, parseTags, resolveStyle } from './music';

describe('music helpers', () => {
  it('parseTags() trims, lowercases, drops empty values and duplicates', () => {
    expect(parseTags(' Blues, shuffle,,BLUES ')).toEqual(['blues', 'shuffle']);
    expect(parseTags('')).toEqual([]);
  });

  it('resolveStyle() keeps a listed style and uses the typed text for "Autre"', () => {
    expect(resolveStyle('Blues', 'ignored')).toBe('Blues');
    expect(resolveStyle('', '')).toBe('');
    expect(resolveStyle(OTHER_STYLE, '  Bossa nova ')).toBe('Bossa nova');
    expect(resolveStyle(OTHER_STYLE, '   ')).toBe('Autre');
  });
});
