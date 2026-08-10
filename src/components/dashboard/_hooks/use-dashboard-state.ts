"use client"

import { useEffect, useState } from "react"
import {
  Player,
  MOCK_PLAYERS,
  StrategyKey,
  LeagueSettings,
  evaluatePlayers,
} from "../../../data/recommendation-engine"

export type DashboardTab = "board" | "optimizer" | "opponents"

export type PlayerRecommendation = ReturnType<typeof evaluatePlayers>[number]

export function useDashboardState() {
  const [strategy, setStrategy] = useState<StrategyKey>("BPA")
  const [isPpr, setIsPpr] = useState<boolean>(true)
  const [receptionPoints, setReceptionPoints] = useState<number>(1.0)
  const [numTeams, setNumTeams] = useState<number>(12)
  const [targetTeamId] = useState<number>(1)

  const [draftedPicks, setDraftedPicks] = useState<
    { teamId: number; playerId: number; overallPick: number }[]
  >([])
  const [watchlist, setWatchlist] = useState<number[]>([103, 203])
  const [customSituations, setCustomSituations] = useState<
    Record<number, { tag: Player["situationTag"]; notes: string }>
  >({})

  const [selectedPlayerId, setSelectedPlayerId] = useState<number | null>(null)
  const [editTag, setEditTag] = useState<Player["situationTag"]>("none")
  const [editNotes, setEditNotes] = useState<string>("")

  const [activeTab, setActiveTab] = useState<DashboardTab>("board")

  useEffect(() => {
    fetch("/api/draft/preferences")
      .then((res) => res.json())
      .then((data) => {
        if (data.strategy) setStrategy(data.strategy as StrategyKey)
        if (data.isPpr !== undefined) setIsPpr(data.isPpr)
        if (data.receptionPoints !== undefined)
          setReceptionPoints(data.receptionPoints)
        if (data.numTeams !== undefined) setNumTeams(data.numTeams)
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
      isPpr: boolean
      receptionPoints: number
      numTeams: number
      watchlist: number[]
      customSituations: Record<
        number,
        { tag: Player["situationTag"]; notes: string }
      >
    }>
  ) => {
    try {
      if (fields.strategy !== undefined) setStrategy(fields.strategy)
      if (fields.isPpr !== undefined) setIsPpr(fields.isPpr)
      if (fields.receptionPoints !== undefined)
        setReceptionPoints(fields.receptionPoints)
      if (fields.numTeams !== undefined) setNumTeams(fields.numTeams)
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
  }

  const recommendations = evaluatePlayers(
    draftedIds,
    targetTeamId,
    allPicksMapped,
    strategy,
    leagueSettings,
    watchlist,
    customSituations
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
    const available = MOCK_PLAYERS.filter((p) => !draftedIds.includes(p.id))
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
    .map((pick) => MOCK_PLAYERS.find((p) => p.id === pick.playerId))
    .filter((p): p is Player => !!p)

  const getTeamRosterList = (teamId: number) => {
    return draftedPicks
      .filter((pick) => pick.teamId === teamId)
      .map((pick) => MOCK_PLAYERS.find((p) => p.id === pick.playerId))
      .filter((p): p is Player => !!p)
  }

  const selectedPlayerName =
    selectedPlayerId === null
      ? null
      : (MOCK_PLAYERS.find((p) => p.id === selectedPlayerId)?.name ?? null)

  return {
    strategy,
    isPpr,
    receptionPoints,
    numTeams,
    targetTeamId,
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
