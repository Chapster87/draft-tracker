export interface LeagueTeam {
  id: number
  name: string
  abbrev?: string
  /** Display name from members[] when distinct from team name; else null */
  ownerName: string | null
  primaryOwner?: string
  /** 1-based round-1 slot from draftSettings.pickOrder */
  draftSlot: number
}

export interface LeagueSettingsSnapshot {
  teamCount: number
  scoringLabel: string
  receptionPoints: number
  rosterSize: number
  playoffTeams: number | null
  draftType: string
  /** teamIds in round-1 order */
  pickOrder: number[]
  /** ESPN lineupSlotCounts mapped to engine positions + FLEX/BENCH. */
  rosterSlots?: {
    QB: number
    RB: number
    WR: number
    TE: number
    DST: number
    K: number
    FLEX: number
    BENCH: number
  }
}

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
  /** teamId → name (existing consumers) */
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
  /** Hub: rich team rows */
  leagueTeams?: LeagueTeam[]
  /** Hub: read-only settings strip */
  settingsSnapshot?: LeagueSettingsSnapshot
  leagueName?: string
  /** Env/slot default seat (TEAM_ID or first pickOrder slot) */
  defaultTeamId?: number
}
