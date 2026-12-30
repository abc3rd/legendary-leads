// Legendary Leads AI helper rules: the AI may search and enrich real leads,
// but it never invents lead profiles. Kept in one place so it can be tested.

// "generate" and "suggest" asked the AI to make up "realistic" profiles,
// which were then saved as leads. They are turned off.
export const TURNED_OFF_ACTIONS = ['generate', 'suggest'];

export function isTurnedOff(action: unknown): boolean {
  return typeof action === 'string' && TURNED_OFF_ACTIONS.includes(action);
}

export const TURNED_OFF_MESSAGE =
  'This AI option is turned off because it made up lead profiles. Use Find Leads, which looks for real public profiles.';

export function enrichPrompt(lead: Record<string, unknown>): string {
  return `You are a lead enrichment specialist. Look up this lead in public sources.
Existing data: ${JSON.stringify(lead)}

Only fill a missing field (email, phone, website, bio, category, followerCount, followingCount) when you found it in a public source.
If you cannot find a field, leave it empty. Never guess or make up an email, phone number, website or follower count.
If a field already has a value, keep it as-is.
In enrichment_notes, say where each filled field came from.
Return ONLY valid JSON with the enriched fields.`;
}
