/**
 * Offline FantasyFootballCalculator PPR ADP → local board-ADP tables (signal B).
 *
 * Source: https://fantasyfootballcalculator.com/api/v1/adp/ppr?teams=12&year={season}&position=all
 *
 * Requires: valid espn-cookies.json for ESPN player-id join (npm run login).
 * Usage: npm run extract-board-adp [-- --season=2024]
 */
import axios from "axios"
import fs from "fs/promises"
import path from "path"
import {
  ESPN_POSITION_BY_ID,
  ESPN_TEAM_BY_ID,
  type EspnRawPlayerEntry,
} from "../src/data/espn-player-map"
import { getValidCookies } from "../src/helpers/auth-helper"

const OUT_DIR = path.join(process.cwd(), "data", "board-adp")
const OVERRIDES_PATH = path.join(OUT_DIR, "overrides.json")

const FFC_ADP_URL =
  "https://fantasyfootballcalculator.com/api/v1/adp/ppr?teams=12&year={year}&position=all"

const LM_API = "https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl"
const CHROME_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"

/** Seasons available on FFC historical ADP (probe-confirmed 2018–2026). */
const SEASONS = [2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026] as const

type FantasyPos = "QB" | "RB" | "WR" | "TE" | "DST" | "K"

interface FfcPlayer {
  player_id?: number
  name?: string
  position?: string
  team?: string
  adp?: number
}

interface FfcResponse {
  status?: string
  meta?: {
    type?: string
    teams?: number
    rounds?: number
    total_drafts?: number
    start_date?: string
    end_date?: string
  }
  players?: FfcPlayer[]
}

interface BoardRow {
  /** 1-based order on the FFC list (for overrides + logs). */
  listRank: number
  ffcPlayerId?: number
  name: string
  team: string
  position: FantasyPos
  boardAdp: number
}

interface DirPlayer {
  id: number
  name: string
  position: FantasyPos
  team: string
}

interface OverridesFile {
  /** seasonId → listRank → espnPlayerId */
  bySeasonRank?: Record<string, Record<string, number>>
  notes?: Record<string, Record<string, string>>
}

interface SeasonBoardAdp {
  seasonId: number
  source: "ffc-ppr-12team"
  extractedAt: string
  meta?: FfcResponse["meta"]
  boardAdpByPlayerId: Record<string, number>
  skipped?: Array<{
    listRank: number
    name: string
    team: string
    position: string
    boardAdp: number
    reason: "unmatched" | "ambiguous" | "bad-row"
  }>
}

const TEAM_ALIASES: Record<string, string> = {
  WSH: "WAS",
  WAS: "WAS",
  JAC: "JAX",
  JAX: "JAX",
  LV: "LV",
  OAK: "LV",
  LAR: "LAR",
  LA: "LAR",
  STL: "LAR",
  LAC: "LAC",
  SD: "LAC",
}

/** FFC position codes → engine / ESPN fantasy codes. */
const FFC_POS: Record<string, FantasyPos> = {
  QB: "QB",
  RB: "RB",
  WR: "WR",
  TE: "TE",
  DEF: "DST",
  DST: "DST",
  PK: "K",
  K: "K",
}

/** FFC "Baltimore Defense" → ESPN "Ravens D/ST" via team abbrev. */
const DST_NAME_BY_TEAM: Record<string, string> = {
  ARI: "Cardinals D/ST",
  ATL: "Falcons D/ST",
  BAL: "Ravens D/ST",
  BUF: "Bills D/ST",
  CAR: "Panthers D/ST",
  CHI: "Bears D/ST",
  CIN: "Bengals D/ST",
  CLE: "Browns D/ST",
  DAL: "Cowboys D/ST",
  DEN: "Broncos D/ST",
  DET: "Lions D/ST",
  GB: "Packers D/ST",
  HOU: "Texans D/ST",
  IND: "Colts D/ST",
  JAX: "Jaguars D/ST",
  JAC: "Jaguars D/ST",
  KC: "Chiefs D/ST",
  LAC: "Chargers D/ST",
  LAR: "Rams D/ST",
  LV: "Raiders D/ST",
  OAK: "Raiders D/ST",
  MIA: "Dolphins D/ST",
  MIN: "Vikings D/ST",
  NE: "Patriots D/ST",
  NO: "Saints D/ST",
  NYG: "Giants D/ST",
  NYJ: "Jets D/ST",
  PHI: "Eagles D/ST",
  PIT: "Steelers D/ST",
  SEA: "Seahawks D/ST",
  SF: "49ers D/ST",
  TB: "Buccaneers D/ST",
  TEN: "Titans D/ST",
  WAS: "Commanders D/ST",
  WSH: "Commanders D/ST",
}

function parseArgs(argv: string[]): { seasons: number[] } {
  let only: number | null = null
  for (const a of argv) {
    if (a.startsWith("--season=")) only = Number(a.slice("--season=".length))
  }
  if (only != null) {
    if (!SEASONS.includes(only as (typeof SEASONS)[number])) {
      throw new Error(
        `Unknown season ${only}. Supported: ${SEASONS.join(", ")}`
      )
    }
    return { seasons: [only] }
  }
  return { seasons: [...SEASONS] }
}

function normalizeTeam(team: string): string {
  const t = team.trim().toUpperCase()
  return TEAM_ALIASES[t] ?? t
}

/** FFC display names that differ from ESPN fullName after normalization. */
const NAME_ALIASES: Record<string, string> = {
  "robbie chosen": "robby anderson",
  "robbie anderson": "robby anderson",
  "hollywood brown": "marquise brown",
  "kenny gainwell": "kenneth gainwell",
  "chig okonkwo": "chigoziem okonkwo",
  "gabe davis": "gabriel davis",
}

function normalizeName(name: string): string {
  const basic = name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // Piñeiro → Pineiro
    .replace(/\./g, "")
    .replace(/['’]/g, "")
    .replace(/\b(jr|sr|ii|iii|iv|v)\b/g, "")
    .replace(/\bdefense\b/g, "dst")
    .replace(/d\/st/g, "dst")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
  return NAME_ALIASES[basic] ?? basic
}

function joinKey(name: string, team: string, position: string): string {
  return `${normalizeName(name)}|${normalizeTeam(team)}|${position.toUpperCase()}`
}

async function ensureDirs(): Promise<void> {
  await fs.mkdir(OUT_DIR, { recursive: true })
}

async function loadOverrides(): Promise<OverridesFile> {
  try {
    const raw = await fs.readFile(OVERRIDES_PATH, "utf-8")
    return JSON.parse(raw) as OverridesFile
  } catch {
    return { bySeasonRank: {} }
  }
}

async function fetchFfcSeason(seasonId: number): Promise<FfcResponse> {
  const url = FFC_ADP_URL.replace("{year}", String(seasonId))
  console.log(`  fetching FFC ADP ${seasonId}…`)
  const res = await axios.get<FfcResponse>(url, {
    headers: { "User-Agent": CHROME_UA, Accept: "application/json" },
    timeout: 60_000,
    validateStatus: (s) => s < 500,
  })
  if (res.status >= 400) {
    throw new Error(`FFC ADP ${seasonId} HTTP ${res.status}`)
  }
  if (res.data?.status && res.data.status !== "Success") {
    throw new Error(`FFC ADP ${seasonId} status=${res.data.status}`)
  }
  if (!Array.isArray(res.data?.players) || res.data.players.length === 0) {
    throw new Error(`FFC ADP ${seasonId} returned no players`)
  }
  return res.data
}

function ffcToRows(payload: FfcResponse): BoardRow[] {
  const rows: BoardRow[] = []
  const players = payload.players ?? []
  for (let i = 0; i < players.length; i++) {
    const p = players[i]
    const name = (p.name ?? "").trim()
    const team = (p.team ?? "").trim()
    const pos = FFC_POS[(p.position ?? "").toUpperCase()]
    const adp = Number(p.adp)
    if (!name || !pos || !Number.isFinite(adp) || adp <= 0) continue
    // FFC: "Baltimore Defense"; ESPN: "Ravens D/ST".
    const joinName =
      pos === "DST" ? (DST_NAME_BY_TEAM[team.toUpperCase()] ?? name) : name
    rows.push({
      listRank: i + 1,
      ffcPlayerId: p.player_id,
      name: joinName,
      // FFC uses FA; keep as-is for strict join then loose name+pos fallback.
      team: team || "FA",
      position: pos,
      boardAdp: adp,
    })
  }
  return rows
}

async function fetchSeasonDirectory(
  seasonId: number,
  cookieHeader: string
): Promise<DirPlayer[]> {
  const url = `${LM_API}/seasons/${seasonId}/players?scoringPeriodId=0&view=kona_player_info`
  const res = await axios.get(url, {
    headers: {
      Cookie: cookieHeader,
      "User-Agent": CHROME_UA,
      "X-Fantasy-Filter": JSON.stringify({
        players: {
          limit: 5000,
          sortPercOwned: { sortPriority: 1, sortAsc: false },
        },
      }),
    },
    timeout: 120_000,
    validateStatus: (s) => s < 500,
  })

  if (res.status === 401 || res.status === 403) {
    throw new Error(`ESPN auth failed for season ${seasonId} (${res.status})`)
  }
  if (res.status >= 400) {
    throw new Error(`ESPN players ${seasonId} HTTP ${res.status}`)
  }

  const data = res.data
  const rawEntries: EspnRawPlayerEntry[] = Array.isArray(data)
    ? data
    : ((data as { players?: EspnRawPlayerEntry[] })?.players ?? [])

  const out: DirPlayer[] = []
  for (const entry of rawEntries) {
    const raw = entry.player ?? entry
    const id = raw.id ?? entry.id
    if (id == null || !raw.fullName) continue
    const position = ESPN_POSITION_BY_ID[raw.defaultPositionId ?? -1]
    if (!position) continue
    const team = ESPN_TEAM_BY_ID[raw.proTeamId ?? 0] ?? "FA"
    out.push({
      id: Number(id),
      name: raw.fullName,
      position,
      team,
    })
  }
  return out
}

interface JoinIndexes {
  strict: Map<string, number[]>
  byNamePos: Map<string, number[]>
}

function pushId(map: Map<string, number[]>, key: string, id: number): void {
  const list = map.get(key) ?? []
  if (!list.includes(id)) list.push(id)
  map.set(key, list)
}

function buildJoinIndexes(directory: DirPlayer[]): JoinIndexes {
  const strict = new Map<string, number[]>()
  const byNamePos = new Map<string, number[]>()
  for (const p of directory) {
    pushId(strict, joinKey(p.name, p.team, p.position), p.id)
    // Also index FA under empty-ish so sheet FA can strict-match if ESPN is FA.
    pushId(
      byNamePos,
      `${normalizeName(p.name)}|${p.position.toUpperCase()}`,
      p.id
    )
  }
  return { strict, byNamePos }
}

function resolveRow(
  row: BoardRow,
  indexes: JoinIndexes,
  overrideId: number | undefined
):
  | { ok: true; playerId: number }
  | { ok: false; reason: "unmatched" | "ambiguous" } {
  if (overrideId != null) {
    return { ok: true, playerId: overrideId }
  }

  const strictIds =
    indexes.strict.get(joinKey(row.name, row.team, row.position)) ?? []
  if (strictIds.length === 1) return { ok: true, playerId: strictIds[0] }
  if (strictIds.length > 1) return { ok: false, reason: "ambiguous" }

  // Team drift / FA: unique name+pos only.
  const looseKey = `${normalizeName(row.name)}|${row.position.toUpperCase()}`
  const looseIds = indexes.byNamePos.get(looseKey) ?? []
  if (looseIds.length === 1) return { ok: true, playerId: looseIds[0] }
  if (looseIds.length > 1) return { ok: false, reason: "ambiguous" }
  return { ok: false, reason: "unmatched" }
}

async function extractSeason(
  seasonId: number,
  cookieHeader: string,
  overrides: OverridesFile
): Promise<SeasonBoardAdp> {
  console.log(`\n=== season ${seasonId} ===`)
  const ffc = await fetchFfcSeason(seasonId)
  const rows = ffcToRows(ffc)
  console.log(
    `  FFC players: ${rows.length}` +
      (ffc.meta?.total_drafts != null
        ? ` (${ffc.meta.total_drafts} drafts)`
        : "")
  )

  const directory = await fetchSeasonDirectory(seasonId, cookieHeader)
  console.log(`  ESPN directory: ${directory.length}`)
  const indexes = buildJoinIndexes(directory)

  const seasonOverrides = overrides.bySeasonRank?.[String(seasonId)] ?? {}
  const boardAdpByPlayerId: Record<string, number> = {}
  const skipped: NonNullable<SeasonBoardAdp["skipped"]> = []

  for (const row of rows) {
    const overrideRaw = seasonOverrides[String(row.listRank)]
    const overrideId =
      overrideRaw != null && Number.isFinite(Number(overrideRaw))
        ? Number(overrideRaw)
        : undefined
    const resolved = resolveRow(row, indexes, overrideId)
    if (!resolved.ok) {
      skipped.push({
        listRank: row.listRank,
        name: row.name,
        team: row.team,
        position: row.position,
        boardAdp: row.boardAdp,
        reason: resolved.reason,
      })
      continue
    }
    const key = String(resolved.playerId)
    // Prefer earlier (better) ADP if the same ESPN id appears twice.
    if (
      boardAdpByPlayerId[key] == null ||
      row.boardAdp < boardAdpByPlayerId[key]
    ) {
      boardAdpByPlayerId[key] = row.boardAdp
    }
  }

  const matched = Object.keys(boardAdpByPlayerId).length
  console.log(`  matched: ${matched}  skipped: ${skipped.length}`)
  if (skipped.length) {
    const byReason = skipped.reduce(
      (acc, s) => {
        acc[s.reason] = (acc[s.reason] ?? 0) + 1
        return acc
      },
      {} as Record<string, number>
    )
    console.log(`  skip reasons:`, byReason)
    console.log(
      `  first skips:`,
      skipped.slice(0, 8).map((s) => `${s.listRank} ${s.name} (${s.reason})`)
    )
  }

  return {
    seasonId,
    source: "ffc-ppr-12team",
    extractedAt: new Date().toISOString(),
    meta: ffc.meta,
    boardAdpByPlayerId,
    ...(skipped.length ? { skipped } : {}),
  }
}

async function main() {
  const { seasons } = parseArgs(process.argv.slice(2))
  await ensureDirs()
  const overrides = await loadOverrides()

  const creds = await getValidCookies(false)
  const cookieHeader = `espn_s2=${creds.espn_s2}; SWID=${creds.swid};`

  for (const seasonId of seasons) {
    const table = await extractSeason(seasonId, cookieHeader, overrides)
    const outPath = path.join(OUT_DIR, `${seasonId}.json`)
    await fs.writeFile(outPath, JSON.stringify(table, null, 2), "utf-8")
    console.log(`  wrote ${outPath}`)
  }

  console.log("\nDone. Derived JSON is gitignored; commit overrides only.")
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
