import { NextResponse } from "next/server"
import axios from "axios"
import { getValidCookies } from "../../../../helpers/auth-helper"
import { DraftState } from "../../../../data/draft-state"
import {
  EnginePlayer,
  EspnRawPlayerEntry,
  ESPN_POSITION_BY_ID,
  mapEspnPlayerPool,
} from "../../../../data/espn-player-map"
import {
  isPlayerPoolFresh,
  readPlayerPoolStore,
  saveFetchedPlayerPool,
} from "../../../../data/player-store"
import { getSessionDraftState, isDraftSessionActive } from "@data/draft-session"

const PLAYER_POOL_BUFFER = 100
const DEFAULT_ROSTER_SPOTS = 16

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

    // Fetch draft details, team names, and scoring/roster settings
    const draftUrl = `https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/2026/segments/0/leagues/${LEAGUE_ID}?view=mDraftDetail`
    const teamsUrl = `https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/2026/segments/0/leagues/${LEAGUE_ID}?view=mTeam`
    const scoringUrl = `https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/2026/segments/0/leagues/${LEAGUE_ID}?view=mSettings`
    const playersUrl = `https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/2026/players?scoringPeriodId=0&view=kona_player_info`
    const proTeamsUrl = `https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/2026?view=proTeamSchedules_wl`

    // Disk-backed pool (espn-player-pool.json) — survives restarts
    const storedPool = await readPlayerPoolStore()
    const cacheFresh = isPlayerPoolFresh(storedPool)

    const [draftRes, teamsRes, scoringRes] = await Promise.all([
      axios.get(draftUrl, { headers }),
      axios.get(teamsUrl, { headers }),
      axios.get(scoringUrl, { headers }),
    ])

    // 0a. Size the player pool: fill every roster + buffer (not the whole universe)
    const rawTeams = teamsRes.data.teams || []
    const numTeams = rawTeams.length || 12
    const slotCounts =
      scoringRes.data.settings?.rosterSettings?.lineupSlotCounts || {}
    const rosterSpotsFromSettings = (
      Object.values(slotCounts) as number[]
    ).reduce((sum, n) => sum + (Number(n) || 0), 0)
    const rosterSpots =
      rosterSpotsFromSettings > 0
        ? rosterSpotsFromSettings
        : DEFAULT_ROSTER_SPOTS
    const playerLimit = numTeams * rosterSpots + PLAYER_POOL_BUFFER

    // 0b. Player pool + bye weeks — refresh ESPN only when disk cache is stale
    let playersRes: { data: unknown } | null = null
    let proTeamsRes: { data: unknown } | null = null
    if (!cacheFresh) {
      ;[playersRes, proTeamsRes] = await Promise.all([
        axios.get(playersUrl, {
          headers: {
            ...headers,
            // Filter limit is unreliable on this endpoint; we slice client-side.
            "X-Fantasy-Filter": JSON.stringify({
              players: {
                filterStatsForTopScoringPeriodIds: {
                  value: 5,
                  additionalValue: ["002026", "102026", "002025", "022026"],
                },
              },
            }),
          },
        }),
        axios.get(proTeamsUrl, { headers }),
      ])
    }

    // 0c. Rank by ADP, keep draft-sized slice, map → engine shape (with byes)
    let players: Record<number, EnginePlayer> = storedPool.players
    if (playersRes) {
      const data = playersRes.data
      const rawEntries: EspnRawPlayerEntry[] = Array.isArray(data)
        ? (data as EspnRawPlayerEntry[])
        : ((data as { players?: EspnRawPlayerEntry[] } | null)?.players ?? [])

      const byeByProTeamId: Record<number, number> = {}
      const proTeams =
        (
          proTeamsRes?.data as {
            settings?: { proTeams?: { id?: number; byeWeek?: number }[] }
          }
        )?.settings?.proTeams ?? []
      for (const team of proTeams) {
        if (team.id != null && team.byeWeek != null) {
          byeByProTeamId[team.id] = team.byeWeek
        }
      }

      // Keep only engine positions first so IDP/etc. don't eat the limit
      const fantasyOnly = rawEntries.filter((entry) => {
        const raw = entry.player ?? entry
        return (
          !!raw.fullName &&
          raw.defaultPositionId != null &&
          ESPN_POSITION_BY_ID[raw.defaultPositionId] != null
        )
      })

      const ranked = [...fantasyOnly].sort((a, b) => {
        const pa = a.player ?? a
        const pb = b.player ?? b
        const adpA = pa.ownership?.averageDraftPosition
        const adpB = pb.ownership?.averageDraftPosition
        const hasA = adpA != null && adpA > 0
        const hasB = adpB != null && adpB > 0
        if (hasA && hasB) return (adpA as number) - (adpB as number)
        if (hasA) return -1
        if (hasB) return 1
        return (
          (pb.ownership?.percentOwned ?? 0) - (pa.ownership?.percentOwned ?? 0)
        )
      })
      const limited = ranked.slice(0, playerLimit)
      players = mapEspnPlayerPool(limited, byeByProTeamId)
      await saveFetchedPlayerPool(players)
    }

    // 1. Map team names + member display names
    const teamsMap: Record<number, string> = {}
    rawTeams.forEach((t: any) => {
      teamsMap[t.id] = t.name || `Team ${t.id}`
    })

    const members = teamsRes.data.members || []
    const memberNameById: Record<string, string> = {}
    for (const m of members) {
      if (!m?.id) continue
      const display =
        m.displayName ||
        [m.firstName, m.lastName].filter(Boolean).join(" ") ||
        ""
      if (display) memberNameById[m.id] = display
    }

    // 2. Parse scoring rules
    const scoringRules: Record<string, number> = {}
    const rawScoring =
      scoringRes.data.settings?.scoringSettings?.scoringItems || []
    rawScoring.forEach((item: any) => {
      scoringRules[item.statId] = item.points
    })

    // Draft order / settings (available on draft or settings payload)
    const draftSettings =
      draftRes.data.settings?.draftSettings ||
      scoringRes.data.settings?.draftSettings ||
      {}
    const pickOrder: number[] = Array.isArray(draftSettings.pickOrder)
      ? draftSettings.pickOrder.map((id: unknown) => Number(id))
      : rawTeams.map((t: any) => Number(t.id))
    const draftType = String(draftSettings.type || "SNAKE")

    const slotByTeamId: Record<number, number> = {}
    pickOrder.forEach((teamId, idx) => {
      slotByTeamId[teamId] = idx + 1
    })

    const leagueTeams = rawTeams.map((t: any) => {
      const id = Number(t.id)
      const name = t.name || `Team ${id}`
      const ownerRaw = t.primaryOwner
        ? (memberNameById[t.primaryOwner] ?? null)
        : null
      const ownerName =
        ownerRaw && ownerRaw.trim().toLowerCase() !== name.trim().toLowerCase()
          ? ownerRaw
          : null
      return {
        id,
        name,
        abbrev: t.abbrev,
        ownerName,
        primaryOwner: t.primaryOwner,
        draftSlot: slotByTeamId[id] ?? id,
      }
    })

    const receptionRaw = scoringRules["53"] ?? scoringRules[53 as any] ?? 0
    const receptionPoints =
      typeof receptionRaw === "number"
        ? receptionRaw
        : Number(receptionRaw) || 0
    const scoringLabel =
      receptionPoints >= 1
        ? "PPR"
        : receptionPoints > 0
          ? "Half-PPR"
          : "Standard"
    const playoffTeams =
      scoringRes.data.settings?.scheduleSettings?.playoffTeamCount ?? null
    const leagueName =
      scoringRes.data.settings?.name ||
      draftRes.data.settings?.name ||
      teamsRes.data.settings?.name ||
      undefined

    const envTeamRaw = process.env.TEAM_ID
    const envTeam = envTeamRaw ? Number(envTeamRaw) : NaN
    const defaultTeamId =
      !Number.isNaN(envTeam) &&
      leagueTeams.some((t: { id: number }) => t.id === envTeam)
        ? envTeam
        : (pickOrder[0] ?? leagueTeams[0]?.id ?? 1)

    const settingsSnapshot = {
      teamCount: numTeams,
      scoringLabel,
      receptionPoints,
      rosterSize: rosterSpots,
      playoffTeams: typeof playoffTeams === "number" ? playoffTeams : null,
      draftType,
      pickOrder,
      // Slot ids: 0=QB, 2=RB, 4=WR, 6=TE, 16=DST, 17=K, 23=Flex, 20=Bench
      rosterSlots: {
        QB: Number(slotCounts["0"]) || 0,
        RB: Number(slotCounts["2"]) || 0,
        WR: Number(slotCounts["4"]) || 0,
        TE: Number(slotCounts["6"]) || 0,
        DST: Number(slotCounts["16"]) || 0,
        K: Number(slotCounts["17"]) || 0,
        FLEX: Number(slotCounts["23"]) || 0,
        BENCH: Number(slotCounts["20"]) || 0,
      },
    }

    // 3. Map picks and find current vs. recent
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
      players,
      leagueTeams,
      settingsSnapshot,
      leagueName,
      defaultTeamId,
      status: "success",
    }
  }

  if (await isDraftSessionActive()) {
    const draftState = await getSessionDraftState()
    if (draftState) {
      return NextResponse.json(draftState)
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

    // Mock draft rooms are ephemeral: a closed room returns LEAGUE_NOT_FOUND_DELETED.
    // Surface that as an actionable error instead of the generic 502 below.
    const respData = error.response?.data
    const leagueGone =
      JSON.stringify(respData ?? "").includes("LEAGUE_NOT_FOUND_DELETED") ||
      String(respData?.messages?.[0] ?? "")
        .toLowerCase()
        .includes("deleted")

    if (leagueGone) {
      return NextResponse.json(
        {
          error:
            "League not found or no longer available (e.g., mock draft room closed)",
          details:
            "LEAGUE_NOT_FOUND_DELETED — this league ID is likely a mock draft room that has closed. Re-join a mock room and update LEAGUE_ID, or check the value in .env.",
        },
        { status: 404 }
      )
    }

    return NextResponse.json(
      {
        error: "Failed to fetch draft data directly from ESPN API",
        details: error.message,
      },
      { status: 502 }
    )
  }
}
