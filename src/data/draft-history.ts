import axios from "axios"
import fs from "fs/promises"
import path from "path"
import {
  ESPN_POSITION_BY_ID,
  ESPN_TEAM_BY_ID,
  type EspnRawPlayerEntry,
} from "./espn-player-map"
import { getValidCookies } from "../helpers/auth-helper"

/** Default corpus: last N completed seasons (ticket + research). */
export const DEFAULT_HISTORY_WINDOW = 5

export type DraftHistorySource = "season-scoped" | "leagueHistory"

export type FantasyPosition = "QB" | "RB" | "WR" | "TE" | "DST" | "K"

export interface SeasonDraftMember {
  id: string
  displayName?: string
  firstName?: string
}

export interface SeasonDraftTeam {
  teamId: number
  abbrev?: string
  name?: string
  primaryOwner: string
  owners: string[]
}

export interface SeasonDraftPick {
  overallPickNumber: number
  roundId: number
  roundPickNumber: number
  teamId: number
  playerId: number
  lineupSlotId?: number
  keeper?: boolean
  autoDraftTypeId?: number
  /** Clicker SWID when present — not the default manager key. */
  memberId?: string
  /** Manager of record for teamId that season (denormalized). */
  primaryOwner?: string
  position?: FantasyPosition
  /** NFL club abbrev (e.g. KC); set by position enrich pass. */
  nflTeam?: string
}

export type PlayerMeta = {
  position: FantasyPosition
  nflTeam?: string
}

/** Pure: copy picks with position/nflTeam filled from meta map (existing values win). */
export function applyPlayerMetaToPicks(
  picks: SeasonDraftPick[],
  metaByPlayerId: Record<number, PlayerMeta>
): SeasonDraftPick[] {
  return picks.map((pick) => {
    const meta = metaByPlayerId[pick.playerId]
    if (!meta) return pick
    return {
      ...pick,
      position: pick.position ?? meta.position,
      nflTeam: pick.nflTeam ?? meta.nflTeam,
    }
  })
}

/**
 * Apply meta to one cached season and rewrite the season file.
 * Returns null if the season file is missing.
 */
export async function enrichSeasonDraftPositions(
  leagueId: string,
  seasonId: number,
  metaByPlayerId: Record<number, PlayerMeta>
): Promise<SeasonDraftCache | null> {
  const season = await readSeasonDraft(leagueId, seasonId)
  if (!season) return null
  const next: SeasonDraftCache = {
    ...season,
    picks: applyPlayerMetaToPicks(season.picks, metaByPlayerId),
  }
  await writeSeasonDraft(next)
  return next
}

export interface SeasonDraftCache {
  leagueId: string
  seasonId: number
  fetchedAt: string
  source: DraftHistorySource
  draft: {
    drafted: boolean
    completeDate?: number
    type?: string
    pickOrder: number[]
  }
  members: SeasonDraftMember[]
  teams: SeasonDraftTeam[]
  picks: SeasonDraftPick[]
}

export interface DraftHistoryIndex {
  leagueId: string
  seasons: Array<{
    seasonId: number
    fetchedAt: string
    source: DraftHistorySource
    drafted: boolean
  }>
}

function historyRoot(leagueId: string): string {
  return path.join(process.cwd(), "data", "draft-history", leagueId)
}

function seasonPath(leagueId: string, seasonId: number): string {
  return path.join(historyRoot(leagueId), `${seasonId}.json`)
}

function indexPath(leagueId: string): string {
  return path.join(historyRoot(leagueId), "index.json")
}

export async function readSeasonDraft(
  leagueId: string,
  seasonId: number
): Promise<SeasonDraftCache | null> {
  try {
    const raw = await fs.readFile(seasonPath(leagueId, seasonId), "utf-8")
    return JSON.parse(raw) as SeasonDraftCache
  } catch {
    return null
  }
}

export async function writeSeasonDraft(cache: SeasonDraftCache): Promise<void> {
  const dir = historyRoot(cache.leagueId)
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(
    seasonPath(cache.leagueId, cache.seasonId),
    JSON.stringify(cache, null, 2),
    "utf-8"
  )
  await upsertIndexEntry(cache)
}

export async function listCachedSeasonIds(leagueId: string): Promise<number[]> {
  const index = await readDraftHistoryIndex(leagueId)
  if (index) {
    return index.seasons.map((s) => s.seasonId).sort((a, b) => a - b)
  }

  try {
    const names = await fs.readdir(historyRoot(leagueId))
    return names
      .filter((n) => /^\d+\.json$/.test(n))
      .map((n) => Number(n.replace(/\.json$/, "")))
      .filter((n) => Number.isFinite(n))
      .sort((a, b) => a - b)
  } catch {
    return []
  }
}

export async function readDraftHistoryIndex(
  leagueId: string
): Promise<DraftHistoryIndex | null> {
  try {
    const raw = await fs.readFile(indexPath(leagueId), "utf-8")
    return JSON.parse(raw) as DraftHistoryIndex
  } catch {
    return null
  }
}

/** teamId → primaryOwner for a cached season (manager-of-record map). */
export async function readSeasonOwnerMap(
  leagueId: string,
  seasonId: number
): Promise<Record<number, string> | null> {
  const season = await readSeasonDraft(leagueId, seasonId)
  if (!season) return null
  const map: Record<number, string> = {}
  for (const team of season.teams) {
    map[team.teamId] = team.primaryOwner
  }
  return map
}

async function upsertIndexEntry(cache: SeasonDraftCache): Promise<void> {
  const current =
    (await readDraftHistoryIndex(cache.leagueId)) ??
    ({ leagueId: cache.leagueId, seasons: [] } satisfies DraftHistoryIndex)

  const nextEntry = {
    seasonId: cache.seasonId,
    fetchedAt: cache.fetchedAt,
    source: cache.source,
    drafted: cache.draft.drafted,
  }

  const without = current.seasons.filter((s) => s.seasonId !== cache.seasonId)
  const seasons = [...without, nextEntry].sort(
    (a, b) => a.seasonId - b.seasonId
  )

  const next: DraftHistoryIndex = { leagueId: cache.leagueId, seasons }
  await fs.writeFile(
    indexPath(cache.leagueId),
    JSON.stringify(next, null, 2),
    "utf-8"
  )
}

const LM_API = "https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl"
const CHROME_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"

export type HistoryWindow = "default" | "full"

export interface EnsureDraftHistoryOptions {
  window?: HistoryWindow
  /** Override default window size when window === "default". */
  defaultWindow?: number
  /** Force re-fetch even if a season file exists. */
  forceRefresh?: boolean
}

export interface EnsureDraftHistoryResult {
  leagueId: string
  targetSeasonIds: number[]
  cachedSeasonIds: number[]
  filledSeasonIds: number[]
  skippedSeasonIds: number[]
  seasons: SeasonDraftCache[]
}

type EspnHeaders = { Cookie: string; "User-Agent": string }

interface EspnRawPick {
  overallPickNumber?: number
  roundId?: number
  roundPickNumber?: number
  teamId?: number
  playerId?: number
  lineupSlotId?: number
  keeper?: boolean
  autoDraftTypeId?: number
  memberId?: string
}

interface EspnRawTeam {
  id?: number
  abbrev?: string
  name?: string
  primaryOwner?: string
  owners?: string[]
}

interface EspnRawMember {
  id?: string
  displayName?: string
  firstName?: string
}

interface EspnSeasonPayload {
  seasonId?: number
  draftDetail?: {
    drafted?: boolean
    completeDate?: number
    picks?: EspnRawPick[]
  }
  settings?: {
    draftSettings?: {
      type?: string
      pickOrder?: number[]
    }
  }
  status?: {
    previousSeasons?: number[]
  }
  teams?: EspnRawTeam[]
  members?: EspnRawMember[]
}

async function buildHeaders(forceRefresh = false): Promise<EspnHeaders> {
  const credentials = await getValidCookies(forceRefresh)
  return {
    Cookie: `espn_s2=${credentials.espn_s2}; SWID=${credentials.swid};`,
    "User-Agent": CHROME_UA,
  }
}

function isAuthFailure(err: unknown): boolean {
  if (!axios.isAxiosError(err)) return false
  const status = err.response?.status
  if (status === 401 || status === 403) return true
  const data = err.response?.data
  return typeof data === "string" && data.toLowerCase().includes("login")
}

async function espnGet<T>(
  url: string,
  headers: EspnHeaders
): Promise<{ data: T; headers: EspnHeaders }> {
  try {
    const res = await axios.get<T>(url, { headers })
    return { data: res.data, headers }
  } catch (err) {
    if (!isAuthFailure(err)) throw err
    const refreshed = await buildHeaders(true)
    const res = await axios.get<T>(url, { headers: refreshed })
    return { data: res.data, headers: refreshed }
  }
}

function seasonScopedUrl(leagueId: string, seasonId: number): string {
  return `${LM_API}/seasons/${seasonId}/segments/0/leagues/${leagueId}?view=mDraftDetail&view=mTeam`
}

function leagueHistoryUrl(leagueId: string, seasonId?: number): string {
  const base = `${LM_API}/leagueHistory/${leagueId}?view=mDraftDetail&view=mTeam`
  return seasonId != null ? `${base}&seasonId=${seasonId}` : base
}

function normalizeSwid(id: string | undefined): string {
  if (!id) return ""
  return id
}

function mapPayloadToCache(
  leagueId: string,
  payload: EspnSeasonPayload,
  source: DraftHistorySource,
  seasonIdFallback?: number
): SeasonDraftCache | null {
  const seasonId = payload.seasonId ?? seasonIdFallback
  if (seasonId == null) return null

  const draftDetail = payload.draftDetail ?? {}
  const drafted = draftDetail.drafted === true
  const draftSettings = payload.settings?.draftSettings ?? {}
  const pickOrder = Array.isArray(draftSettings.pickOrder)
    ? draftSettings.pickOrder.map((id) => Number(id))
    : []

  const teams: SeasonDraftTeam[] = (payload.teams ?? [])
    .filter((t) => t.id != null && t.primaryOwner)
    .map((t) => ({
      teamId: Number(t.id),
      abbrev: t.abbrev,
      name: t.name,
      primaryOwner: normalizeSwid(t.primaryOwner),
      owners: (t.owners ?? []).map((o) => normalizeSwid(o)).filter(Boolean),
    }))

  const ownerByTeamId: Record<number, string> = {}
  for (const t of teams) ownerByTeamId[t.teamId] = t.primaryOwner

  const members: SeasonDraftMember[] = (payload.members ?? [])
    .filter((m) => !!m.id)
    .map((m) => ({
      id: normalizeSwid(m.id),
      displayName: m.displayName,
      firstName: m.firstName,
    }))

  const picks: SeasonDraftPick[] = (draftDetail.picks ?? [])
    .filter(
      (p) =>
        p.playerId != null &&
        p.playerId !== -1 &&
        p.teamId != null &&
        p.overallPickNumber != null
    )
    .map((p) => {
      const teamId = Number(p.teamId)
      return {
        overallPickNumber: Number(p.overallPickNumber),
        roundId: Number(p.roundId ?? 0),
        roundPickNumber: Number(p.roundPickNumber ?? 0),
        teamId,
        playerId: Number(p.playerId),
        lineupSlotId:
          p.lineupSlotId != null ? Number(p.lineupSlotId) : undefined,
        keeper: p.keeper,
        autoDraftTypeId:
          p.autoDraftTypeId != null ? Number(p.autoDraftTypeId) : undefined,
        memberId: p.memberId ? normalizeSwid(p.memberId) : undefined,
        primaryOwner: ownerByTeamId[teamId],
      }
    })

  // Incomplete / empty boards are not useful for tendencies.
  if (!drafted || picks.length === 0) return null

  return {
    leagueId,
    seasonId,
    fetchedAt: new Date().toISOString(),
    source,
    draft: {
      drafted,
      completeDate: draftDetail.completeDate,
      type: draftSettings.type,
      pickOrder,
    },
    members,
    teams,
    picks,
  }
}

async function fetchSeasonScoped(
  leagueId: string,
  seasonId: number,
  headers: EspnHeaders
): Promise<{ cache: SeasonDraftCache | null; headers: EspnHeaders }> {
  try {
    const { data, headers: next } = await espnGet<EspnSeasonPayload>(
      seasonScopedUrl(leagueId, seasonId),
      headers
    )
    return {
      cache: mapPayloadToCache(leagueId, data, "season-scoped", seasonId),
      headers: next,
    }
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.status === 404) {
      return { cache: null, headers }
    }
    throw err
  }
}

async function fetchLeagueHistorySeason(
  leagueId: string,
  seasonId: number,
  headers: EspnHeaders
): Promise<{ cache: SeasonDraftCache | null; headers: EspnHeaders }> {
  const { data, headers: next } = await espnGet<EspnSeasonPayload[]>(
    leagueHistoryUrl(leagueId, seasonId),
    headers
  )
  const payload = Array.isArray(data) ? data[0] : null
  if (!payload) return { cache: null, headers: next }
  return {
    cache: mapPayloadToCache(leagueId, payload, "leagueHistory", seasonId),
    headers: next,
  }
}

/**
 * ESPN season player directory → playerId meta for pick enrichment.
 * Fail-soft: empty map on non-auth errors (draft cache still usable).
 */
async function fetchSeasonPlayerMeta(
  seasonId: number,
  headers: EspnHeaders
): Promise<{ meta: Record<number, PlayerMeta>; headers: EspnHeaders }> {
  const url = `${LM_API}/seasons/${seasonId}/players?scoringPeriodId=0&view=kona_player_info`
  const filter = JSON.stringify({
    players: {
      limit: 5000,
      sortPercOwned: { sortPriority: 1, sortAsc: false },
    },
  })

  try {
    let h = headers
    let res: { data: unknown }
    try {
      res = await axios.get(url, {
        headers: { ...h, "X-Fantasy-Filter": filter },
        timeout: 120_000,
      })
    } catch (err) {
      if (!isAuthFailure(err)) throw err
      h = await buildHeaders(true)
      res = await axios.get(url, {
        headers: { ...h, "X-Fantasy-Filter": filter },
        timeout: 120_000,
      })
    }

    const data = res.data
    const rawEntries: EspnRawPlayerEntry[] = Array.isArray(data)
      ? (data as EspnRawPlayerEntry[])
      : ((data as { players?: EspnRawPlayerEntry[] } | null)?.players ?? [])

    const meta: Record<number, PlayerMeta> = {}
    for (const entry of rawEntries) {
      const raw = entry.player ?? entry
      const id = raw.id ?? entry.id
      if (id == null) continue
      const position = ESPN_POSITION_BY_ID[raw.defaultPositionId ?? -1] as
        FantasyPosition | undefined
      if (!position) continue
      const team = ESPN_TEAM_BY_ID[raw.proTeamId ?? 0]
      meta[Number(id)] = {
        position,
        nflTeam: team && team !== "FA" ? team : undefined,
      }
    }
    return { meta, headers: h }
  } catch {
    return { meta: {}, headers }
  }
}

async function writeEnrichedSeasonDraft(
  cache: SeasonDraftCache,
  headers: EspnHeaders
): Promise<{ cache: SeasonDraftCache; headers: EspnHeaders }> {
  const { meta, headers: h } = await fetchSeasonPlayerMeta(
    cache.seasonId,
    headers
  )
  const next =
    Object.keys(meta).length > 0
      ? { ...cache, picks: applyPlayerMetaToPicks(cache.picks, meta) }
      : cache
  await writeSeasonDraft(next)
  return { cache: next, headers: h }
}

/** Fetch one completed season; season-scoped first, leagueHistory on 404/miss. */
export async function fetchAndCacheSeason(
  leagueId: string,
  seasonId: number,
  headers?: EspnHeaders
): Promise<{ cache: SeasonDraftCache | null; headers: EspnHeaders }> {
  let h = headers ?? (await buildHeaders(false))

  const scoped = await fetchSeasonScoped(leagueId, seasonId, h)
  h = scoped.headers
  if (scoped.cache) {
    return writeEnrichedSeasonDraft(scoped.cache, h)
  }

  const hist = await fetchLeagueHistorySeason(leagueId, seasonId, h)
  h = hist.headers
  if (hist.cache) {
    return writeEnrichedSeasonDraft(hist.cache, h)
  }

  return { cache: null, headers: h }
}

async function resolveTargetSeasonIds(
  leagueId: string,
  options: EnsureDraftHistoryOptions,
  headers: EspnHeaders
): Promise<{ seasonIds: number[]; headers: EspnHeaders }> {
  // Current season meta for previousSeasons (+ whether current is drafted).
  const currentYear = new Date().getFullYear()
  const metaUrl = `${LM_API}/seasons/${currentYear}/segments/0/leagues/${leagueId}?view=mSettings&view=mDraftDetail`
  const { data, headers: next } = await espnGet<EspnSeasonPayload>(
    metaUrl,
    headers
  )

  const previous = (data.status?.previousSeasons ?? [])
    .map(Number)
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b)

  const currentSeasonId = data.seasonId ?? currentYear
  const currentDrafted = data.draftDetail?.drafted === true
  const completed = currentDrafted
    ? [...previous, currentSeasonId]
    : [...previous]
  const unique = Array.from(new Set(completed)).sort((a, b) => a - b)

  const window = options.window ?? "default"
  if (window === "full") {
    return { seasonIds: unique, headers: next }
  }

  const n = options.defaultWindow ?? DEFAULT_HISTORY_WINDOW
  return { seasonIds: unique.slice(-n), headers: next }
}

/**
 * Lazy-fill local JSON for the requested corpus window.
 * Safe to call from Hub/tendencies paths — do not call from live draft poll.
 */
export async function ensureDraftHistory(
  leagueId: string,
  options: EnsureDraftHistoryOptions = {}
): Promise<EnsureDraftHistoryResult> {
  let headers = await buildHeaders(false)
  const targets = await resolveTargetSeasonIds(leagueId, options, headers)
  headers = targets.headers

  const filledSeasonIds: number[] = []
  const skippedSeasonIds: number[] = []
  const seasons: SeasonDraftCache[] = []

  for (const seasonId of targets.seasonIds) {
    if (!options.forceRefresh) {
      const existing = await readSeasonDraft(leagueId, seasonId)
      if (existing) {
        seasons.push(existing)
        continue
      }
    }

    const { cache, headers: next } = await fetchAndCacheSeason(
      leagueId,
      seasonId,
      headers
    )
    headers = next

    if (cache) {
      filledSeasonIds.push(seasonId)
      seasons.push(cache)
    } else {
      skippedSeasonIds.push(seasonId)
    }
  }

  seasons.sort((a, b) => a.seasonId - b.seasonId)

  return {
    leagueId,
    targetSeasonIds: targets.seasonIds,
    cachedSeasonIds: await listCachedSeasonIds(leagueId),
    filledSeasonIds,
    skippedSeasonIds,
    seasons,
  }
}

/** Read already-cached seasons (no network). */
export async function readCachedDraftHistory(
  leagueId: string,
  seasonIds?: number[]
): Promise<SeasonDraftCache[]> {
  const ids = seasonIds ?? (await listCachedSeasonIds(leagueId))
  const out: SeasonDraftCache[] = []
  for (const id of ids) {
    const season = await readSeasonDraft(leagueId, id)
    if (season) out.push(season)
  }
  return out
}
