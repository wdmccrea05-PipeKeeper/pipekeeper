export function communityProfileName(profile, fallback) {
  const name = typeof profile?.display_name === 'string' ? profile.display_name.trim() : '';
  return name && !/[^\s@]+@[^\s@]+/.test(name) ? name : fallback;
}

export function uniqueCommunityProfiles(profiles = [], viewerEmail) {
  const byEmail = new Map();
  const viewer = viewerEmail?.trim().toLowerCase();
  for (const profile of profiles) {
    const email = profile?.user_email?.trim().toLowerCase();
    if (!email || email === viewer) continue;
    const previous = byEmail.get(email);
    const savedAt = Date.parse(profile.updated_date || profile.created_date || '') || 0;
    const previousSavedAt = Date.parse(previous?.updated_date || previous?.created_date || '') || 0;
    if (!previous || savedAt > previousSavedAt) byEmail.set(email, profile);
  }
  return [...byEmail.values()];
}
