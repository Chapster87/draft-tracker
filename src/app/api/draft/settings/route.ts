import { NextResponse } from "next/server"
import axios from "axios"
import { getValidCookies } from "../../../../helpers/auth-helper"

export async function GET() {
  const LEAGUE_ID = process.env.LEAGUE_ID

  if (!LEAGUE_ID) {
    return NextResponse.json(
      { error: "Missing LEAGUE_ID environment variable" },
      { status: 500 }
    )
  }

  try {
    const credentials = await getValidCookies(false)
    const cookieHeader = `espn_s2=${credentials.espn_s2}; SWID=${credentials.swid};`
    const headers = {
      Cookie: cookieHeader,
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    }

    // ESPN view=mSettings fetches full settings (scoring, draft configuration, roster lineup counts)
    const settingsUrl = `https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/2026/segments/0/leagues/${LEAGUE_ID}?view=mSettings`

    // Fetch settings directly
    const res = await axios.get(settingsUrl, { headers })
    const data = res.data

    const leagueName = data.settings?.name || "ESPN Fantasy League"
    const scoringItems = data.settings?.scoringSettings?.scoringItems || []

    // Parse points per reception (statId 53 in ESPN API represents Receptions)
    const receptionPointsItem = scoringItems.find(
      (item: any) => item.statId === 53
    )
    const pprValue = receptionPointsItem
      ? parseFloat(receptionPointsItem.points)
      : 0.0

    // Parse lineup/roster slot constraints (lineupSlotCounts)
    // Slot mappings: 0=QB, 2=RB, 4=WR, 6=TE, 16=DST, 17=K, 23=Flex, 20=Bench
    const lineupSlotCounts =
      data.settings?.rosterSettings?.lineupSlotCounts || {}
    const rosterSettings = {
      QB: lineupSlotCounts["0"] || 0,
      RB: lineupSlotCounts["2"] || 0,
      WR: lineupSlotCounts["4"] || 0,
      TE: lineupSlotCounts["6"] || 0,
      DST: lineupSlotCounts["16"] || 0,
      K: lineupSlotCounts["17"] || 0,
      FLEX: lineupSlotCounts["23"] || 0,
      BENCH: lineupSlotCounts["20"] || 0,
    }

    // Parse other key scoring items
    const passingTdItem = scoringItems.find((item: any) => item.statId === 3)
    const rushingTdItem = scoringItems.find((item: any) => item.statId === 25)
    const receivingTdItem = scoringItems.find((item: any) => item.statId === 43)
    const interceptItem = scoringItems.find((item: any) => item.statId === 19)

    const scoringRules = {
      receptionPoints: pprValue,
      isPpr: pprValue > 0,
      passingTdPoints: passingTdItem ? parseFloat(passingTdItem.points) : 4.0,
      rushingTdPoints: rushingTdItem ? parseFloat(rushingTdItem.points) : 6.0,
      receivingTdPoints: receivingTdItem
        ? parseFloat(receivingTdItem.points)
        : 6.0,
      interceptionPoints: interceptItem
        ? parseFloat(interceptItem.points)
        : -2.0,
    }

    // Parse draft settings
    const draftSettings = {
      draftType: data.settings?.draftSettings?.type || "SNAKE",
      pickOrder: data.settings?.draftSettings?.pickOrder || [],
      timePerSelection: data.settings?.draftSettings?.timePerSelection || 120, // seconds
    }

    return NextResponse.json({
      leagueId: LEAGUE_ID,
      leagueName,
      scoringRules,
      rosterSettings,
      draftSettings,
    })
  } catch (error: any) {
    console.error("Failed to fetch ESPN league settings:", error.message)
    return NextResponse.json(
      {
        error: "Failed to fetch league settings from ESPN",
        details: error.message,
      },
      { status: 502 }
    )
  }
}
