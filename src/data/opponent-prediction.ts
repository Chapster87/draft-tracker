/**
 * Pure opponent pick prediction — ported from the validated logic prototype
 * (src/data/opponent-prediction-prototype.html, Live Opponent Pick Prediction
 * #40). Infers each opponent's live draft strategy from picks so far + A/B/D
 * tendency profiles + board ADP, and projects their next pick position and
 * likely players.
 *
 * Client-safe: profiles arrive as data — never value-import tendencies.ts
 * (puppeteer/fs would leak into the client bundle, #25). Type-only imports only.
 */

import type { ManagerTendencyProfile } from "./tendencies"
import type { LeagueTeam } from "./draft-state"

const POSITIONS = ["QB", "RB", "WR", "TE", "DST", "K"] as const
type Position = (typeof POSITIONS)[number]

/** Real-league round cutoffs (prototype compressed to 3/6 for its fixture). */
const EARLY_ROUNDS_MAX = 5
const LATE_ROUNDS_MIN = 10

const NEED_WEIGHT = 2
const HABIT_WEIGHT_SECOND_FRAC = 0.5
const SCARCITY_EMPTY_PENALTY = 4
const SCARCITY_LEFT_LOW = 2
const SCARCITY_LEFT_BONUS = 1
/** Early rounds only: pull toward the position of the best available player by ADP. */
const EARLY_TOP_BOARD_PULL = 1.5
const REACH_LIVE_THRESHOLD = 6
const REACH_HISTORY_THRESHOLD = 4
const REACH_WINDOW_SLACK = 2
const AUTOPILOT_THRESHOLD = 0.5

/** Habit-vs-need weight dial default (open parameter, prototype default 3). */
export const DEFAULT_HABIT_WEIGHT = 3

export interface PredictionPick {
  teamId: number
  playerId: number
  overallPick: number
}

export interface PredictionPlayer {
  id: number
  name: string
  position: string
  team?: string
  adp?: number | null
}

export interface ProjectedPosition {
  pos: string
  score: number
  reasons: string[]
}

export interface StrategyTagResult {
  tag: string
  confidence: "HIGH" | "MEDIUM" | "LOW"
  reasons: string[]
}

export interface OpponentPrediction {
  teamId: number
  round: number
  counts: Record<string, number>
  liveReach: number | null
  projected: ProjectedPosition[]
  tag: StrategyTagResult
  flags: string[]
  needs: string[]
  topNeed: string | null
}

export interface LikelyPlayersResult {
  top: PredictionPlayer[]
  watch: { player: PredictionPlayer; reachDelta: number }[]
  note: string | null
  scarcity: string | null
}

function roundOf(pick: number, numTeams: number): number {
  return Math.ceil(pick / numTeams)
}

/** Team on the clock at a given overall pick (snake order). */
export function snakeOwner(pick: number, pickOrder: number[]): number | null {
  const numTeams = pickOrder.length
  if (numTeams === 0) return null
  const round = roundOf(pick, numTeams)
  const idx = (pick - 1) % numTeams
  const slot = round % 2 === 1 ? idx + 1 : numTeams - idx
  return pickOrder[slot - 1] ?? null
}

/** Next overall pick where teamId picks, at or after fromPick. */
export function nextPickForTeam(
  teamId: number,
  fromPick: number,
  pickOrder: number[]
): number | null {
  const numTeams = pickOrder.length
  for (let p = Math.max(1, fromPick); p < fromPick + 2 * numTeams + 2; p++) {
    if (snakeOwner(p, pickOrder) === teamId) return p
  }
  return null
}

function positionCounts(
  picks: PredictionPick[],
  playersById: Record<number, PredictionPlayer | undefined>
): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const pos of POSITIONS) counts[pos] = 0
  for (const pk of picks) {
    const pos = playersById[pk.playerId]?.position
    if (pos) counts[pos] += 1
  }
  return counts
}

/** Position habits that apply at this round (middle rounds: none). */
function habitPositions(
  profile: ManagerTendencyProfile | null | undefined,
  round: number
): string[] {
  if (!profile) return []
  if (round <= EARLY_ROUNDS_MAX) return profile.A?.topPositions ?? []
  if (round >= LATE_ROUNDS_MIN) return profile.D?.topPositions ?? []
  return []
}

function rangeLabel(round: number): string {
  if (round <= EARLY_ROUNDS_MAX) return "early"
  if (round >= LATE_ROUNDS_MIN) return "late"
  return "middle"
}

/** Mean live reach of a team's picks: player.adp - overallPick. */
function meanReach(
  picks: PredictionPick[],
  playersById: Record<number, PredictionPlayer | undefined>
): number | null {
  if (picks.length === 0) return null
  let sum = 0
  for (const pk of picks) {
    const adp = playersById[pk.playerId]?.adp
    if (adp == null) return null
    sum += adp - pk.overallPick
  }
  return sum / picks.length
}

/** Highest required-slot deficit position (flex pressure ignored here). */
function topNeedPosition(
  counts: Record<string, number>,
  slots: Record<string, number>
): string | null {
  let best: string | null = null
  let bestD = -1
  for (const pos of POSITIONS) {
    const req = slots[pos] ?? 0
    if (req <= 0) continue
    const d = Math.max(0, req - (counts[pos] ?? 0))
    if (d > bestD) {
      best = pos
      bestD = d
    }
  }
  return best
}

/** Ranked projection of a team's next pick position, with reasons. */
function projectedPosition(input: {
  counts: Record<string, number>
  profile: ManagerTendencyProfile | null
  round: number
  slots: Record<string, number>
  players: PredictionPlayer[]
  draftedIds: Set<number>
  habitWeight: number
}): ProjectedPosition[] {
  const { counts, profile, round, slots, players, draftedIds, habitWeight } =
    input
  const flexOpen =
    (slots.FLEX ?? 0) > 0 &&
    (counts.RB ?? 0) + (counts.WR ?? 0) + (counts.TE ?? 0) <
      (slots.RB ?? 0) + (slots.WR ?? 0) + (slots.TE ?? 0) + (slots.FLEX ?? 0)
  const habits = habitPositions(profile, round)
  const availByPos: Record<string, number> = {}
  for (const pos of POSITIONS) {
    availByPos[pos] = players.filter(
      (p) => !draftedIds.has(p.id) && p.position === pos
    ).length
  }
  // Early rounds: needs are near-identical, and habits alone would ignore that
  // the top of the board is usually RB-heavy — pull toward the position of the
  // best available player by ADP.
  let topAvailPos: string | null = null
  if (round <= EARLY_ROUNDS_MAX) {
    let bestAdp: number | null = null
    for (const p of players) {
      if (draftedIds.has(p.id) || p.adp == null) continue
      if (bestAdp == null || p.adp < bestAdp) {
        bestAdp = p.adp
        topAvailPos = p.position
      }
    }
  }
  const out: ProjectedPosition[] = []
  for (const pos of POSITIONS) {
    let score = 0
    const reasons: string[] = []
    const req = slots[pos] ?? 0
    const have = counts[pos] ?? 0
    if (req > 0) {
      let d = Math.max(0, req - have)
      if ((pos === "RB" || pos === "WR" || pos === "TE") && flexOpen) d += 1
      if (d > 0) {
        score += d * NEED_WEIGHT
        reasons.push("need " + d)
      }
    }
    const hi = habits.indexOf(pos)
    if (hi === 0) {
      score += habitWeight
      reasons.push("habit #1")
    } else if (hi === 1) {
      score += habitWeight * HABIT_WEIGHT_SECOND_FRAC
      reasons.push("habit #2")
    }
    if (topAvailPos && pos === topAvailPos) {
      score += EARLY_TOP_BOARD_PULL
      reasons.push("board: top available is " + topAvailPos)
    }
    const nLeft = availByPos[pos]
    if (nLeft === 0) {
      score -= SCARCITY_EMPTY_PENALTY
      reasons.push("board empty")
    } else if (nLeft <= SCARCITY_LEFT_LOW) {
      score += SCARCITY_LEFT_BONUS
      reasons.push("only " + nLeft + " left")
    }
    out.push({ pos, score, reasons })
  }
  out.sort(
    (a, b) =>
      b.score - a.score ||
      POSITIONS.indexOf(a.pos as Position) -
        POSITIONS.indexOf(b.pos as Position)
  )
  return out
}

/** Live strategy tag: picks-so-far vs A/B/D history + board ADP. */
function strategyTag(input: {
  profile: ManagerTendencyProfile | null
  liveReach: number | null
  round: number
  counts: Record<string, number>
  slots: Record<string, number>
}): StrategyTagResult {
  const { profile, liveReach, round, counts, slots } = input
  if (!profile) {
    return {
      tag: "Unknown",
      confidence: "LOW",
      reasons: ["No A/B/D history — needs and board only"],
    }
  }
  const evidence = [
    profile.A?.status,
    profile.B?.status,
    profile.D?.status,
  ].filter((s) => s === "ok").length
  const confidence: StrategyTagResult["confidence"] =
    evidence >= 2 ? "HIGH" : evidence === 1 ? "MEDIUM" : "LOW"

  if (liveReach != null && liveReach >= REACH_LIVE_THRESHOLD) {
    return {
      tag: "Reacher",
      confidence,
      reasons: [
        "Live picks avg +" +
          Math.round(liveReach) +
          " picks ahead of board ADP",
      ],
    }
  }
  const B = profile.B
  const histReach = B?.meanReachDelta ?? 0
  if (B && histReach >= REACH_HISTORY_THRESHOLD) {
    const reasons = [
      "History: mean reach +" +
        Math.round(histReach) +
        " over " +
        B.scoredPicks +
        " scored picks",
    ]
    if (liveReach != null && liveReach > 0)
      reasons.push("Live: +" + Math.round(liveReach) + " so far")
    return { tag: "Reacher", confidence, reasons }
  }
  const autoRate = profile.D?.autoDraftLateRate ?? 0
  if (round >= LATE_ROUNDS_MIN && autoRate >= AUTOPILOT_THRESHOLD) {
    return {
      tag: "On autopilot",
      confidence,
      reasons: [
        Math.round(autoRate * 100) + "% of late picks were auto/assistant",
      ],
    }
  }
  const habits = habitPositions(profile, round)
  const topNeed = topNeedPosition(counts, slots)
  if (habits.length >= 2 && topNeed) {
    if (habits[0] === topNeed) {
      return {
        tag: "Need-driven",
        confidence,
        reasons: [
          habits[0] + "-first habit matches top need (" + topNeed + " deficit)",
        ],
      }
    }
    return {
      tag: "Habit-driven",
      confidence,
      reasons: [
        habits[0] +
          "-first habit in " +
          rangeLabel(round) +
          " rounds, but top need is " +
          topNeed,
      ],
    }
  }
  return {
    tag: "Best available",
    confidence,
    reasons: ["No habit signal this round — needs and board only"],
  }
}

/** Timing flags from D habits (K/DST rounds approaching). */
function timingFlags(input: {
  profile: ManagerTendencyProfile | null
  round: number
  counts: Record<string, number>
}): string[] {
  const { profile, round, counts } = input
  const flags: string[] = []
  const D = profile?.D
  if (!D || round < LATE_ROUNDS_MIN) return flags
  if (D.meanDstRound && counts.DST === 0 && round >= D.meanDstRound - 2) {
    flags.push("DST due — historically ~round " + Math.round(D.meanDstRound))
  }
  if (D.meanKRound && counts.K === 0 && round >= D.meanKRound - 2) {
    flags.push("K due — historically ~round " + Math.round(D.meanKRound))
  }
  return flags
}

/** Likely players for the on-clock seat at the projected position. */
export function likelyPlayers(input: {
  pos: string
  pickNumber: number
  players: PredictionPlayer[]
  playersById: Record<number, PredictionPlayer | undefined>
  draftedIds: Set<number>
  profile: ManagerTendencyProfile | null
}): LikelyPlayersResult {
  const { pos, pickNumber, players, playersById, draftedIds, profile } = input
  const avail = players
    .filter((p) => !draftedIds.has(p.id) && p.position === pos)
    .sort((a, b) => (a.adp ?? 999) - (b.adp ?? 999))
  let windowList = avail
  let note: string | null = null
  const B = profile?.B
  if (B && (B.meanReachDelta ?? 0) >= 2) {
    const cap =
      pickNumber + Math.round(B.meanReachDelta ?? 0) + REACH_WINDOW_SLACK
    const inWindow = avail.filter((p) => (p.adp ?? 999) <= cap)
    if (inWindow.length >= 1) {
      windowList = inWindow
      note = "Reach window: adp \u2264 " + cap
    }
  }
  const watch = (B?.notableReaches ?? [])
    .map((r) => ({ player: playersById[r.playerId], reachDelta: r.reachDelta }))
    .filter(
      (o): o is { player: PredictionPlayer; reachDelta: number } =>
        !!o.player && !draftedIds.has(o.player.id)
    )
    .slice(0, 3)
  const scarcity =
    avail.length < 3
      ? "Only " + avail.length + " " + pos + " left on the board"
      : null
  return { top: windowList.slice(0, 3), watch, note, scarcity }
}

/** Full per-opponent prediction for their next pick. */
export function computeOpponentPrediction(input: {
  teamId: number
  pickNumber: number
  pickOrder: number[]
  picks: PredictionPick[]
  players: PredictionPlayer[]
  playersById: Record<number, PredictionPlayer | undefined>
  slots: Record<string, number>
  profileByTeam: Record<number, ManagerTendencyProfile | null | undefined>
  habitWeight: number
}): OpponentPrediction {
  const {
    teamId,
    pickNumber,
    pickOrder,
    picks,
    players,
    playersById,
    slots,
    profileByTeam,
    habitWeight,
  } = input
  const teamPicks = picks.filter((p) => p.teamId === teamId)
  const profile = profileByTeam[teamId] ?? null
  const round = roundOf(pickNumber, pickOrder.length)
  const counts = positionCounts(teamPicks, playersById)
  const draftedIds = new Set(picks.map((p) => p.playerId))
  const liveReach = meanReach(teamPicks, playersById)
  const projected = projectedPosition({
    counts,
    profile,
    round,
    slots,
    players,
    draftedIds,
    habitWeight,
  })
  const tag = strategyTag({ profile, liveReach, round, counts, slots })
  const flags = timingFlags({ profile, round, counts })
  const needs: string[] = []
  for (const pos of POSITIONS) {
    const req = slots[pos] ?? 0
    const d = Math.max(0, req - (counts[pos] ?? 0))
    if (d > 0) needs.push(pos + d)
  }
  return {
    teamId,
    round,
    counts,
    liveReach,
    projected,
    tag,
    flags,
    needs,
    topNeed: topNeedPosition(counts, slots),
  }
}

/** teamId → tendency profile via each team's primary owner (SWID). */
export function computeProfileByTeam(
  leagueTeams: LeagueTeam[],
  profilesByManagerId: Record<string, ManagerTendencyProfile | undefined>
): Record<number, ManagerTendencyProfile | null | undefined> {
  const out: Record<number, ManagerTendencyProfile | null | undefined> = {}
  for (const t of leagueTeams) {
    out[t.id] = t.primaryOwner
      ? (profilesByManagerId[t.primaryOwner] ?? null)
      : null
  }
  return out
}
