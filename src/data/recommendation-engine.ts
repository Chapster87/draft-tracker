import type { YouCentricBiasResult } from "./recommendation-bias"

export interface Player {
  id: number
  name: string
  position: "QB" | "RB" | "WR" | "TE" | "DST" | "K"
  team: string
  adp: number // Average Draft Position (lower is better, e.g., 1.2 is pick 1 or 2)
  projectedPoints: number // Base standard projected points
  projectedReceptions: number // Estimated receptions for PPR calculations
  sosRating: number // Strength of Schedule rating (1 to 10, 10 being easiest schedule)
  tier: number // Tier 1 (elite) to Tier 5
  byeWeek?: number // NFL bye week (from ESPN pro team schedule)

  // New Situation, Injury, Suspension, and News tracking
  situationTag?:
    "new-situation" | "injury" | "suspension" | "news-event" | "none"
  situationNotes?: string
  isWatchlisted?: boolean
}

export interface LeagueSettings {
  isPpr: boolean
  receptionPoints: number // e.g. 1.0 for Full PPR, 0.5 for Half, 0.0 for Standard
  numTeams: number // default 12
  /** Starter + flex + bench slot counts (ESPN lineupSlotCounts). */
  rosterSlots?: RosterSlotCounts
}

/** ESPN-style roster construction counts used by gaps + need scoring. */
export interface RosterSlotCounts {
  QB: number
  RB: number
  WR: number
  TE: number
  DST: number
  K: number
  FLEX: number
  BENCH: number
}

/** Classic 1QB / 2RB / 2WR / 1TE / 1FLEX / 1DST / 1K / 6 BENCH. */
export const DEFAULT_ROSTER_SLOTS: RosterSlotCounts = {
  QB: 1,
  RB: 2,
  WR: 2,
  TE: 1,
  DST: 1,
  K: 1,
  FLEX: 1,
  BENCH: 6,
}

/** Use live counts when ESPN provided any slots; otherwise classic defaults. */
export function resolveRosterSlots(
  slots?: RosterSlotCounts | null
): RosterSlotCounts {
  if (!slots) return DEFAULT_ROSTER_SLOTS
  const total =
    slots.QB +
    slots.RB +
    slots.WR +
    slots.TE +
    slots.DST +
    slots.K +
    slots.FLEX +
    slots.BENCH
  return total > 0 ? slots : DEFAULT_ROSTER_SLOTS
}

// Top NFL Fantasy players representing key positions
export const MOCK_PLAYERS: Player[] = [
  // Tier 1
  {
    id: 101,
    name: "Christian McCaffrey",
    position: "RB",
    team: "SF",
    adp: 1.2,
    projectedPoints: 240,
    projectedReceptions: 80,
    sosRating: 8,
    tier: 1,
    situationTag: "injury",
    situationNotes:
      "Monitoring minor calf tightness from camp, expected fully fit for Week 1.",
  },
  {
    id: 102,
    name: "CeeDee Lamb",
    position: "WR",
    team: "DAL",
    adp: 2.5,
    projectedPoints: 200,
    projectedReceptions: 110,
    sosRating: 7,
    tier: 1,
  },
  {
    id: 103,
    name: "Tyreek Hill",
    position: "WR",
    team: "MIA",
    adp: 3.1,
    projectedPoints: 205,
    projectedReceptions: 100,
    sosRating: 9,
    tier: 1,
  },
  {
    id: 104,
    name: "Breece Hall",
    position: "RB",
    team: "NYJ",
    adp: 4.5,
    projectedPoints: 210,
    projectedReceptions: 70,
    sosRating: 5,
    tier: 1,
  },
  {
    id: 105,
    name: "Justin Jefferson",
    position: "WR",
    team: "MIN",
    adp: 5.2,
    projectedPoints: 195,
    projectedReceptions: 95,
    sosRating: 6,
    tier: 1,
  },
  {
    id: 106,
    name: "Amon-Ra St. Brown",
    position: "WR",
    team: "DET",
    adp: 6.8,
    projectedPoints: 185,
    projectedReceptions: 105,
    sosRating: 8,
    tier: 1,
  },
  {
    id: 107,
    name: "Bijan Robinson",
    position: "RB",
    team: "ATL",
    adp: 7.2,
    projectedPoints: 200,
    projectedReceptions: 60,
    sosRating: 9,
    tier: 1,
  },
  {
    id: 108,
    name: "Saquon Barkley",
    position: "RB",
    team: "PHI",
    adp: 8.5,
    projectedPoints: 215,
    projectedReceptions: 45,
    sosRating: 7,
    tier: 1,
    situationTag: "new-situation",
    situationNotes:
      "Moved from NYG to PHI in FA. High-powered offense should boost touchdown upside.",
  },
  {
    id: 109,
    name: "Patrick Mahomes",
    position: "QB",
    team: "KC",
    adp: 12.1,
    projectedPoints: 340,
    projectedReceptions: 0,
    sosRating: 8,
    tier: 1,
  },
  {
    id: 110,
    name: "Josh Allen",
    position: "QB",
    team: "BUF",
    adp: 15.3,
    projectedPoints: 355,
    projectedReceptions: 0,
    sosRating: 5,
    tier: 1,
  },
  {
    id: 111,
    name: "Travis Kelce",
    position: "TE",
    team: "KC",
    adp: 18.2,
    projectedPoints: 140,
    projectedReceptions: 85,
    sosRating: 7,
    tier: 1,
  },
  {
    id: 112,
    name: "Sam LaPorta",
    position: "TE",
    team: "DET",
    adp: 22.4,
    projectedPoints: 135,
    projectedReceptions: 80,
    sosRating: 8,
    tier: 1,
  },

  // Tier 2
  {
    id: 201,
    name: "Jonathan Taylor",
    position: "RB",
    team: "IND",
    adp: 10.5,
    projectedPoints: 190,
    projectedReceptions: 35,
    sosRating: 6,
    tier: 2,
  },
  {
    id: 202,
    name: "Jahmyr Gibbs",
    position: "RB",
    team: "DET",
    adp: 11.8,
    projectedPoints: 175,
    projectedReceptions: 65,
    sosRating: 8,
    tier: 2,
  },
  {
    id: 203,
    name: "A.J. Brown",
    position: "WR",
    team: "NE",
    adp: 13.0,
    projectedPoints: 170,
    projectedReceptions: 85,
    sosRating: 7,
    tier: 2,
    situationTag: "new-situation",
    situationNotes:
      "Traded to Patriots. Now the undisputed absolute #1 target in New England's passing offense.",
  },
  {
    id: 204,
    name: "Puka Nacua",
    position: "WR",
    team: "LAR",
    adp: 14.2,
    projectedPoints: 165,
    projectedReceptions: 90,
    sosRating: 6,
    tier: 2,
  },
  {
    id: 205,
    name: "Garrett Wilson",
    position: "WR",
    team: "NYJ",
    adp: 16.5,
    projectedPoints: 160,
    projectedReceptions: 90,
    sosRating: 5,
    tier: 2,
  },
  {
    id: 206,
    name: "Lamar Jackson",
    position: "QB",
    team: "BAL",
    adp: 19.8,
    projectedPoints: 330,
    projectedReceptions: 0,
    sosRating: 9,
    tier: 2,
  },
  {
    id: 207,
    name: "Jalen Hurts",
    position: "QB",
    team: "PHI",
    adp: 21.0,
    projectedPoints: 325,
    projectedReceptions: 0,
    sosRating: 7,
    tier: 2,
  },
  {
    id: 208,
    name: "Kyren Williams",
    position: "RB",
    team: "LAR",
    adp: 23.1,
    projectedPoints: 180,
    projectedReceptions: 35,
    sosRating: 6,
    tier: 2,
  },
  {
    id: 209,
    name: "Marvin Harrison Jr.",
    position: "WR",
    team: "ARI",
    adp: 24.5,
    projectedPoints: 155,
    projectedReceptions: 80,
    sosRating: 8,
    tier: 2,
    situationTag: "new-situation",
    situationNotes:
      "Rookie sensation drafted 4th overall, expected to immediately step in as WR1.",
  },
  {
    id: 210,
    name: "Trey McBride",
    position: "TE",
    team: "ARI",
    adp: 35.2,
    projectedPoints: 110,
    projectedReceptions: 75,
    sosRating: 8,
    tier: 2,
  },

  // Tier 3
  {
    id: 301,
    name: "De'Von Achane",
    position: "RB",
    team: "MIA",
    adp: 25.8,
    projectedPoints: 150,
    projectedReceptions: 45,
    sosRating: 9,
    tier: 3,
  },
  {
    id: 302,
    name: "Drake London",
    position: "WR",
    team: "ATL",
    adp: 28.2,
    projectedPoints: 145,
    projectedReceptions: 80,
    sosRating: 9,
    tier: 3,
    situationTag: "new-situation",
    situationNotes:
      "Gains massive QB upgrade with Kirk Cousins joining the Falcons.",
  },
  {
    id: 303,
    name: "Chris Olave",
    position: "WR",
    team: "NO",
    adp: 29.5,
    projectedPoints: 140,
    projectedReceptions: 80,
    sosRating: 6,
    tier: 3,
  },
  {
    id: 304,
    name: "Travis Etienne Jr.",
    position: "RB",
    team: "JAX",
    adp: 31.1,
    projectedPoints: 160,
    projectedReceptions: 40,
    sosRating: 4,
    tier: 3,
  },
  {
    id: 305,
    name: "Derrick Henry",
    position: "RB",
    team: "BAL",
    adp: 32.4,
    projectedPoints: 185,
    projectedReceptions: 20,
    sosRating: 9,
    tier: 3,
    situationTag: "new-situation",
    situationNotes:
      "Joined Ravens. Expect heavy goal-line workload and massive red zone volume.",
  },
  {
    id: 306,
    name: "C.J. Stroud",
    position: "QB",
    team: "HOU",
    adp: 38.0,
    projectedPoints: 300,
    projectedReceptions: 0,
    sosRating: 6,
    tier: 3,
  },
  {
    id: 307,
    name: "Mark Andrews",
    position: "TE",
    team: "BAL",
    adp: 42.5,
    projectedPoints: 115,
    projectedReceptions: 60,
    sosRating: 9,
    tier: 3,
  },

  // Tier 4
  {
    id: 401,
    name: "Isiah Pacheco",
    position: "RB",
    team: "KC",
    adp: 34.2,
    projectedPoints: 155,
    projectedReceptions: 35,
    sosRating: 7,
    tier: 4,
  },
  {
    id: 402,
    name: "Davante Adams",
    position: "WR",
    team: "LV",
    adp: 36.1,
    projectedPoints: 135,
    projectedReceptions: 90,
    sosRating: 4,
    tier: 4,
  },
  {
    id: 403,
    name: "Deebo Samuel Sr.",
    position: "WR",
    team: "SF",
    adp: 39.8,
    projectedPoints: 130,
    projectedReceptions: 65,
    sosRating: 8,
    tier: 4,
  },
  {
    id: 404,
    name: "Joe Burrow",
    position: "QB",
    team: "CIN",
    adp: 55.4,
    projectedPoints: 290,
    projectedReceptions: 0,
    sosRating: 8,
    tier: 4,
    situationTag: "injury",
    situationNotes:
      "Returning from wrist ligament surgery, fully cleared for throwing.",
  },
  {
    id: 405,
    name: "George Kittle",
    position: "TE",
    team: "SF",
    adp: 58.2,
    projectedPoints: 110,
    projectedReceptions: 55,
    sosRating: 8,
    tier: 4,
  },

  // Tier 5
  {
    id: 501,
    name: "James Conner",
    position: "RB",
    team: "ARI",
    adp: 62.1,
    projectedPoints: 140,
    projectedReceptions: 30,
    sosRating: 8,
    tier: 5,
  },
  {
    id: 502,
    name: "Amari Cooper",
    position: "WR",
    team: "CLE",
    adp: 65.5,
    projectedPoints: 125,
    projectedReceptions: 70,
    sosRating: 5,
    tier: 5,
  },
  {
    id: 503,
    name: "San Francisco 49ers",
    position: "DST",
    team: "SF",
    adp: 110.2,
    projectedPoints: 130,
    projectedReceptions: 0,
    sosRating: 8,
    tier: 5,
  },
  {
    id: 504,
    name: "Baltimore Ravens",
    position: "DST",
    team: "BAL",
    adp: 112.5,
    projectedPoints: 128,
    projectedReceptions: 0,
    sosRating: 9,
    tier: 5,
  },
  {
    id: 505,
    name: "Justin Tucker",
    position: "K",
    team: "BAL",
    adp: 120.1,
    projectedPoints: 140,
    projectedReceptions: 0,
    sosRating: 9,
    tier: 5,
  },
  {
    id: 506,
    name: "Harrison Butker",
    position: "K",
    team: "KC",
    adp: 124.3,
    projectedPoints: 135,
    projectedReceptions: 0,
    sosRating: 7,
    tier: 5,
  },
]

export type StrategyKey =
  "BPA" | "ADP" | "SCARCITY" | "SOS" | "HERO_RB" | "ZERO_RB" | "HERO_WR"

export function getStrategyWeight(
  strategy: StrategyKey,
  position: string,
  round: number
): { multiplier: number; reason: string } {
  if (strategy === "HERO_RB") {
    if (position === "RB") {
      if (round <= 2) {
        return {
          multiplier: 1.4,
          reason: "Hero RB (Rounds 1-2): Cornerstone RB premium",
        }
      } else if (round >= 3 && round <= 9) {
        return {
          multiplier: 0.5,
          reason: "Hero RB (Rounds 3-9): Suppressing RBs after securing Hero",
        }
      } else {
        return {
          multiplier: 1.0,
          reason: "Hero RB (Rounds 10+): Normal backup RB valuation",
        }
      }
    } else if (position === "WR" || position === "TE") {
      if (round >= 3 && round <= 9) {
        return {
          multiplier: 1.25,
          reason: "Hero RB (Rounds 3-9): Stacking elite pass-catchers",
        }
      }
    }
  }

  if (strategy === "ZERO_RB") {
    if (position === "RB") {
      if (round <= 5) {
        return {
          multiplier: 0.3,
          reason:
            "Zero RB (Rounds 1-5): Heavy RB suppression to secure other slots",
        }
      } else {
        return {
          multiplier: 1.2,
          reason: "Zero RB (Rounds 6+): High-upside late RB hunting",
        }
      }
    } else if (position === "WR" || position === "TE" || position === "QB") {
      if (round <= 5) {
        return {
          multiplier: 1.25,
          reason: "Zero RB (Rounds 1-5): Elite pass-catcher / QB premium",
        }
      }
    }
  }

  if (strategy === "HERO_WR") {
    if (position === "WR") {
      if (round <= 4) {
        return {
          multiplier: 1.35,
          reason: "Hero WR (Rounds 1-4): WR stacking premium",
        }
      }
    } else if (position === "RB" || position === "QB") {
      if (round <= 4) {
        return {
          multiplier: 0.7,
          reason: "Hero WR (Rounds 1-4): De-prioritizing non-WRs",
        }
      }
    }
  }

  return { multiplier: 1.0, reason: "" }
}

export function getRosterPositions(
  playerIds: number[],
  playerPool: Player[] = MOCK_PLAYERS
): Record<string, number> {
  const counts: Record<string, number> = {
    QB: 0,
    RB: 0,
    WR: 0,
    TE: 0,
    DST: 0,
    K: 0,
  }
  playerIds.forEach((id) => {
    const player = playerPool.find((p) => p.id === id)
    if (player) {
      counts[player.position]++
    }
  })
  return counts
}

// Compute a multiplier based on starting lineup needs (pure slots, then FLEX, then bench).
export function getPositionalNeedMultiplier(
  rosterCounts: Record<string, number>,
  position: string,
  rosterSlots: RosterSlotCounts = DEFAULT_ROSTER_SLOTS
): number {
  const slots = rosterSlots
  const count = (pos: string) => rosterCounts[pos] || 0

  const pureRequired =
    position === "QB" ||
    position === "RB" ||
    position === "WR" ||
    position === "TE" ||
    position === "DST" ||
    position === "K"
      ? slots[position as keyof RosterSlotCounts]
      : 0

  const current = count(position)
  const pureFilled = Math.min(current, pureRequired)
  const pureOpen = Math.max(0, pureRequired - pureFilled)

  // Surplus flex-eligible players after pure RB/WR/TE slots are filled.
  const flexPool =
    Math.max(0, count("RB") - slots.RB) +
    Math.max(0, count("WR") - slots.WR) +
    Math.max(0, count("TE") - slots.TE)
  const flexOpen = Math.max(0, slots.FLEX - Math.min(flexPool, slots.FLEX))

  const starterSpots =
    slots.QB + slots.RB + slots.WR + slots.TE + slots.DST + slots.K + slots.FLEX
  const totalRostered =
    count("QB") +
    count("RB") +
    count("WR") +
    count("TE") +
    count("DST") +
    count("K")
  const benchFilled = Math.max(0, totalRostered - starterSpots)
  const benchOpen = Math.max(0, slots.BENCH - benchFilled)

  const flexEligible =
    position === "RB" || position === "WR" || position === "TE"

  // 1) Still need a pure starter at this position
  if (pureOpen > 0) {
    if (position === "QB") return pureFilled === 0 ? 1.3 : 1.15
    if (position === "RB" || position === "WR")
      return pureFilled === 0 ? 1.5 : pureFilled === 1 ? 1.3 : 1.15
    if (position === "TE") return 1.4
    if (position === "DST") return 1.0
    if (position === "K") return 0.9
  }

  // 2) Pure starters full — flex-eligible players can still fill open FLEX
  if (flexEligible && flexOpen > 0) {
    return 1.1
  }

  // 3) Starting lineup (incl. FLEX) full — soft bench depth only
  if (benchOpen > 0) {
    if (position === "RB" || position === "WR") return 0.55
    if (position === "TE" || position === "QB") return 0.4
    return 0.15 // DST/K depth is almost never worth it early
  }

  // 4) Roster full
  return 0.1
}

// Get the forecast of when the player is likely to go off the board
export function getLikelyLastAvailablePick(
  player: Player,
  numTeams: number = 12
): { pick: number; round: number } {
  // Expected draft pick is roughly around their ADP.
  // Add a small safety buffer (e.g., 8% earlier than ADP) so we don't miss them.
  const buffer = Math.max(1, Math.round(player.adp * 0.08))
  const expectedLastPick = Math.max(1, Math.round(player.adp + buffer))
  const round = Math.ceil(expectedLastPick / numTeams)
  return { pick: expectedLastPick, round }
}

export function evaluatePlayers(
  draftedPlayerIds: number[],
  targetTeamId: number,
  allPicks: { teamId: number; playerId: number }[],
  strategy: StrategyKey,
  leagueSettings: LeagueSettings,
  watchlist: number[] = [],
  customSituations: Record<
    number,
    { tag: Player["situationTag"]; notes: string }
  > = {},
  playerPool: Player[] = MOCK_PLAYERS,
  /** Optional light you-centric bias from opponents picking before this seat. */
  youCentricBias: YouCentricBiasResult | null = null
): {
  player: Player & {
    isWatchlisted: boolean
    situationTag: Player["situationTag"]
    situationNotes: string
  }
  score: number
  recommendationsReason: string
  likelyLastPick: { pick: number; round: number }
}[] {
  // 1. Get available players
  const availablePlayers = playerPool.filter(
    (p) => !draftedPlayerIds.includes(p.id)
  )

  // 2. Identify target team's currently drafted players
  const teamPicks = allPicks.filter(
    (p) => p.teamId === targetTeamId && p.playerId !== -1
  )
  const teamRosterIds = teamPicks.map((p) => p.playerId)
  const rosterCounts = getRosterPositions(teamRosterIds, playerPool)

  const currentOverallPick = draftedPlayerIds.length + 1
  const currentRound = Math.ceil(currentOverallPick / leagueSettings.numTeams)

  return availablePlayers
    .map((p) => {
      // Merge watchlist and custom overrides
      const isWatchlisted = watchlist.includes(p.id)
      const custom = customSituations[p.id]
      const situationTag = custom ? custom.tag : p.situationTag || "none"
      const situationNotes = custom ? custom.notes : p.situationNotes || ""

      const player = {
        ...p,
        isWatchlisted,
        situationTag,
        situationNotes,
      }

      // A. Incorporate PPR scoring: add reception points to base projected points
      let baseScoringValue = player.projectedPoints
      if (leagueSettings.isPpr || leagueSettings.receptionPoints > 0) {
        const pprBonus =
          player.projectedReceptions * leagueSettings.receptionPoints
        baseScoringValue += pprBonus
      }

      let score = baseScoringValue
      let reasonParts: string[] = []

      // B. Apply league scoring context to reasons
      if (
        leagueSettings.receptionPoints > 0 &&
        player.projectedReceptions > 0
      ) {
        reasonParts.push(
          `PPR scoring bonus added (+${player.projectedReceptions * leagueSettings.receptionPoints} pts for ${player.projectedReceptions} recs)`
        )
      }

      // Apply special situation penalties or boosts
      let situationMultiplier = 1.0
      if (situationTag === "injury") {
        situationMultiplier = 0.9 // Apply minor injury caution discount
        reasonParts.push(`injury caution discount (${situationMultiplier}x)`)
      } else if (situationTag === "suspension") {
        situationMultiplier = 0.75 // Major availability discount
        reasonParts.push(`suspension penalty (${situationMultiplier}x)`)
      } else if (situationTag === "new-situation") {
        situationMultiplier = 1.05 // Slight upside bump for new opportunities/fresh starts
        reasonParts.push(`new situation upside bump (${situationMultiplier}x)`)
      }

      const needMultiplier = getPositionalNeedMultiplier(
        rosterCounts,
        player.position,
        resolveRosterSlots(leagueSettings.rosterSlots)
      )
      reasonParts.push(`positional need multiplier of ${needMultiplier}x`)

      let strategyMultiplier = 1.0
      const stratWeight = getStrategyWeight(
        strategy,
        player.position,
        currentRound
      )
      if (stratWeight.multiplier !== 1.0) {
        strategyMultiplier = stratWeight.multiplier
        reasonParts.push(`${stratWeight.reason} (${strategyMultiplier}x)`)
      }

      if (
        strategy === "BPA" ||
        strategy === "HERO_RB" ||
        strategy === "ZERO_RB" ||
        strategy === "HERO_WR"
      ) {
        // Best Player Available and custom strategic plans adjust by needs, situations, and strategy weightings
        score =
          score * needMultiplier * situationMultiplier * strategyMultiplier
      } else if (strategy === "ADP") {
        // Pure board order: rank by ADP only — ignore needs, situations, and
        // strategy weights. Higher score = earlier board position.
        score = 1000 - Math.round(player.adp * 100)
        reasonParts = [`ADP ranking: board ADP ${player.adp}`]
      } else if (strategy === "SCARCITY") {
        // Positional Scarcity factors in how many players of this quality are left in that position.
        const tierPlayersLeft = availablePlayers.filter(
          (avail) =>
            avail.position === player.position && avail.tier <= player.tier
        ).length

        const scarcityFactor = Math.max(1.0, 1.5 - tierPlayersLeft * 0.12) // Higher factor if few left
        score =
          score *
          needMultiplier *
          scarcityFactor *
          situationMultiplier *
          strategyMultiplier

        reasonParts.push(
          `scarcity boost of ${scarcityFactor.toFixed(2)}x (${tierPlayersLeft} high-tier ${player.position}s remaining)`
        )
      } else if (strategy === "SOS") {
        // Strength of Schedule prioritized
        const sosMultiplier = 0.8 + player.sosRating * 0.05 // e.g. SoS of 10 -> 1.3x, SoS of 1 -> 0.85x
        score =
          score *
          needMultiplier *
          sosMultiplier *
          situationMultiplier *
          strategyMultiplier

        reasonParts.push(
          `Strength of Schedule boost of ${sosMultiplier.toFixed(2)}x (rating ${player.sosRating}/10)`
        )
      }

      const likelyLastPick = getLikelyLastAvailablePick(
        player,
        leagueSettings.numTeams
      )

      // Light you-centric bias: opponents picking before this seat's next pick.
      if (youCentricBias) {
        const posBias = youCentricBias.positionMultipliers[player.position]
        if (posBias && posBias.multiplier !== 1) {
          score *= posBias.multiplier
          reasonParts.push(
            `${posBias.reasons.join("; ")} (${posBias.multiplier.toFixed(2)}x)`
          )
        }
        const reach = youCentricBias.reachedPlayers.find(
          (r) => r.playerId === player.id
        )
        if (reach && reach.multiplier !== 1) {
          score *= reach.multiplier
          reasonParts.push(
            `${reach.reasons.join("; ")} (${reach.multiplier.toFixed(2)}x)`
          )
        }
      }

      return {
        player,
        score: Math.round(score),
        recommendationsReason: `Evaluated with ${reasonParts.join(", ")}.`,
        likelyLastPick,
      }
    })
    .sort((a, b) => b.score - a.score)
}
