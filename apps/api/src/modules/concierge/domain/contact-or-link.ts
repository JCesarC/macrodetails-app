const PATTERNS = [
  /\bhttps?:\/\//i,
  /\bwww\./i,
  /\]\([^)]*\)/,
  /[\w.+-]+@[\w-]+\.\w{2,}/,
  /\b[\w-]+\.(?:com|net|org|mx|io|ly|me|info|shop|xyz)\b/i,
  /(?:\+?\d[\s().-]{0,2}){10,}/,
];

/**
 * The catalog has no links, emails or phone numbers to share, so one in a
 * reply comes from text someone planted to send the shopper elsewhere.
 */
export function hasContactOrLink(text: string): boolean {
  return PATTERNS.some((pattern) => pattern.test(text));
}
