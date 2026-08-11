"use client"

import { useEffect, useRef, useState } from "react"
import {
  Player,
  StrategyKey,
  LeagueSettings,
  evaluatePlayers,
} from "../../../data/recommendation-engine"
import type {
  LeagueTeam,
  LeagueSettingsSnapshot,
} from "../../../data/draft-state"
import { useSeat } from "../../seat-context"

export type DashboardTab =
  "board" | "cheatSheet" | "optimizer" | "opponents" | "hub"

export type PlayersLoadState = "loading" | "live" | "empty" | "error"

export type PlayerRecommendation = ReturnType<typeof evaluatePlayers>[number]

export function useDashboardState() {
  const { setTargetTeamId: publishSeat } = useSeat()
  const [strategy, setStrategy] = useState<StrategyKey>("BPA")
  // League scoring/size are ESPN source-of-truth (not user preferences)
  const [isPpr, setIsPpr] = useState(false)
  const [receptionPoints, setReceptionPoints] = useState(0)
  const [numTeams, setNumTeams] = useState(12)
  const [teams, setTeams] = useState<Record<number, string>>({})
  const [leagueTeams, setLeagueTeams] = useState<LeagueTeam[]>([])
  const [settingsSnapshot, setSettingsSnapshot] =
    useState<LeagueSettingsSnapshot | null>(null)
  const [leagueName, setLeagueName] = useState<string | null>(null)
  const [defaultTeamId, setDefaultTeamId] = useState<number>(1)
  const [targetTeamId, setTargetTeamIdState] = useState<number>(1)
  const seatInitializedRef = useRef(false)

  const setTargetTeamId = (id: number) => {
    setTargetTeamIdState(id)
    publishSeat(id)
  }

  const [draftedPicks, setDraftedPicks] = useState<
    { teamId: number; playerId: number; overallPick: number }[]
  >([])
  const [watchlist, setWatchlist] = useState<number[]>([])
  const [customSituations, setCustomSituations] = useState<
    Record<number, { tag: Player["situationTag"]; notes: string }>
  >({})

  const [selectedPlayerId, setSelectedPlayerId] = useState<number | null>(null)
  const [editTag, setEditTag] = useState<Player["situationTag"]>("none")
  const [editNotes, setEditNotes] = useState<string>("")

  const [activeTab, setActiveTab] = useState<DashboardTab>("board")

  const [livePlayers, setLivePlayers] = useState<Record<number, Player> | null>(
    null
  )
  const [playersLoadState, setPlayersLoadState] =
    useState<PlayersLoadState>("loading")

  useEffect(() => {
    let cancelled = false

    const syncFromPoll = async () => {
      try {
        const res = await fetch("/api/draft/poll")
        if (!res.ok) {
          if (!cancelled) {
            setPlayersLoadState((prev) => (prev === "live" ? prev : "error"))
          }
          return
        }
        const data = await res.json()
        if (cancelled) return

        if (data.players && typeof data.players === "object") {
          const count = Object.keys(data.players).length
          if (count > 0) {
            setLivePlayers(data.players as Record<number, Player>)
            setPlayersLoadState("live")
          } else {
            setPlayersLoadState((prev) => (prev === "live" ? prev : "empty"))
          }
        } else {
          setPlayersLoadState((prev) => (prev === "live" ? prev : "empty"))
        }

        if (Array.isArray(data.recentPicks) && data.recentPicks.length > 0) {
          const picks = [...data.recentPicks]
            .reverse()
            .map(
              (p: {
                teamId: number
                playerId: number
                overallPick: number
              }) => ({
                teamId: p.teamId,
                playerId: p.playerId,
                overallPick: p.overallPick,
              })
            )
          setDraftedPicks(picks)
        }

        if (data.teams && typeof data.teams === "object") {
          const teamCount = Object.keys(data.teams).length
          if (teamCount > 0) {
            setNumTeams(teamCount)
            const next: Record<number, string> = {}
            for (const [key, value] of Object.entries(
              data.teams as Record<string, unknown>
            )) {
              const id = Number(key)
              if (!Number.isNaN(id) && typeof value === "string") {
                next[id] = value
              }
            }
            setTeams(next)
          }
        }

        if (Array.isArray(data.leagueTeams)) {
          setLeagueTeams(data.leagueTeams as LeagueTeam[])
        }
        if (
          data.settingsSnapshot &&
          typeof data.settingsSnapshot === "object"
        ) {
          setSettingsSnapshot(data.settingsSnapshot as LeagueSettingsSnapshot)
        }
        if (typeof data.leagueName === "string") {
          setLeagueName(data.leagueName)
        }
        if (typeof data.defaultTeamId === "number") {
          setDefaultTeamId(data.defaultTeamId)
          if (!seatInitializedRef.current) {
            seatInitializedRef.current = true
            setTargetTeamIdState(data.defaultTeamId)
            publishSeat(data.defaultTeamId)
          }
        }

        // ESPN mSettings scoringItems — statId 53 = receptions (PPR)
        if (data.scoringRules && typeof data.scoringRules === "object") {
          const raw = data.scoringRules["53"] ?? data.scoringRules[53] ?? 0
          const ppr = typeof raw === "number" ? raw : parseFloat(raw) || 0
          setReceptionPoints(ppr)
          setIsPpr(ppr > 0)
        }
      } catch (err) {
        console.error("Failed to sync draft poll:", err)
        if (!cancelled) {
          setPlayersLoadState((prev) => (prev === "live" ? prev : "error"))
        }
      }
    }

    syncFromPoll()
    const interval = setInterval(syncFromPoll, 5000)
    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [])

  // No mock fallback — empty until live ESPN pool arrives
  const playerPool: Player[] = livePlayers ? Object.values(livePlayers) : []

  const resolvePlayer = (id: number): Player | undefined => livePlayers?.[id]

  useEffect(() => {
    fetch("/api/draft/preferences")
      .then((res) => res.json())
      .then((data) => {
        if (data.strategy) setStrategy(data.strategy as StrategyKey)
        if (data.watchlist) setWatchlist(data.watchlist)
        if (data.customSituations) setCustomSituations(data.customSituations)
      })
      .catch((err) =>
        console.error("Failed to load preferences from API:", err)
      )
  }, [])

  const updatePreference = async (
    fields: Partial<{
      strategy: StrategyKey
      watchlist: number[]
      customSituations: Record<
        number,
        { tag: Player["situationTag"]; notes: string }
      >
    }>
  ) => {
    try {
      if (fields.strategy !== undefined) setStrategy(fields.strategy)
      if (fields.watchlist !== undefined) setWatchlist(fields.watchlist)
      if (fields.customSituations !== undefined)
        setCustomSituations(fields.customSituations)

      await fetch("/api/draft/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fields),
      })
    } catch (err) {
      console.error("Failed to save preferences:", err)
    }
  }

  const draftedIds = draftedPicks.map((p) => p.playerId)
  const allPicksMapped = draftedPicks.map((p) => ({
    teamId: p.teamId,
    playerId: p.playerId,
  }))

  const leagueSettings: LeagueSettings = {
    isPpr,
    receptionPoints,
    numTeams,
    rosterSlots: settingsSnapshot?.rosterSlots,
  }

  const recommendations = evaluatePlayers(
    draftedIds,
    targetTeamId,
    allPicksMapped,
    strategy,
    leagueSettings,
    watchlist,
    customSituations,
    playerPool
  )

  const currentOverallPick = draftedPicks.length + 1
  const currentRound = Math.ceil(currentOverallPick / numTeams)
  const activeTeamId = ((currentOverallPick - 1) % numTeams) + 1

  const toggleWatchlist = (id: number) => {
    const isWatch = watchlist.includes(id)
    const updatedWatchlist = isWatch
      ? watchlist.filter((x) => x !== id)
      : [...watchlist, id]
    updatePreference({ watchlist: updatedWatchlist })
  }

  const draftPlayer = (playerId: number, teamId: number = activeTeamId) => {
    if (draftedIds.includes(playerId)) return
    setDraftedPicks((prev) => [
      ...prev,
      { teamId, playerId, overallPick: prev.length + 1 },
    ])
    if (selectedPlayerId === playerId) {
      setSelectedPlayerId(null)
    }
  }

  const autoDraftNext = () => {
    const available = playerPool.filter((p) => !draftedIds.includes(p.id))
    if (available.length === 0) return
    available.sort((a, b) => a.adp - b.adp)
    draftPlayer(available[0].id)
  }

  const resetDraft = () => {
    setDraftedPicks([])
    setSelectedPlayerId(null)
  }

  const handleEditPlayerClick = (p: Player) => {
    setSelectedPlayerId(p.id)
    const custom = customSituations[p.id]
    setEditTag(custom ? custom.tag : p.situationTag || "none")
    setEditNotes(custom ? custom.notes : p.situationNotes || "")
  }

  const saveCustomSituation = () => {
    if (selectedPlayerId === null) return
    const updatedSituations = {
      ...customSituations,
      [selectedPlayerId]: { tag: editTag, notes: editNotes },
    }
    updatePreference({ customSituations: updatedSituations })
    setSelectedPlayerId(null)
  }

  const teamRoster = draftedPicks
    .filter((pick) => pick.teamId === targetTeamId)
    .map((pick) => resolvePlayer(pick.playerId))
    .filter((p): p is Player => !!p)

  const getTeamRosterList = (teamId: number) => {
    return draftedPicks
      .filter((pick) => pick.teamId === teamId)
      .map((pick) => resolvePlayer(pick.playerId))
      .filter((p): p is Player => !!p)
  }

  const selectedPlayerName =
    selectedPlayerId === null
      ? null
      : (resolvePlayer(selectedPlayerId)?.name ?? null)

  return {
    strategy,
    isPpr,
    receptionPoints,
    numTeams,
    teams,
    leagueTeams,
    settingsSnapshot,
    leagueName,
    defaultTeamId,
    targetTeamId,
    setTargetTeamId,
    watchlist,
    activeTab,
    setActiveTab,
    editTag,
    setEditTag,
    editNotes,
    setEditNotes,
    selectedPlayerName,
    draftedIds,
    recommendations,
    currentOverallPick,
    currentRound,
    activeTeamId,
    teamRoster,
    playerPool,
    playersLoadState,
    updatePreference,
    toggleWatchlist,
    autoDraftNext,
    resetDraft,
    handleEditPlayerClick,
    saveCustomSituation,
    clearSelectedPlayer: () => setSelectedPlayerId(null),
    getTeamRosterList,
  }
}
