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
}
