export function getHttpUrl(value: string): URL | null {
  // Browsers normalize extra slashes and backslashes in HTTP(S) URLs.
  if (!/^https?:\/\/[^/?#]/i.test(value) || /[\s\\]/.test(value)) return null;

  try {
    return new URL(value);
  } catch {
    return null;
  }
}
