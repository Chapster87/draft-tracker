import {
  DEFAULT_HISTORY_WINDOW,
  readCachedDraftHistory,
  type FantasyPosition,
  type SeasonDraftCache,
} from "./draft-history"
import { readBoardAdpMap } from "./board-adp"

/** Rounds treated as "early" for mean early-round reach (aligned with signal A). */
export const EARLY_ROUNDS_MAX = 5

/** First round treated as "late" for signal D (inclusive). */
export const LATE_ROUNDS_MIN = 10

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

/** Signal A — early-round position mix (rounds 1..EARLY_ROUNDS_MAX). */
export interface TendencySignalA {
  status: TendencySignalStatus
  /** Early-round picks attributed to this manager. */
  eligiblePicks: number
  /** Early picks with a resolved fantasy position. */
  scoredPicks: number
  /** Counts among scored early picks. */
  positionCounts: Partial<Record<FantasyPosition, number>>
  /** Share of scored early picks (0–1) by position. */
  positionShare: Partial<Record<FantasyPosition, number>>
  /** Highest-count positions first (ties keep stable pos order). */
  topPositions: FantasyPosition[]
}

/**
 * Signal D — late-round habits.
 * Position/team habits use human picks only (autoDraftTypeId === 0);
 * autoDraftLateRate still reflects all late eligible picks.
 */
export interface TendencySignalD {
  status: TendencySignalStatus
  /** Late-round picks attributed to this manager. */
  eligiblePicks: number
  /** Late human picks (auto filtered out). */
  humanPicks: number
  /** Late human picks with resolved position (flyer/handcuff corpus). */
  scoredHumanPicks: number
  /** Share of late eligible picks that were auto/assistant. */
  autoDraftLateRate: number | null
  /** Mean round of K picks (all attributed Ks; usually one/season). */
  meanKRound: number | null
  /** Mean round of DST picks. */
  meanDstRound: number | null
  /** Counts among late human picks with resolved position. */
  positionCounts: Partial<Record<FantasyPosition, number>>
  /** Share of scored late human picks (0–1) by position. */
  positionShare: Partial<Record<FantasyPosition, number>>
  /** Highest-count late positions first. */
  topPositions: FantasyPosition[]
  /** Share of late human positioned picks that are RB (derived). */
  lateRbShare: number | null
  /** Same-season same-NFL-team RB after an earlier RB (human late). */
  handcuffCount: number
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
  lateRoundsMin?: number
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

const FANTASY_POSITION_ORDER: FantasyPosition[] = [
  "QB",
  "RB",
  "WR",
  "TE",
  "DST",
  "K",
]

/** Starter slots only — FLEX/BENCH are not pure position. */
const LINEUP_SLOT_TO_POSITION: Record<number, FantasyPosition> = {
  0: "QB",
  2: "RB",
  4: "WR",
  6: "TE",
  16: "DST",
  17: "K",
}

function isHumanPick(autoDraftTypeId: number | undefined): boolean {
  return autoDraftTypeId == null || autoDraftTypeId === 0
}

function resolvePickPosition(pick: {
  position?: FantasyPosition
  lineupSlotId?: number
}): FantasyPosition | undefined {
  if (pick.position) return pick.position
  if (pick.lineupSlotId == null) return undefined
  return LINEUP_SLOT_TO_POSITION[pick.lineupSlotId]
}

function emptySignalA(eligiblePicks: number): TendencySignalA {
  return {
    status: signalStatus(eligiblePicks, 0),
    eligiblePicks,
    scoredPicks: 0,
    positionCounts: {},
    positionShare: {},
    topPositions: [],
  }
}

function summarizeA(
  eligiblePicks: number,
  positions: FantasyPosition[]
): TendencySignalA {
  const scoredPicks = positions.length
  if (scoredPicks === 0) return emptySignalA(eligiblePicks)

  const positionCounts: Partial<Record<FantasyPosition, number>> = {}
  for (const pos of positions) {
    positionCounts[pos] = (positionCounts[pos] ?? 0) + 1
  }

  const positionShare: Partial<Record<FantasyPosition, number>> = {}
  for (const pos of FANTASY_POSITION_ORDER) {
    const n = positionCounts[pos]
    if (n) positionShare[pos] = n / scoredPicks
  }

  const topPositions = FANTASY_POSITION_ORDER.filter(
    (pos) => (positionCounts[pos] ?? 0) > 0
  ).sort((a, b) => (positionCounts[b] ?? 0) - (positionCounts[a] ?? 0))

  return {
    status: signalStatus(eligiblePicks, scoredPicks),
    eligiblePicks,
    scoredPicks,
    positionCounts,
    positionShare,
    topPositions,
  }
}

/**
 * Pure A compute: early-round position mix per primaryOwner.
 * Position = pick.position, else unambiguous lineupSlotId; else omit from shares.
 */
export function computeSignalAByManager(
  seasons: SeasonDraftCache[],
  options: { earlyRoundsMax?: number } = {}
): Record<string, TendencySignalA> {
  const earlyRoundsMax = options.earlyRoundsMax ?? EARLY_ROUNDS_MAX

  const eligibleByManager: Record<string, number> = {}
  const positionsByManager: Record<string, FantasyPosition[]> = {}

  for (const season of seasons) {
    const ownerByTeam: Record<number, string> = {}
    for (const team of season.teams) {
      ownerByTeam[team.teamId] = team.primaryOwner
    }

    for (const pick of season.picks) {
      if (pick.roundId < 1 || pick.roundId > earlyRoundsMax) continue

      const managerId = pick.primaryOwner || ownerByTeam[pick.teamId]
      if (!managerId) continue

      eligibleByManager[managerId] = (eligibleByManager[managerId] ?? 0) + 1

      const pos = resolvePickPosition(pick)
      if (!pos) continue
      ;(positionsByManager[managerId] ??= []).push(pos)
    }
  }

  const out: Record<string, TendencySignalA> = {}
  for (const managerId of Object.keys(eligibleByManager)) {
    out[managerId] = summarizeA(
      eligibleByManager[managerId] ?? 0,
      positionsByManager[managerId] ?? []
    )
  }
  return out
}

/** Optional NFL team abbrev when history enrichment has run. */
type PickNflTeam = { nflTeam?: string }

function resolvePickNflTeam(pick: PickNflTeam): string | undefined {
  const raw = pick.nflTeam?.trim()
  if (!raw) return undefined
  const team = raw.toUpperCase()
  if (team === "FA") return undefined
  return team
}

function emptySignalD(eligiblePicks: number): TendencySignalD {
  return {
    status: signalStatus(eligiblePicks, 0),
    eligiblePicks,
    humanPicks: 0,
    scoredHumanPicks: 0,
    autoDraftLateRate: eligiblePicks > 0 ? 1 : null,
    meanKRound: null,
    meanDstRound: null,
    positionCounts: {},
    positionShare: {},
    topPositions: [],
    lateRbShare: null,
    handcuffCount: 0,
  }
}

function statusD(
  eligiblePicks: number,
  humanPicks: number,
  scoredHumanPicks: number,
  hasKdTiming: boolean
): TendencySignalStatus {
  if (eligiblePicks <= 0) return "empty"
  if (humanPicks <= 0) return "empty"
  if (scoredHumanPicks <= 0 && !hasKdTiming) return "partial"
  if (scoredHumanPicks < humanPicks) return "partial"
  return "ok"
}

function summarizeD(args: {
  eligiblePicks: number
  humanPicks: number
  scoredHumanPicks: number
  autoLatePicks: number
  kRounds: number[]
  dstRounds: number[]
  latePositions: FantasyPosition[]
  handcuffCount: number
}): TendencySignalD {
  const {
    eligiblePicks,
    humanPicks,
    scoredHumanPicks,
    autoLatePicks,
    kRounds,
    dstRounds,
    latePositions,
    handcuffCount,
  } = args

  if (eligiblePicks <= 0) return emptySignalD(0)

  const hasKdTiming = kRounds.length > 0 || dstRounds.length > 0

  const positionCounts: Partial<Record<FantasyPosition, number>> = {}
  for (const pos of latePositions) {
    positionCounts[pos] = (positionCounts[pos] ?? 0) + 1
  }
  const scoredMix = latePositions.length
  const positionShare: Partial<Record<FantasyPosition, number>> = {}
  for (const pos of FANTASY_POSITION_ORDER) {
    const n = positionCounts[pos]
    if (n) positionShare[pos] = n / scoredMix
  }
  const topPositions = FANTASY_POSITION_ORDER.filter(
    (pos) => (positionCounts[pos] ?? 0) > 0
  ).sort((a, b) => (positionCounts[b] ?? 0) - (positionCounts[a] ?? 0))

  return {
    status: statusD(eligiblePicks, humanPicks, scoredHumanPicks, hasKdTiming),
    eligiblePicks,
    humanPicks,
    scoredHumanPicks,
    autoDraftLateRate: autoLatePicks / eligiblePicks,
    meanKRound: mean(kRounds),
    meanDstRound: mean(dstRounds),
    positionCounts,
    positionShare,
    topPositions,
    lateRbShare: scoredMix > 0 ? (positionCounts.RB ?? 0) / scoredMix : null,
    handcuffCount,
  }
}

/**
 * Pure D compute: late-round habits per primaryOwner.
 * Auto picks excluded from position/team habits; included in autoDraftLateRate.
 * Handcuffs require pick.nflTeam (enrichment); otherwise count stays 0.
 */
export function computeSignalDByManager(
  seasons: SeasonDraftCache[],
  options: { lateRoundsMin?: number } = {}
): Record<string, TendencySignalD> {
  const lateRoundsMin = options.lateRoundsMin ?? LATE_ROUNDS_MIN

  const eligibleByManager: Record<string, number> = {}
  const humanByManager: Record<string, number> = {}
  const scoredHumanByManager: Record<string, number> = {}
  const autoLateByManager: Record<string, number> = {}
  const kRoundsByManager: Record<string, number[]> = {}
  const dstRoundsByManager: Record<string, number[]> = {}
  const latePositionsByManager: Record<string, FantasyPosition[]> = {}
  const handcuffByManager: Record<string, number> = {}

  for (const season of seasons) {
    const ownerByTeam: Record<number, string> = {}
    for (const team of season.teams) {
      ownerByTeam[team.teamId] = team.primaryOwner
    }

    // RB NFL teams already rostered this season (any round) → handcuff detect.
    const rbTeamsByManager: Record<string, Set<string>> = {}

    const picks = season.picks
      .slice()
      .sort((a, b) => a.overallPickNumber - b.overallPickNumber)

    for (const pick of picks) {
      const managerId = pick.primaryOwner || ownerByTeam[pick.teamId]
      if (!managerId) continue

      const human = isHumanPick(pick.autoDraftTypeId)
      const pos = resolvePickPosition(pick)
      const nflTeam = resolvePickNflTeam(pick as PickNflTeam)
      const late = pick.roundId >= lateRoundsMin

      if (late) {
        eligibleByManager[managerId] = (eligibleByManager[managerId] ?? 0) + 1
        if (human) {
          humanByManager[managerId] = (humanByManager[managerId] ?? 0) + 1
          if (pos) {
            scoredHumanByManager[managerId] =
              (scoredHumanByManager[managerId] ?? 0) + 1
            ;(latePositionsByManager[managerId] ??= []).push(pos)
          }
        } else {
          autoLateByManager[managerId] = (autoLateByManager[managerId] ?? 0) + 1
        }
      }

      // K/DST timing: human picks only (any round).
      if (human && pos === "K") {
        ;(kRoundsByManager[managerId] ??= []).push(pick.roundId)
      }
      if (human && pos === "DST") {
        ;(dstRoundsByManager[managerId] ??= []).push(pick.roundId)
      }

      // Handcuff: human late RB on an NFL team this manager already rostered at RB.
      if (pos === "RB" && nflTeam) {
        const prior = (rbTeamsByManager[managerId] ??= new Set<string>())
        if (late && human && prior.has(nflTeam)) {
          handcuffByManager[managerId] = (handcuffByManager[managerId] ?? 0) + 1
        }
        // Roster ownership counts even if auto — the chair holds the player.
        prior.add(nflTeam)
      }
    }
  }

  const out: Record<string, TendencySignalD> = {}
  for (const managerId of Object.keys(eligibleByManager)) {
    out[managerId] = summarizeD({
      eligiblePicks: eligibleByManager[managerId] ?? 0,
      humanPicks: humanByManager[managerId] ?? 0,
      scoredHumanPicks: scoredHumanByManager[managerId] ?? 0,
      autoLatePicks: autoLateByManager[managerId] ?? 0,
      kRounds: kRoundsByManager[managerId] ?? [],
      dstRounds: dstRoundsByManager[managerId] ?? [],
      latePositions: latePositionsByManager[managerId] ?? [],
      handcuffCount: handcuffByManager[managerId] ?? 0,
    })
  }
  return out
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
 * Load cached history + local board ADP tables; build per-manager profiles (A/B/D).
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

  const signalA = computeSignalAByManager(seasons, {
    earlyRoundsMax: options.earlyRoundsMax,
  })
  const signalB = computeSignalBByManager(seasons, boardAdpBySeason, {
    earlyRoundsMax: options.earlyRoundsMax,
    notableLimit: options.notableLimit,
  })
  const signalD = computeSignalDByManager(seasons, {
    lateRoundsMin: options.lateRoundsMin,
  })

  const nameById: Record<string, string | undefined> = {}
  for (const season of seasons) {
    for (const member of season.members) {
      if (member.displayName) nameById[member.id] = member.displayName
    }
  }

  // Union manager keys across signals (A/D may exist where B has zero eligibles).
  const managerIds: Record<string, true> = {}
  for (const id of Object.keys(signalA)) managerIds[id] = true
  for (const id of Object.keys(signalB)) managerIds[id] = true
  for (const id of Object.keys(signalD)) managerIds[id] = true

  const profilesByManagerId: Record<string, ManagerTendencyProfile> = {}
  let eligiblePicks = 0
  let scoredPicks = 0

  for (const managerId of Object.keys(managerIds)) {
    const B = signalB[managerId] ?? null
    if (B) {
      eligiblePicks += B.eligiblePicks
      scoredPicks += B.scoredPicks
    }
    profilesByManagerId[managerId] = {
      managerId,
      displayName: nameById[managerId],
      seasonIds,
      A: signalA[managerId] ?? null,
      B,
      D: signalD[managerId] ?? null,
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
