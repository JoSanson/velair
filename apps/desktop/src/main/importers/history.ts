export interface HistoryEntryIn {
  url: string;
  title: string;
  lastVisit: number;
  visitCount: number;
}

interface SpacesAndProfiles {
  spaces: Record<string, { id: string; profileId?: string | null }>;
  profiles: Record<string, { id: string; name: string; ephemeral?: boolean }>;
}

/**
 * The Spaces a browser profile's history belongs to: those that use the Velair profile it became
 * (history is sealed per Space, D030). `mapping` comes from the sidebar import of the same run; on
 * a history-only import the profile is found by its name. Null when the profile is unknown here:
 * its history is then left out rather than poured into Spaces that are not its own.
 */
export function historySpacesForProfile(
  state: SpacesAndProfiles,
  dir: string,
  mapping: Record<string, string | null>,
  names: Record<string, string>,
): string[] | null {
  let profileId: string | null;
  if (dir === 'Default' || mapping[dir] === null) profileId = null;
  else {
    const mapped = mapping[dir];
    const known =
      (mapped && state.profiles[mapped]) ||
      Object.values(state.profiles).find((p) => p.name === (names[dir] ?? dir) && !p.ephemeral);
    if (!known) return null;
    profileId = known.id;
  }
  return Object.values(state.spaces)
    .filter((s) => (s.profileId ?? null) === profileId)
    .map((s) => s.id);
}
