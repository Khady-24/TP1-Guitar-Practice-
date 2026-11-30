/**
 * Styles offered in the drop-down lists, followed by "Autre".
 * Must stay identical to MUSIC_STYLES in backend/src/utils/styles.js.
 */
export const MUSIC_STYLES = [
  'Blues',
  'Rock',
  'Jazz',
  'Funk',
  'Metal',
  'Pop',
  'Reggae',
  'Country',
  'Latin',
  'Soul',
];

/** Choice revealing a free-text field; as a search filter it groups every unlisted style. */
export const OTHER_STYLE = 'Autre';

/** Style actually saved: the listed style, or the text typed after "Autre" (or "Autre" itself). */
export function resolveStyle(choice: string, other: string): string {
  if (choice !== OTHER_STYLE) return choice;
  return other.trim() || OTHER_STYLE;
}

/** Turns "blues, Shuffle ,, 12 bars" into ["blues", "shuffle", "12 bars"]. */
export function parseTags(text: string): string[] {
  const tags = text
    .split(',')
    .map((tag) => tag.trim().toLowerCase())
    .filter((tag) => tag.length > 0);
  return [...new Set(tags)];
}
