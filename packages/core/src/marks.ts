/**
 * Category marks for the design system's category grid.
 *
 * The design system deliberately rejects emoji: at 46×46 a single Han glyph
 * reads faster than a colour icon, and it maps 1:1 to `category.slug`.
 * Latin locales fall back to a two-letter abbreviation (FD / TR / SH).
 */

const FALLBACK_MARK = '·'
const HAN = /\p{Script=Han}/u
const LATIN_WORD = /[A-Za-z]+/g

/** Single-glyph mark for a category name. Never returns an empty string. */
export function categoryMark(name: string): string {
  const trimmed = name.trim()
  if (trimmed.length === 0) return FALLBACK_MARK

  const han = [...trimmed].find((char) => HAN.test(char))
  if (han) return han

  const words = trimmed.match(LATIN_WORD)
  if (!words || words.length === 0) return FALLBACK_MARK

  const [first, second] = words
  if (words.length > 1 && second)
    return `${first!.charAt(0)}${second.charAt(0)}`.toUpperCase()

  return first!.slice(0, 2).toUpperCase()
}
