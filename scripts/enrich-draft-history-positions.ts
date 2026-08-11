/**
 * Offline: enrich cached draft-history picks with position + nflTeam
 * from the ESPN season player directory (kona_player_info).
 *
 * Requires: valid espn-cookies.json (npm run login).
 * Usage:
 *   npx ts-node --compiler-options "{\"module\":\"CommonJS\",\"moduleResolution\":\"node\"}" scripts/enrich-draft-history-positions.ts [--league=ID] [--season=2024]
 */

import axios from "axios"
import * as dotenv from "dotenv"
import {
  enrichSeasonDraftPositions,
  listCachedSeasonIds,
  readSeasonDraft,
  type FantasyPosition,
  type PlayerMeta,
} from "../src/data/draft-history"
import {
  ESPN_POSITION_BY_ID,
  ESPN_TEAM_BY_ID,
  type EspnRawPlayerEntry,
} from "../src/data/espn-player-map"
import { getValidCookies } from "../src/helpers/auth-helper"

dotenv.config()

const LM_API = "https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl"
const CHROME_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"

function parseArgs(argv: string[]): { leagueId: string; seasons?: number[] } {
  let leagueId = process.env.LEAGUE_ID || ""
  const seasons: number[] = []
  for (const arg of argv) {
    if (arg.startsWith("--league=")) {
      leagueId = arg.slice("--league=".length).trim()
    } else if (arg.startsWith("--season=")) {
      const n = Number(arg.slice("--season=".length))
      if (Number.isFinite(n)) seasons.push(n)
    }
  }
  if (!leagueId) {
    throw new Error(
      "leagueId required via --league= or LEAGUE_ID in environment"
    )
  }
  return { leagueId, seasons: seasons.length > 0 ? seasons : undefined }
}

async function fetchSeasonMetaMap(
  seasonId: number,
  cookieHeader: string
): Promise<Record<number, PlayerMeta>> {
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

  const out: Record<number, PlayerMeta> = {}
  for (const entry of rawEntries) {
    const raw = entry.player ?? entry
    const id = raw.id ?? entry.id
    if (id == null) continue
    const position = ESPN_POSITION_BY_ID[raw.defaultPositionId ?? -1] as
      | FantasyPosition
      | undefined
    if (!position) continue
    const team = ESPN_TEAM_BY_ID[raw.proTeamId ?? 0]
    out[Number(id)] = {
      position,
      nflTeam: team && team !== "FA" ? team : undefined,
    }
  }
  return out
}

function coverage(picks: { playerId: number; position?: string; nflTeam?: string }[]) {
  const unique = new Set(picks.map((p) => p.playerId))
  let withPos = 0
  let withTeam = 0
  for (const p of picks) {
    if (p.position) withPos++
    if (p.nflTeam) withTeam++
  }
  return {
    picks: picks.length,
    uniquePlayers: unique.size,
    withPos,
    withTeam,
  }
}

async function main() {
  const { leagueId, seasons: onlySeasons } = parseArgs(process.argv.slice(2))
  const cached = await listCachedSeasonIds(leagueId)
  const seasonIds =
    onlySeasons?.filter((s) => cached.includes(s)) ?? cached

  if (seasonIds.length === 0) {
    console.log(`No cached seasons for league ${leagueId}`)
    return
  }

  console.log(
    `Enriching league ${leagueId} seasons: ${seasonIds.join(", ")}`
  )

  const creds = await getValidCookies(false)
  let cookieHeader = `espn_s2=${creds.espn_s2}; SWID=${creds.swid};`

  for (const seasonId of seasonIds) {
    const before = await readSeasonDraft(leagueId, seasonId)
    if (!before) {
      console.log(`  ${seasonId}: missing cache, skip`)
      continue
    }

    let meta: Record<number, PlayerMeta>
    try {
      meta = await fetchSeasonMetaMap(seasonId, cookieHeader)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      if (msg.includes("auth failed")) {
        const refreshed = await getValidCookies(true)
        cookieHeader = `espn_s2=${refreshed.espn_s2}; SWID=${refreshed.swid};`
        meta = await fetchSeasonMetaMap(seasonId, cookieHeader)
      } else {
        throw err
      }
    }

    const next = await enrichSeasonDraftPositions(leagueId, seasonId, meta)
    if (!next) {
      console.log(`  ${seasonId}: enrich returned null`)
      continue
    }

    const b = coverage(before.picks)
    const a = coverage(next.picks)
    const metaSize = Object.keys(meta).length
    console.log(
      `  ${seasonId}: directory=${metaSize} picks ${a.withPos}/${a.picks} pos (was ${b.withPos}), team ${a.withTeam}/${a.picks} (was ${b.withTeam})`
    )
  }

  console.log("Done.")
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
