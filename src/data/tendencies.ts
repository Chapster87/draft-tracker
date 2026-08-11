import {
  DEFAULT_HISTORY_WINDOW,
  readCachedDraftHistory,
  type SeasonDraftCache,
} from "./draft-history"
import { readBoardAdpMap } from "./board-adp"

/** Rounds treated as "early" for mean early-round reach (aligned with signal A). */
export const EARLY_ROUNDS_MAX = 5

/** Max notable reach rows kept per manager for Hub cards. */
export const NOTABLE_REACH_LIMIT = 5

export type TendencySignalStatus = "ok" | "partial" | "empty"

/** One scored pick: has mapped board ADP. */
export interface ReachObservation {
  seasonId: number
  playerId: number
  overallPick: number
  roundId: number
  boardAdp: number
  /** boardAdp - overallPick; positive = drafted earlier than board. */
  reachDelta: number
}

/**
 * Signal B — reach vs board ADP.
 * Unmatched / unranked picks are omitted from means (not fabricated).
 */
export interface TendencySignalB {
  status: TendencySignalStatus
  /** Picks attributed to this manager in the corpus. */
  eligiblePicks: number
  /** Eligible picks with a mapped board ADP. */
  scoredPicks: number
  meanReachDelta: number | null
  meanEarlyRoundReachDelta: number | null
  /** Largest positive reach deltas (desc), capped. */
  notableReaches: ReachObservation[]
}

/** Placeholder slots so A/D attach without rewriting Hub consumers. */
export interface TendencySignalA {
  status: TendencySignalStatus
}

export interface TendencySignalD {
  status: TendencySignalStatus
}

export interface ManagerTendencyProfile {
  managerId: string
  displayName?: string
  seasonIds: number[]
  A?: TendencySignalA | null
  B: TendencySignalB | null
  D?: TendencySignalD | null
}

export interface TendencyCorpusCoverage {
  eligiblePicks: number
  scoredPicks: number
  seasonsWithBoardAdp: number[]
  seasonsMissingBoardAdp: number[]
}

export interface TendencyComputeResult {
  leagueId: string
  seasonIds: number[]
  profilesByManagerId: Record<string, ManagerTendencyProfile>
  coverage: TendencyCorpusCoverage
}

export interface ComputeTendenciesOptions {
  /** Explicit seasons; default = all cached, truncated to last N. */
  seasonIds?: number[]
  /** When seasonIds omitted, keep last N cached seasons. */
  window?: number
  earlyRoundsMax?: number
  notableLimit?: number
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null
  return values.reduce((a, b) => a + b, 0) / values.length
}

function signalStatus(eligible: number, scored: number): TendencySignalStatus {
  if (scored <= 0) return "empty"
  if (scored < eligible) return "partial"
  return "ok"
}

function emptySignalB(eligiblePicks: number): TendencySignalB {
  return {
    status: signalStatus(eligiblePicks, 0),
    eligiblePicks,
    scoredPicks: 0,
    meanReachDelta: null,
    meanEarlyRoundReachDelta: null,
    notableReaches: [],
  }
}

function summarizeB(
  eligiblePicks: number,
  observations: ReachObservation[],
  earlyRoundsMax: number,
  notableLimit: number
): TendencySignalB {
  const scoredPicks = observations.length
  if (scoredPicks === 0) return emptySignalB(eligiblePicks)

  const deltas = observations.map((o) => o.reachDelta)
  const earlyDeltas = observations
    .filter((o) => o.roundId >= 1 && o.roundId <= earlyRoundsMax)
    .map((o) => o.reachDelta)

  const notableReaches = observations
    .filter((o) => o.reachDelta > 0)
    .sort((a, b) => b.reachDelta - a.reachDelta)
    .slice(0, notableLimit)

  return {
    status: signalStatus(eligiblePicks, scoredPicks),
    eligiblePicks,
    scoredPicks,
    meanReachDelta: mean(deltas),
    meanEarlyRoundReachDelta: mean(earlyDeltas),
    notableReaches,
  }
}

/**
 * Pure B compute: join picks to per-season board ADP maps.
 * Manager key = primaryOwner (pick field, else team map).
 */
export function computeSignalBByManager(
  seasons: SeasonDraftCache[],
  boardAdpBySeason: Record<number, Record<number, number>>,
  options: {
    earlyRoundsMax?: number
    notableLimit?: number
  } = {}
): Record<string, TendencySignalB> {
  const earlyRoundsMax = options.earlyRoundsMax ?? EARLY_ROUNDS_MAX
  const notableLimit = options.notableLimit ?? NOTABLE_REACH_LIMIT

  const eligibleByManager: Record<string, number> = {}
  const obsByManager: Record<string, ReachObservation[]> = {}

  for (const season of seasons) {
    const board = boardAdpBySeason[season.seasonId] ?? {}
    const ownerByTeam: Record<number, string> = {}
    for (const team of season.teams) {
      ownerByTeam[team.teamId] = team.primaryOwner
    }

    for (const pick of season.picks) {
      const managerId = pick.primaryOwner || ownerByTeam[pick.teamId]
      if (!managerId) continue

      eligibleByManager[managerId] = (eligibleByManager[managerId] ?? 0) + 1

      const boardAdp = board[pick.playerId]
      if (boardAdp == null || !Number.isFinite(boardAdp)) continue

      const overallPick = pick.overallPickNumber
      if (!Number.isFinite(overallPick)) continue

      const obs: ReachObservation = {
        seasonId: season.seasonId,
        playerId: pick.playerId,
        overallPick,
        roundId: pick.roundId,
        boardAdp,
        reachDelta: boardAdp - overallPick,
      }
      ;(obsByManager[managerId] ??= []).push(obs)
    }
  }

  // Object.keys only — avoid for-of over Set (TS es5 emit breaks Set iteration).
  const out: Record<string, TendencySignalB> = {}
  for (const managerId of Object.keys(eligibleByManager)) {
    out[managerId] = summarizeB(
      eligibleByManager[managerId] ?? 0,
      obsByManager[managerId] ?? [],
      earlyRoundsMax,
      notableLimit
    )
  }
  return out
}

/**
 * Load cached history + local board ADP tables; build per-manager profiles with B filled.
 * Does not network — caller should ensureDraftHistory / extract board ADP first.
 */
export async function computeManagerTendencies(
  leagueId: string,
  options: ComputeTendenciesOptions = {}
): Promise<TendencyComputeResult> {
  const window = options.window ?? DEFAULT_HISTORY_WINDOW
  let seasons = await readCachedDraftHistory(leagueId, options.seasonIds)

  if (!options.seasonIds) {
    seasons = seasons
      .slice()
      .sort((a, b) => a.seasonId - b.seasonId)
      .slice(-window)
  } else {
    seasons = seasons.slice().sort((a, b) => a.seasonId - b.seasonId)
  }

  const seasonIds = seasons.map((s) => s.seasonId)
  const boardAdpBySeason: Record<number, Record<number, number>> = {}
  const seasonsWithBoardAdp: number[] = []
  const seasonsMissingBoardAdp: number[] = []

  for (const seasonId of seasonIds) {
    const map = await readBoardAdpMap(seasonId)
    boardAdpBySeason[seasonId] = map
    if (Object.keys(map).length > 0) seasonsWithBoardAdp.push(seasonId)
    else seasonsMissingBoardAdp.push(seasonId)
  }

  const signalB = computeSignalBByManager(seasons, boardAdpBySeason, {
    earlyRoundsMax: options.earlyRoundsMax,
    notableLimit: options.notableLimit,
  })

  const nameById: Record<string, string | undefined> = {}
  for (const season of seasons) {
    for (const member of season.members) {
      if (member.displayName) nameById[member.id] = member.displayName
    }
  }

  const profilesByManagerId: Record<string, ManagerTendencyProfile> = {}
  let eligiblePicks = 0
  let scoredPicks = 0

  for (const [managerId, B] of Object.entries(signalB)) {
    eligiblePicks += B.eligiblePicks
    scoredPicks += B.scoredPicks
    profilesByManagerId[managerId] = {
      managerId,
      displayName: nameById[managerId],
      seasonIds,
      A: null,
      B,
      D: null,
    }
  }

  return {
    leagueId,
    seasonIds,
    profilesByManagerId,
    coverage: {
      eligiblePicks,
      scoredPicks,
      seasonsWithBoardAdp,
      seasonsMissingBoardAdp,
    },
  }
}
