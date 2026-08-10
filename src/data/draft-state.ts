export interface DraftState {
  currentPick: {
    overallPick: number
    teamId: number
    playerId: number
  }
  recentPicks: {
    overallPick: number
    playerId: number
    teamId: number
  }[]
  teams: Record<number, string>
  status: "loading" | "success" | "error"
  scoringRules?: Record<string, number>
  /** ESPN playerId → engine-ready player details (from players_wl). */
  players?: Record<
    number,
    {
      id: number
      name: string
      position: "QB" | "RB" | "WR" | "TE" | "DST" | "K"
      team: string
      adp: number
      projectedPoints: number
      projectedReceptions: number
      sosRating: number
      tier: number
    }
  >
}
