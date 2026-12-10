export function getHttpUrl(value: string): URL | null {
  // Browsers normalize extra slashes and backslashes in HTTP(S) URLs.
  if (!/^https?:\/\/[^/?#]/i.test(value) || /[\s\\]/.test(value)) return null;

  try {
    return new URL(value);
  } catch {
    return null;
  }
}

export function validSocialUrl(service: import('@/apis/profile').SocialService, value: string) {
  if (!value) return true;
  const url = getHttpUrl(value);
  if (!url || url.protocol !== 'https:' || value.length > 300 || url.username || url.password)
    return false;
  if (service === 'instagram') return /^https:\/\/(www\.)?instagram\.com([/?#]|$)/i.test(value);
  if (service === 'youtube')
    return /^https:\/\/((www\.|m\.)?youtube\.com|youtu\.be)([/?#]|$)/i.test(value);
  return true;
}
