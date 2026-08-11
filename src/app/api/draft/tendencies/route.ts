import { NextRequest, NextResponse } from "next/server"
import {
  ensureDraftHistory,
  type HistoryWindow,
} from "../../../../data/draft-history"
import { computeManagerTendencies } from "../../../../data/tendencies"

/**
 * Lazy-fill draft history (if needed), then compute manager tendency profiles.
 * Board ADP + compute are local/disk only — do not call from the live draft poll.
 *
 * GET /api/draft/tendencies
 *   ?window=default|full   (default: default)
 *   ?refresh=1             force re-fetch cached history seasons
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
  const forceRefresh = params.get("refresh") === "1"
  const windowParam = params.get("window")
  const window: HistoryWindow = windowParam === "full" ? "full" : "default"

  try {
    const ensured = await ensureDraftHistory(leagueId, {
      window,
      forceRefresh,
    })

    const seasonIds = ensured.seasons.map((s) => s.seasonId)
    const result = await computeManagerTendencies(leagueId, { seasonIds })

    return NextResponse.json({
      ...result,
      history: {
        window,
        targetSeasonIds: ensured.targetSeasonIds,
        filledSeasonIds: ensured.filledSeasonIds,
        skippedSeasonIds: ensured.skippedSeasonIds,
      },
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error"
    console.error("[draft/tendencies]", message)
    return NextResponse.json(
      { error: "Failed to compute tendencies", detail: message },
      { status: 502 }
    )
  }
}
