"use client"

import { useMemo } from "react"
import type {
  LeagueSettingsSnapshot,
  LeagueTeam,
} from "../../../data/draft-state"
import type { ManagerTendencyProfile } from "../../../data/tendencies"
import type { Player } from "../../../data/recommendation-engine"
import {
  DEFAULT_HABIT_WEIGHT,
  computeOpponentPrediction,
  computeProfileByTeam,
  likelyPlayers,
  nextPickForTeam,
  snakeOwner,
  type LikelyPlayersResult,
  type OpponentPrediction,
} from "../../../data/opponent-prediction"

/** Seats shown in the in-draft "turn window" (current pick + next few). */
const WINDOW_SIZE = 4

export interface OpponentPredictionsInputs {
  teams: Record<number, string>
  leagueTeams: LeagueTeam[]
  settingsSnapshot: LeagueSettingsSnapshot | null
  playerPool: Player[]
  draftedPicks: { teamId: number; playerId: number; overallPick: number }[]
  profilesByManagerId: Record<string, ManagerTendencyProfile>
  /** Habit-vs-need weight for the projection model (0 = needs only, 8 = habit rules). */
  habitWeight?: number
}

export interface OpponentPredictionsData {
  /** Overall pick on the clock right now (picks so far + 1). */
  currentPick: number
  /** Team ids in round-1 snake order. */
  pickOrder: number[]
  teamLabels: Record<number, string>
  teamNames: Record<number, string>
  slots: Record<string, number>
  /** Seats from the current pick through the next few, with full predictions. */
  window: {
    pick: number
    teamId: number
    prediction: OpponentPrediction
    likely: LikelyPlayersResult
  }[]
  /** On-clock seat: full prediction + likely players for their projected pos. */
  onClock: {
    teamId: number
    prediction: OpponentPrediction
    likely: LikelyPlayersResult
  } | null
  /** Per-team next-pick prediction, keyed by teamId. */
  predictions: Record<number, OpponentPrediction>
  /** TeamId → their next overall pick at/after the current pick. */
  nextPicks: Record<number, number>
}

/** Live per-team prediction data for the in-draft predictions surface. Pure memo, no effects. */
export function useOpponentPredictions(
  inputs: OpponentPredictionsInputs
): OpponentPredictionsData {
  const {
    teams,
    leagueTeams,
    settingsSnapshot,
    playerPool,
    draftedPicks,
    profilesByManagerId,
    habitWeight = DEFAULT_HABIT_WEIGHT,
  } = inputs

  return useMemo(() => {
    const pickOrder =
      settingsSnapshot?.pickOrder && settingsSnapshot.pickOrder.length > 0
        ? settingsSnapshot.pickOrder
        : leagueTeams
            .slice()
            .sort((a, b) => a.draftSlot - b.draftSlot)
            .map((t) => t.id)

    const currentPick = draftedPicks.length + 1

    const teamLabels: Record<number, string> = {}
    const teamNames: Record<number, string> = {}
    for (const t of leagueTeams) {
      const full = t.name || teams[t.id] || `Team ${t.id}`
      teamNames[t.id] = full
      teamLabels[t.id] = t.abbrev || full
    }
    for (const [key, name] of Object.entries(teams)) {
      const id = Number(key)
      if (!(id in teamNames)) teamNames[id] = name
      if (!(id in teamLabels)) teamLabels[id] = name
    }

    const playersById: Record<number, Player | undefined> = {}
    for (const p of playerPool) playersById[p.id] = p

    const slots = (settingsSnapshot?.rosterSlots ?? {}) as Record<
      string,
      number
    >
    const profileByTeam = computeProfileByTeam(leagueTeams, profilesByManagerId)

    const predictions: Record<number, OpponentPrediction> = {}
    const nextPicks: Record<number, number> = {}
    for (const teamId of pickOrder) {
      predictions[teamId] = computeOpponentPrediction({
        teamId,
        pickNumber: currentPick,
        pickOrder,
        picks: draftedPicks,
        players: playerPool,
        playersById,
        slots,
        profileByTeam,
        habitWeight,
      })
      const np = nextPickForTeam(teamId, currentPick, pickOrder)
      if (np != null) nextPicks[teamId] = np
    }

    let onClock: OpponentPredictionsData["onClock"] = null
    const onClockTeamId = snakeOwner(currentPick, pickOrder)
    if (onClockTeamId != null && pickOrder.length > 0) {
      const prediction = predictions[onClockTeamId]
      const topPos = prediction?.projected[0]?.pos
      if (prediction && topPos) {
        onClock = {
          teamId: onClockTeamId,
          prediction,
          likely: likelyPlayers({
            pos: topPos,
            pickNumber: currentPick,
            players: playerPool,
            playersById,
            draftedIds: new Set(draftedPicks.map((p) => p.playerId)),
            profile: profileByTeam[onClockTeamId] ?? null,
          }),
        }
      }
    }

    // Current seat + the next few — the "turn window" the in-draft view needs
    // to reason about leaving players on the turn.
    const window: OpponentPredictionsData["window"] = []
    for (let p = currentPick; p < currentPick + WINDOW_SIZE; p++) {
      const teamId = snakeOwner(p, pickOrder)
      if (teamId == null) break
      const prediction = predictions[teamId]
      const pos = prediction?.projected[0]?.pos
      if (!prediction || !pos) continue
      window.push({
        pick: p,
        teamId,
        prediction,
        likely: likelyPlayers({
          pos,
          pickNumber: p,
          players: playerPool,
          playersById,
          draftedIds: new Set(draftedPicks.map((x) => x.playerId)),
          profile: profileByTeam[teamId] ?? null,
        }),
      })
    }

    return {
      currentPick,
      pickOrder,
      teamLabels,
      teamNames,
      slots,
      onClock,
      window,
      predictions,
      nextPicks,
    }
  }, [
    teams,
    leagueTeams,
    settingsSnapshot,
    playerPool,
    draftedPicks,
    profilesByManagerId,
    habitWeight,
  ])
}
