/** Local, creator-selected drafts. No network requests or credentials. */
export type CreatorPlatform = 'instagram' | 'facebook' | 'tiktok' | 'snapchat'

export const CREATOR_PLATFORMS = [
  {
    id: 'instagram',
    name: 'Instagram',
    color: '#e3579a',
    initial: 'IG',
    access: 'Eigen openbare berichten'
  },
  {
    id: 'facebook',
    name: 'Facebook',
    color: '#1877f2',
    initial: 'f',
    access: 'Eigen openbare berichten'
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    color: '#151519',
    initial: '♪',
    access: 'Eigen openbare video’s'
  },
  {
    id: 'snapchat',
    name: 'Snapchat',
    color: '#e2ca16',
    initial: 'S',
    access: 'Eigen openbare content'
  }
] as const

const hosts: Record<string, CreatorPlatform> = {
  'instagram.com': 'instagram',
  'www.instagram.com': 'instagram',
  'facebook.com': 'facebook',
  'www.facebook.com': 'facebook',
  'm.facebook.com': 'facebook',
  'tiktok.com': 'tiktok',
  'www.tiktok.com': 'tiktok',
  'snapchat.com': 'snapchat',
  'www.snapchat.com': 'snapchat'
}

export type CreatorDraft = { platform: CreatorPlatform; sourceUrl: string; caption: string }

/** Reject short links, login URLs, arbitrary sites, private routes and tracking parameters. */
export function normalizeCreatorDraft(input: {
  sourceUrl: string
  caption: string
}): CreatorDraft | null {
  let url: URL
  try {
    url = new URL(input.sourceUrl.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
  const platform = hosts[url.hostname]
  if (!platform) return null
  const path = url.pathname
  const valid = {
    instagram: /^\/(p|reel|tv)\/[A-Za-z0-9_-]+\/?$/,
    facebook: /^\/(?:[A-Za-z0-9.]+\/posts\/[A-Za-z0-9_-]+|reel\/[0-9]+)\/?$/,
    tiktok: /^\/@[A-Za-z0-9._-]+\/video\/[0-9]+\/?$/,
    snapchat: /^\/(?:spotlight\/[A-Za-z0-9_-]+|@[A-Za-z0-9._-]+\/spotlight\/[A-Za-z0-9_-]+)\/?$/
  }[platform].test(path)
  if (!valid) return null
  const caption = input.caption.trim()
  if (caption.length > 3000) return null
  // Keep only the public permalink; access tokens and tracking must not be republished.
  const sourceUrl = `https://${url.hostname}${path}`
  return { platform, sourceUrl, caption }
}

export function creatorDraftText(draft: CreatorDraft) {
  const platform = CREATOR_PLATFORMS.find(({ id }) => id === draft.platform)!.name
  return [draft.caption, `Mijn originele bericht op ${platform}: ${draft.sourceUrl}`]
    .filter(Boolean)
    .join('\n\n')
}
