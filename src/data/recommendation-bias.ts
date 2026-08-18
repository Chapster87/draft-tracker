// Keep in sync with tendencies.ts exports (mirrored locally so the client
// bundle never pulls in the server-side compute graph: tendencies ->
// draft-history -> auth-helper -> puppeteer).
const EARLY_ROUNDS_MAX = 5
const LATE_ROUNDS_MIN = 10
import type { ManagerTendencyProfile } from "./tendencies"
import type { FantasyPosition } from "./draft-history"

const POSITIONS: FantasyPosition[] = ["QB", "RB", "WR", "TE", "DST", "K"]

/** Share at/above which an opponent is considered to "contest" a position. */
const CONTESTED_SHARE = 0.35
/** Position-level down-rank for contested positions. */
const DOWN_MULT = 0.85
/** Player-level down-rank for players an opponent has reached for before. */
const REACH_MULT = 0.85
/** Slight up-rank for positions no opponent ahead contests (depletion risk). */
const UP_MULT = 1.05

export interface YouCentricBiasInput {
  /** Next pick to be made overall (1-based). */
  currentOverallPick: number
  /** teamIds in round-1 draft order (settingsSnapshot.pickOrder). */
  pickOrder: number[]
  numTeams: number
  /** Seat the recommendations are computed for. */
  targetTeamId: number
  /** teamId → manager SWID (LeagueTeam.primaryOwner). */
  primaryOwnerByTeam: Record<number, string>
  /** A/B/D profiles keyed by manager SWID. */
  profilesByManagerId: Record<string, ManagerTendencyProfile>
}

export interface OpponentAhead {
  teamId: number
  /** Overall pick number where they pick next. */
  pickNumber: number
  managerId?: string
  displayName?: string
  /** Positions this opponent tends to take in this round range (chips). */
  likelyPositions: FantasyPosition[]
  /** Players this opponent has historically reached for (B notableReaches). */
  reachedPlayerIds: number[]
}

export interface PositionBias {
  multiplier: number
  reasons: string[]
}

export interface ReachBias {
  playerId: number
  multiplier: number
  reasons: string[]
}

export interface YouCentricBiasResult {
  /** The seat's upcoming pick number (-1 if not found). */
  seatNextPick: number
  /** Opponents who pick before the seat's next pick, in pick order. */
  opponentsAhead: OpponentAhead[]
  /** Per-position multipliers derived from opponents' A/D habits. */
  positionMultipliers: Record<FantasyPosition, PositionBias>
  /** Player-level multipliers from opponents' B reach targets. */
  reachedPlayers: ReachBias[]
}

/** Team on the clock at a given overall pick (snake order). */
export function ownerOfPick(
  pick: number,
  pickOrder: number[],
  numTeams: number
): number | null {
  if (numTeams <= 0 || pickOrder.length === 0 || pick <= 0) return null
  const round = Math.ceil(pick / numTeams)
  const idx = (pick - 1) % numTeams
  const slot = round % 2 === 1 ? idx + 1 : numTeams - idx
  return pickOrder[slot - 1] ?? null
}

/**
 * Next overall pick where the target seat is on the clock (at or after currentPick).
 * Scans up to two rounds ahead: the largest gap between a seat's picks is
 * 2*numTeams - 1 (e.g. slot 1 picking at 1 then 24 in a 12-team snake).
 */
export function nextSeatPick(
  currentPick: number,
  pickOrder: number[],
  numTeams: number,
  targetTeamId: number
): number {
  const start = Math.max(1, currentPick)
  const limit = start + 2 * Math.max(1, numTeams)
  for (let p = start; p < limit; p++) {
    if (ownerOfPick(p, pickOrder, numTeams) === targetTeamId) return p
  }
  return -1
}

/** Which A/D position-habit signal applies at this round (middle rounds → none). */
function shareForRound(
  profile: ManagerTendencyProfile | undefined,
  round: number
): Partial<Record<FantasyPosition, number>> | null {
  if (!profile) return null
  if (round <= EARLY_ROUNDS_MAX) return profile.A?.positionShare ?? null
  if (round >= LATE_ROUNDS_MIN) return profile.D?.positionShare ?? null
  return null
}

function topForRound(
  profile: ManagerTendencyProfile | undefined,
  round: number
): FantasyPosition[] | null {
  if (!profile) return null
  if (round <= EARLY_ROUNDS_MAX) return profile.A?.topPositions ?? null
  if (round >= LATE_ROUNDS_MIN) return profile.D?.topPositions ?? null
  return null
}

function opponentLabel(
  teamId: number,
  displayName?: string,
  managerId?: string
): string {
  if (displayName) return displayName
  if (managerId) return managerId.slice(0, 8) + "…"
  return `Team ${teamId}`
}

/**
 * Light you-centric bias for the active seat's upcoming pick.
 *
 * Opponents picking before the seat (same round, snake order) contribute:
 * - A/D position habits: down-rank positions they contest; slight up-rank of
 *   positions no one ahead contests (depletion risk).
 * - B reach targets: down-rank specific players they have historically reached for.
 * Middle rounds use only B. Missing profiles contribute nothing.
 */
export function computeYouCentricBias(
  input: YouCentricBiasInput
): YouCentricBiasResult {
  const {
    currentOverallPick,
    pickOrder,
    numTeams,
    targetTeamId,
    primaryOwnerByTeam,
    profilesByManagerId,
  } = input

  const positionMultipliers = {} as Record<FantasyPosition, PositionBias>
  for (const pos of POSITIONS) {
    positionMultipliers[pos] = { multiplier: 1, reasons: [] }
  }

  const seatNextPick = nextSeatPick(
    currentOverallPick,
    pickOrder,
    numTeams,
    targetTeamId
  )
  if (seatNextPick === -1) {
    return {
      seatNextPick,
      opponentsAhead: [],
      positionMultipliers,
      reachedPlayers: [],
    }
  }

  const opponentsAhead: OpponentAhead[] = []
  const contested = new Set<FantasyPosition>()
  const reachedByPlayer = new Map<number, ReachBias>()
  let sawPositionKnowledge = false

  for (let p = Math.max(1, currentOverallPick); p < seatNextPick; p++) {
    const teamId = ownerOfPick(p, pickOrder, numTeams)
    if (teamId === null || teamId === targetTeamId) continue

    const managerId = primaryOwnerByTeam[teamId]
    const profile = managerId ? profilesByManagerId[managerId] : undefined
    const round = Math.ceil(p / numTeams)
    const label = opponentLabel(teamId, profile?.displayName, managerId)

    opponentsAhead.push({
      teamId,
      pickNumber: p,
      managerId,
      displayName: profile?.displayName,
      likelyPositions: (topForRound(profile, round) ?? []).slice(0, 2),
      reachedPlayerIds: profile?.B?.notableReaches.map((r) => r.playerId) ?? [],
    })

    // Position-level: down-rank positions they contest (A early / D late).
    const share = shareForRound(profile, round)
    if (share) {
      sawPositionKnowledge = true
      for (const pos of POSITIONS) {
        const s = share[pos] ?? 0
        if (s >= CONTESTED_SHARE) {
          contested.add(pos)
          const bias = positionMultipliers[pos]
          if (bias.multiplier > DOWN_MULT) bias.multiplier = DOWN_MULT
          bias.reasons.push(
            `${label} takes ${pos} in ${Math.round(s * 100)}% of ${
              round <= EARLY_ROUNDS_MAX ? "early" : "late"
            } drafts`
          )
        }
      }
    }

    // Player-level: down-rank players they have reached for before (B).
    for (const obs of profile?.B?.notableReaches ?? []) {
      const existing = reachedByPlayer.get(obs.playerId)
      if (existing) {
        if (existing.multiplier > REACH_MULT) existing.multiplier = REACH_MULT
        existing.reasons.push(
          `${label} reached +${obs.reachDelta.toFixed(1)} rds early`
        )
      } else {
        reachedByPlayer.set(obs.playerId, {
          playerId: obs.playerId,
          multiplier: REACH_MULT,
          reasons: [`${label} reached +${obs.reachDelta.toFixed(1)} rds early`],
        })
      }
    }
  }

  // Collective up-rank: positions no opponent ahead contests (pool stays intact).
  // Only when we actually know the opponents' position habits; an unknown
  // opponent (no profile / no applicable signal) must not bias anything.
  if (sawPositionKnowledge) {
    for (const pos of POSITIONS) {
      if (!contested.has(pos)) {
        positionMultipliers[pos].multiplier = UP_MULT
        positionMultipliers[pos].reasons.push(
          "No opponent ahead contests this position — pool intact"
        )
      }
    }
  }

  // A manager who picks twice in the window would otherwise repeat a reason.
  for (const pos of POSITIONS) {
    positionMultipliers[pos].reasons = Array.from(
      new Set(positionMultipliers[pos].reasons)
    )
  }
  for (const r of Array.from(reachedByPlayer.values())) {
    r.reasons = Array.from(new Set(r.reasons))
  }

  return {
    seatNextPick,
    opponentsAhead,
    positionMultipliers,
    reachedPlayers: Array.from(reachedByPlayer.values()),
  }
}
