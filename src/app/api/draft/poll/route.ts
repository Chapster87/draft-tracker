import { NextResponse } from "next/server"
import axios from "axios"
import { getValidCookies } from "../../../../helpers/auth-helper"
import { DraftState } from "../../../../data/draft-state"

export async function GET() {
  const LEAGUE_ID = process.env.LEAGUE_ID

  if (!LEAGUE_ID) {
    return NextResponse.json(
      { error: "Missing LEAGUE_ID environment variable" },
      { status: 500 }
    )
  }

  const fetchDirectDraftState = async (
    forceRefresh = false
  ): Promise<DraftState> => {
    const credentials = await getValidCookies(forceRefresh)
    const cookieHeader = `espn_s2=${credentials.espn_s2}; SWID=${credentials.swid};`
    const headers = {
      Cookie: cookieHeader,
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    }

    // Fetch both draft details, team names, AND scoring rules!
    const draftUrl = `https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/2026/segments/0/leagues/${LEAGUE_ID}?view=mDraftDetail`
    const teamsUrl = `https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/2026/segments/0/leagues/${LEAGUE_ID}?view=mTeam`
    const scoringUrl = `https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/2026/segments/0/leagues/${LEAGUE_ID}?view=mSettings`

    const [draftRes, teamsRes, scoringRes] = await Promise.all([
      axios.get(draftUrl, { headers }),
      axios.get(teamsUrl, { headers }),
      axios.get(scoringUrl, { headers }),
    ])

    // 1. Map team names
    const teamsMap: Record<number, string> = {}
    const rawTeams = teamsRes.data.teams || []
    rawTeams.forEach((t: any) => {
      teamsMap[t.id] = t.name || `Team ${t.id}`
    })

    // 2. Parse scoring rules
    const scoringRules: Record<string, number> = {}
    const rawScoring =
      scoringRes.data.settings?.scoringSettings?.scoringItems || []
    rawScoring.forEach((item: any) => {
      scoringRules[item.statId] = item.points
    })

    // 2. Map picks and find current vs. recent
    const rawPicks = draftRes.data.draftDetail?.picks || []

    // In ESPN API, playerId of -1 indicates the pick has not been made yet
    const draftedPicks = rawPicks.filter((p: any) => p.playerId !== -1)
    const undraftedPicks = rawPicks.filter((p: any) => p.playerId === -1)

    // Current pick is the first undrafted pick (or the last drafted pick if draft is complete)
    const activePick = undraftedPicks[0] ||
      draftedPicks[draftedPicks.length - 1] || {
        overallPickNumber: 1,
        teamId: 1,
        playerId: -1,
      }

    const currentPick = {
      overallPick: activePick.overallPickNumber,
      teamId: activePick.teamId,
      playerId: activePick.playerId,
    }

    // Recent picks (newest first)
    const recentPicks = [...draftedPicks].reverse().map((p: any) => ({
      overallPick: p.overallPickNumber,
      playerId: p.playerId,
      teamId: p.teamId,
    }))

    return {
      currentPick,
      recentPicks,
      teams: teamsMap,
      scoringRules,
      status: "success",
    }
  }

  try {
    let draftState: DraftState
    try {
      draftState = await fetchDirectDraftState(false)
    } catch (err: any) {
      // If unauthorized (401) or redirected to HTML, force refresh the session cookies
      const statusCode = err.response?.status
      const isHtmlResponse =
        err.response?.data &&
        typeof err.response.data === "string" &&
        err.response.data.includes("<!DOCTYPE")

      if (statusCode === 401 || isHtmlResponse) {
        console.log(
          "ESPN Auth Session Expired. Retrying with forced headless session refresh..."
        )
        draftState = await fetchDirectDraftState(true)
      } else {
        throw err
      }
    }

    return NextResponse.json(draftState)
  } catch (error: any) {
    console.error("API Direct Error:", error)
    return NextResponse.json(
      {
        error: "Failed to fetch draft data directly from ESPN API",
        details: error.message,
      },
      { status: 502 }
    )
  }
}
