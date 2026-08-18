import fs from "fs/promises"
import path from "path"
import { readPlayerPoolStore } from "./player-store"
import type { DraftState, LeagueSettingsSnapshot } from "./draft-state"
import type { EnginePlayer } from "./espn-player-map"

/**
 * Draft session manager — user-facing draft sessions that run without a live
 * ESPN draft. Two modes:
 *
 * - mock: bots autopick the other teams on a timer (best available by ADP);
 *   the session holds at the user's seat until they record their pick (with an
 *   autopick-for-me escape hatch).
 * - manual: no timer; the user records every pick by hand.
 *
 * Sessions seed from the real league snapshot (non-fatal fallback to a
 * synthetic league), persist to data/draft-session.json (gitignored) so they
 * survive page reloads and server restarts, and feed the poll route the same
 * DraftState shape as a live draft.
 */

const TEAM_COUNT = 12
const ROSTER_SPOTS = 16
const TOTAL_PICKS = TEAM_COUNT * ROSTER_SPOTS

const SESSION_PATH = path.join(process.cwd(), "data", "draft-session.json")

// Real-league round-1 order used when no seed is available.
const FALLBACK_PICK_ORDER = [11, 2, 7, 12, 8, 1, 4, 10, 6, 9, 5, 3]

const FALLBACK_SETTINGS: LeagueSettingsSnapshot = {
  teamCount: TEAM_COUNT,
  scoringLabel: "PPR",
  receptionPoints: 1,
  rosterSize: ROSTER_SPOTS,
  playoffTeams: 6,
  draftType: "SNAKE",
  pickOrder: FALLBACK_PICK_ORDER,
  rosterSlots: { QB: 1, RB: 2, WR: 2, TE: 1, DST: 1, K: 1, FLEX: 1, BENCH: 7 },
}

export type DraftSessionMode = "mock" | "manual"
export type DraftSessionStatus = "idle" | "running" | "paused" | "complete"

export interface DraftSessionPick {
  overall: number
  teamId: number
  playerId: number
}

interface PersistedSession {
  mode: DraftSessionMode
  startedAt: number
  /** When paused, the frozen timestamp; null while running. */
  pausedAt: number | null
  picks: DraftSessionPick[]
  seed: DraftState
}

/** Runtime copy (module-level, like the player pool cache). */
let session: PersistedSession | null = null
let sessionLoaded = false

async function readSession(): Promise<PersistedSession | null> {
  if (sessionLoaded) return session
  sessionLoaded = true
  try {
    const raw = await fs.readFile(SESSION_PATH, "utf-8")
    session = JSON.parse(raw) as PersistedSession
  } catch {
    session = null
  }
  return session
}

async function writeSession(): Promise<void> {
  if (!session) return
  try {
    await fs.writeFile(SESSION_PATH, JSON.stringify(session, null, 2), "utf-8")
  } catch (err) {
    console.error("Failed to persist draft session:", err)
  }
}

function pickIntervalMs(): number {
  const raw = process.env.MOCK_PICK_INTERVAL_MS
  const n = raw ? Number(raw) : NaN
  return Number.isFinite(n) && n > 0 ? n : 8000
}

/** Snake-order team for a 1-based overall pick. */
function teamForPick(overall: number, pickOrder: number[]): number {
  const n = pickOrder.length
  const round = Math.floor((overall - 1) / n)
  const slot = (overall - 1) % n
  const idx = round % 2 === 0 ? slot : n - 1 - slot
  return pickOrder[idx]
}

function orderOf(s: PersistedSession): number[] {
  const order = s.seed.settingsSnapshot?.pickOrder
  return order && order.length > 0 ? order : FALLBACK_PICK_ORDER
}

/** Best available player by ADP from the session pool (undrafted only). */
function bestAvailable(
  s: PersistedSession,
  draftedIds: Set<number>
): EnginePlayer | undefined {
  return Object.values(s.seed.players ?? {})
    .filter((p) => p.adp > 0 && !draftedIds.has(p.id))
    .sort((a, b) => a.adp - b.adp)[0]
}

// ---- seeds (mirrors the old mock simulator) ----

/** Synthetic fallback seed used when the real league snapshot is unreachable. */
async function fallbackSeed(): Promise<DraftState> {
  const store = await readPlayerPoolStore()
  const players = Object.keys(store.players).length
    ? store.players
    : synthPlayers()
  const teams: Record<number, string> = {}
  const leagueTeams = FALLBACK_PICK_ORDER.map((id, i) => {
    teams[id] = `Mock Team ${i + 1}`
    return {
      id,
      name: teams[id],
      abbrev: `M${i + 1}`,
      ownerName: null,
      draftSlot: i + 1,
    }
  })
  const envTeam = Number(process.env.TEAM_ID)
  return {
    currentPick: {
      overallPick: 1,
      teamId: FALLBACK_PICK_ORDER[0],
      playerId: -1,
    },
    recentPicks: [],
    teams,
    leagueTeams,
    settingsSnapshot: FALLBACK_SETTINGS,
    scoringRules: { "53": 1 },
    players,
    leagueName: "Mock Draft (no ESPN)",
    defaultTeamId:
      !Number.isNaN(envTeam) && leagueTeams.some((t) => t.id === envTeam)
        ? envTeam
        : FALLBACK_PICK_ORDER[0],
    status: "success",
  }
}

/** Synthetic pool (used when the disk pool is empty AND the seed failed). */
function synthPlayers(): Record<number, EnginePlayer> {
  const out: Record<number, EnginePlayer> = {}
  const positions: EnginePlayer["position"][] = [
    "QB",
    "RB",
    "WR",
    "TE",
    "DST",
    "K",
  ]
  for (let i = 1; i <= 240; i++) {
    const position = positions[(i - 1) % positions.length]
    out[i] = {
      id: i,
      name: `Mock Player ${i}`,
      position,
      team: "FA",
      adp: i,
      projectedPoints: Math.max(0, 250 - i * 1.5),
      projectedReceptions:
        position === "WR" || position === "TE" || position === "RB"
          ? Math.max(0, 100 - i * 0.5)
          : 0,
      sosRating: 5,
      tier: i <= 12 ? 1 : i <= 36 ? 2 : i <= 60 ? 3 : i <= 100 ? 4 : 5,
    }
  }
  return out
}

// ---- lifecycle ----

export async function startDraftSession(
  mode: DraftSessionMode,
  seed: () => Promise<DraftState>
): Promise<void> {
  let seedState: DraftState
  try {
    seedState = await seed()
  } catch {
    seedState = await fallbackSeed()
  }
  if (!seedState.players || Object.keys(seedState.players).length === 0) {
    seedState = { ...seedState, players: synthPlayers() }
  }
  session = {
    mode,
    startedAt: Date.now(),
    pausedAt: null,
    picks: [],
    seed: seedState,
  }
  await writeSession()
}

export async function stopDraftSession(): Promise<void> {
  session = null
  try {
    await fs.rm(SESSION_PATH, { force: true })
  } catch (err) {
    console.error("Failed to remove draft session file:", err)
  }
}

export async function pauseDraftSession(): Promise<void> {
  const s = await readSession()
  if (s && s.pausedAt == null) {
    s.pausedAt = Date.now()
    await writeSession()
  }
}

export async function resumeDraftSession(): Promise<void> {
  const s = await readSession()
  if (s && s.pausedAt != null) {
    s.startedAt += Date.now() - s.pausedAt
    s.pausedAt = null
    await writeSession()
  }
}

export async function resetDraftSession(): Promise<void> {
  const s = await readSession()
  if (s) {
    s.picks = []
    s.startedAt = Date.now()
    s.pausedAt = null
    await writeSession()
  }
}

// ---- pick recording ----

export async function recordDraftPick(
  playerId: number
): Promise<{ ok: boolean; error?: string }> {
  const s = await readSession()
  if (!s) return { ok: false, error: "No active draft session" }
  if (s.pausedAt != null) return { ok: false, error: "Draft is paused" }
  const nextPick = s.picks.length + 1
  if (nextPick > TOTAL_PICKS) return { ok: false, error: "Draft is complete" }
  const teamId = teamForPick(nextPick, orderOf(s))
  if (s.mode === "mock") {
    const userTeam = s.seed.defaultTeamId
    if (userTeam == null || teamId !== userTeam) {
      return {
        ok: false,
        error: "Not your pick — bots draft for the other teams in mock mode",
      }
    }
  }
  const draftedIds = new Set(s.picks.map((p) => p.playerId))
  if (draftedIds.has(playerId)) {
    return { ok: false, error: "Player already drafted" }
  }
  if (!s.seed.players?.[playerId]) {
    return { ok: false, error: "Unknown player id" }
  }
  s.picks.push({ overall: nextPick, teamId, playerId })
  await writeSession()
  return { ok: true }
}

export async function autopickCurrentSeat(): Promise<{
  ok: boolean
  error?: string
}> {
  const s = await readSession()
  if (!s) return { ok: false, error: "No active draft session" }
  const nextPick = s.picks.length + 1
  if (nextPick > TOTAL_PICKS) return { ok: false, error: "Draft is complete" }
  const draftedIds = new Set(s.picks.map((p) => p.playerId))
  const player = bestAvailable(s, draftedIds)
  if (!player) return { ok: false, error: "No undrafted players available" }
  s.picks.push({
    overall: nextPick,
    teamId: teamForPick(nextPick, orderOf(s)),
    playerId: player.id,
  })
  await writeSession()
  return { ok: true }
}

// ---- state derivation ----

/**
 * Mock mode: apply timer-based bot picks, capped at the user's seat (the
 * session holds there until the user records their own pick).
 */
function advanceMock(s: PersistedSession): boolean {
  if (s.mode !== "mock" || s.pausedAt != null) return false
  const autoMade = Math.floor((Date.now() - s.startedAt) / pickIntervalMs())
  if (autoMade <= 0) return false
  const userTeam = s.seed.defaultTeamId
  let changed = false
  for (let i = 0; i < autoMade; i++) {
    const nextPick = s.picks.length + 1
    if (nextPick > TOTAL_PICKS) break
    const teamId = teamForPick(nextPick, orderOf(s))
    if (userTeam != null && teamId === userTeam) break // hold at the user's seat
    const player = bestAvailable(s, new Set(s.picks.map((p) => p.playerId)))
    if (!player) break
    s.picks.push({ overall: nextPick, teamId, playerId: player.id })
    changed = true
  }
  return changed
}

/** Session-derived DraftState for the poll route (same shape as live). */
export async function getSessionDraftState(): Promise<DraftState | null> {
  const s = await readSession()
  if (!s) return null
  if (advanceMock(s)) await writeSession()
  const order = orderOf(s)
  const made = s.picks.length
  const last = s.picks[made - 1]
  const currentPick =
    made < TOTAL_PICKS
      ? {
          overallPick: made + 1,
          teamId: teamForPick(made + 1, order),
          playerId: -1,
        }
      : { overallPick: last.overall, teamId: last.teamId, playerId: last.playerId }
  return {
    ...s.seed,
    currentPick,
    recentPicks: [...s.picks].reverse().map((p) => ({
      overallPick: p.overall,
      playerId: p.playerId,
      teamId: p.teamId,
    })),
    status: "success",
  }
}

/** Control-panel view of the session (mode, status, on-clock seat). */
export async function getSessionInfo(): Promise<{
  active: boolean
  mode: DraftSessionMode | null
  status: DraftSessionStatus
  nextPick: number
  totalPicks: number
  onClockTeamId: number | null
  isUserSeat: boolean
  draftedCount: number
} | null> {
  const s = await readSession()
  if (!s) return null
  if (advanceMock(s)) await writeSession()
  const made = s.picks.length
  const order = orderOf(s)
  const onClockTeamId =
    made < TOTAL_PICKS ? teamForPick(made + 1, order) : null
  const status: DraftSessionStatus =
    made >= TOTAL_PICKS
      ? "complete"
      : s.pausedAt != null
        ? "paused"
        : "running"
  return {
    active: true,
    mode: s.mode,
    status,
    nextPick: made + 1,
    totalPicks: TOTAL_PICKS,
    onClockTeamId,
    isUserSeat:
      s.mode === "manual"
        ? true
        : s.seed.defaultTeamId != null &&
          onClockTeamId === s.seed.defaultTeamId,
    draftedCount: made,
  }
}

/** True when a session is active; MOCK_DRAFT env auto-starts one at boot. */
export async function isDraftSessionActive(): Promise<boolean> {
  const s = await readSession()
  if (s) return true
  if (process.env.MOCK_DRAFT === "true") {
    await startDraftSession("mock", fallbackSeed)
    return true
  }
  return false
}
