export function tvmazePosterUrl(value?: string | null): string | undefined {
  if (!value) return undefined
  try {
    const url = new URL(value)
    if (
      url.origin === 'https://static.tvmaze.com' &&
      !url.username &&
      !url.password
    )
      return url.href
  } catch {
    // Malformed or relative URLs are not provider images.
  }
  return undefined
}
