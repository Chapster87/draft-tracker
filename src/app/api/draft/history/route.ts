import { NextRequest, NextResponse } from "next/server"
import {
  ensureDraftHistory,
  readCachedDraftHistory,
  readSeasonOwnerMap,
  type HistoryWindow,
} from "../../../../data/draft-history"

/**
 * Lazy-fill + read multi-season draft history for tendencies.
 * Do not call this from the live draft poll path.
 *
 * GET /api/draft/history
 *   ?window=default|full   (default: default)
 *   ?refresh=1             force re-fetch cached seasons
 *   ?readOnly=1            disk only, no ESPN calls
 */
export async function GET(request: NextRequest) {
  const leagueId = process.env.LEAGUE_ID
  if (!leagueId) {
    return NextResponse.json(
      { error: "Missing LEAGUE_ID environment variable" },
      { status: 500 }
    )
  }

  const params = request.nextUrl.searchParams
  const readOnly = params.get("readOnly") === "1"
  const forceRefresh = params.get("refresh") === "1"
  const windowParam = params.get("window")
  const window: HistoryWindow = windowParam === "full" ? "full" : "default"

  try {
    if (readOnly) {
      const seasons = await readCachedDraftHistory(leagueId)
      const ownerMaps: Record<number, Record<number, string>> = {}
      for (const season of seasons) {
        const map = await readSeasonOwnerMap(leagueId, season.seasonId)
        if (map) ownerMaps[season.seasonId] = map
      }
      return NextResponse.json({
        leagueId,
        window: "cached",
        targetSeasonIds: seasons.map((s) => s.seasonId),
        filledSeasonIds: [],
        skippedSeasonIds: [],
        cachedSeasonIds: seasons.map((s) => s.seasonId),
        ownerMaps,
        seasons,
      })
    }

    const result = await ensureDraftHistory(leagueId, {
      window,
      forceRefresh,
    })

    const ownerMaps: Record<number, Record<number, string>> = {}
    for (const season of result.seasons) {
      const map: Record<number, string> = {}
      for (const team of season.teams) {
        map[team.teamId] = team.primaryOwner
      }
      ownerMaps[season.seasonId] = map
    }

    return NextResponse.json({
      leagueId: result.leagueId,
      window,
      targetSeasonIds: result.targetSeasonIds,
      filledSeasonIds: result.filledSeasonIds,
      skippedSeasonIds: result.skippedSeasonIds,
      cachedSeasonIds: result.cachedSeasonIds,
      ownerMaps,
      seasons: result.seasons,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error"
    console.error("[draft/history]", message)
    return NextResponse.json(
      { error: "Failed to load draft history", detail: message },
      { status: 502 }
    )
  }
}
