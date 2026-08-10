/** ESPN defaultPositionId → engine position codes */
export const ESPN_POSITION_BY_ID: Record<
  number,
  "QB" | "RB" | "WR" | "TE" | "DST" | "K"
> = {
  1: "QB",
  2: "RB",
  3: "WR",
  4: "TE",
  5: "K",
  16: "DST",
}

/** ESPN proTeamId → NFL abbreviation */
export const ESPN_TEAM_BY_ID: Record<number, string> = {
  0: "FA",
  1: "ATL",
  2: "BUF",
  3: "CHI",
  4: "CIN",
  5: "CLE",
  6: "DAL",
  7: "DEN",
  8: "DET",
  9: "GB",
  10: "TEN",
  11: "IND",
  12: "KC",
  13: "LV",
  14: "LAR",
  15: "MIA",
  16: "MIN",
  17: "NE",
  18: "NO",
  19: "NYG",
  20: "NYJ",
  21: "PHI",
  22: "ARI",
  23: "PIT",
  24: "LAC",
  25: "SF",
  26: "SEA",
  27: "TB",
  28: "WSH",
  29: "CAR",
  30: "JAX",
  33: "BAL",
  34: "HOU",
}

export interface EnginePlayer {
  id: number
  name: string
  position: "QB" | "RB" | "WR" | "TE" | "DST" | "K"
  team: string
  adp: number
  projectedPoints: number
  projectedReceptions: number
  sosRating: number
  tier: number
  byeWeek?: number
}

/** Fields shared by flat players_wl rows and nested `player` objects */
interface EspnPlayerFields {
  id?: number
  fullName?: string
  defaultPositionId?: number
  proTeamId?: number
  ownership?: {
    averageDraftPosition?: number
    percentOwned?: number
  }
  draftRanksByRankType?: {
    PPR?: { rank?: number }
    STANDARD?: { rank?: number }
  }
}

/** Minimal shape of one entry from ESPN view=players_wl (flat or nested) */
export interface EspnRawPlayerEntry extends EspnPlayerFields {
  /** Nested shape used by some ESPN views */
  player?: EspnPlayerFields
}

function resolveRaw(entry: EspnRawPlayerEntry): EspnPlayerFields {
  return entry.player ?? entry
}

function rawAdpOrRank(raw: EspnPlayerFields): number | null {
  if (
    raw.ownership?.averageDraftPosition &&
    raw.ownership.averageDraftPosition > 0
  ) {
    return raw.ownership.averageDraftPosition
  }
  return (
    raw.draftRanksByRankType?.PPR?.rank ??
    raw.draftRanksByRankType?.STANDARD?.rank ??
    null
  )
}

function tierFromAdp(adp: number): number {
  if (adp <= 12) return 1
  if (adp <= 36) return 2
  if (adp <= 60) return 3
  if (adp <= 100) return 4
  return 5
}

/**
 * Map a raw ESPN player-pool entry into the engine Player shape.
 * Missing fantasy metrics get stable defaults so the engine never crashes.
 */
export function mapEspnPlayerToEngine(
  entry: EspnRawPlayerEntry,
  byeByProTeamId: Record<number, number> = {}
): EnginePlayer | null {
  // players_wl returns flat objects; some other views nest under `player`
  const raw = resolveRaw(entry)
  const id = raw.id ?? entry.id
  if (id == null || !raw.fullName) return null

  const position = ESPN_POSITION_BY_ID[raw.defaultPositionId ?? -1]
  if (!position) return null

  const adp = rawAdpOrRank(raw) ?? 999
  const proTeamId = raw.proTeamId ?? 0
  const byeWeek = byeByProTeamId[proTeamId]

  return {
    id,
    name: raw.fullName,
    position,
    team: ESPN_TEAM_BY_ID[proTeamId] ?? "FA",
    adp,
    // Defaults — real projections can replace these later
    projectedPoints: Math.max(0, 250 - adp * 1.5),
    projectedReceptions:
      position === "WR" || position === "TE" || position === "RB"
        ? Math.max(0, 100 - adp * 0.5)
        : 0,
    sosRating: 5,
    tier: tierFromAdp(adp),
    ...(byeWeek != null ? { byeWeek } : {}),
  }
}

export function mapEspnPlayerPool(
  entries: EspnRawPlayerEntry[],
  byeByProTeamId: Record<number, number> = {}
): Record<number, EnginePlayer> {
  // Prefer ESPN ADP/rank; otherwise order by % owned (draft relevance)
  const sorted = [...entries].sort((a, b) => {
    const pa = resolveRaw(a)
    const pb = resolveRaw(b)
    const adpA = rawAdpOrRank(pa)
    const adpB = rawAdpOrRank(pb)
    if (adpA != null && adpB != null) return adpA - adpB
    if (adpA != null) return -1
    if (adpB != null) return 1
    const ownA = pa.ownership?.percentOwned ?? 0
    const ownB = pb.ownership?.percentOwned ?? 0
    return ownB - ownA
  })

  const out: Record<number, EnginePlayer> = {}
  sorted.forEach((entry, index) => {
    const mapped = mapEspnPlayerToEngine(entry, byeByProTeamId)
    if (!mapped) return
    // If ESPN gave no ADP/rank, use 1-based order in this draft-relevant list
    if (mapped.adp >= 999) {
      mapped.adp = index + 1
      mapped.projectedPoints = Math.max(0, 250 - mapped.adp * 1.5)
      mapped.projectedReceptions =
        mapped.position === "WR" ||
        mapped.position === "TE" ||
        mapped.position === "RB"
          ? Math.max(0, 100 - mapped.adp * 0.5)
          : 0
      mapped.tier = tierFromAdp(mapped.adp)
    }
    out[mapped.id] = mapped
  })
  return out
}
