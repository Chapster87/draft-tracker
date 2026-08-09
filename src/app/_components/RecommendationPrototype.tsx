"use client"

import React, { useState, useEffect } from "react"
import {
  Player,
  MOCK_PLAYERS,
  StrategyKey,
  LeagueSettings,
  evaluatePlayers,
  getLikelyLastAvailablePick,
  getStrategyWeight,
  getRosterPositions,
} from "../_data/recommendation-engine"

export function RecommendationPrototype() {
  // --- Persistent & In-Memory State ---
  const [strategy, setStrategy] = useState<StrategyKey>("BPA")
  const [isPpr, setIsPpr] = useState<boolean>(true)
  const [receptionPoints, setReceptionPoints] = useState<number>(1.0)
  const [numTeams, setNumTeams] = useState<number>(12)
  const [targetTeamId, setTargetTeamId] = useState<number>(1) // Our team (Team 1)

  // Draft Simulation State (Kept in-memory for testing, but links to actual API)
  const [draftedPicks, setDraftedPicks] = useState<
    { teamId: number; playerId: number; overallPick: number }[]
  >([])
  const [watchlist, setWatchlist] = useState<number[]>([103, 203])
  const [customSituations, setCustomSituations] = useState<
    Record<number, { tag: Player["situationTag"]; notes: string }>
  >({})

  // Custom Situation Editor State
  const [selectedPlayerId, setSelectedPlayerId] = useState<number | null>(null)
  const [editTag, setEditTag] = useState<Player["situationTag"]>("none")
  const [editNotes, setEditNotes] = useState<string>("")

  // Active Tab State: 'board' (Draft Board + Featured Cards), 'optimizer' (Roster Optimizer), 'opponents' (All Opponent Rosters)
  const [activeTab, setActiveTab] = useState<
    "board" | "optimizer" | "opponents"
  >("board")

  // --- Load Saved Preferences on Mount ---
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

  // --- Save Preferences Helper ---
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
      // Optimistically update react state
      if (fields.strategy !== undefined) setStrategy(fields.strategy)
      if (fields.isPpr !== undefined) setIsPpr(fields.isPpr)
      if (fields.receptionPoints !== undefined)
        setReceptionPoints(fields.receptionPoints)
      if (fields.numTeams !== undefined) setNumTeams(fields.numTeams)
      if (fields.watchlist !== undefined) setWatchlist(fields.watchlist)
      if (fields.customSituations !== undefined)
        setCustomSituations(fields.customSituations)

      // Post update to the API
      await fetch("/api/draft/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fields),
      })
    } catch (err) {
      console.error("Failed to save preferences:", err)
    }
  }

  // Derived Values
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

  // Recalculate recommendations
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

  // --- Actions ---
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

  // Get current team roster for our team
  const teamRoster = draftedPicks
    .filter((pick) => pick.teamId === targetTeamId)
    .map((pick) => MOCK_PLAYERS.find((p) => p.id === pick.playerId))
    .filter((p): p is Player => !!p)

  // Get opponent roster data helper
  const getTeamRosterList = (teamId: number) => {
    return draftedPicks
      .filter((pick) => pick.teamId === teamId)
      .map((pick) => MOCK_PLAYERS.find((p) => p.id === pick.playerId))
      .filter((p): p is Player => !!p)
  }

  const situationColors: Record<
    string,
    { bg: string; text: string; border: string }
  > = {
    "new-situation": { bg: "#ecfdf5", text: "#047857", border: "#a7f3d0" },
    injury: { bg: "#fffbeb", text: "#b45309", border: "#fde68a" },
    suspension: { bg: "#fef2f2", text: "#b91c1c", border: "#fecaca" },
    "news-event": { bg: "#eff6ff", text: "#1d4ed8", border: "#bfdbfe" },
    none: { bg: "#f3f4f6", text: "#4b5563", border: "#e5e7eb" },
  }

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "320px 1fr",
        gap: "2rem",
        marginTop: "1.5rem",
        minHeight: "80vh",
        paddingBottom: "40px",
      }}
    >
      {/* ================= LEFT COLUMN: CONTROLS & SIDEBAR ================= */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "1.5rem",
          borderRight: "1px solid #e2e8f0",
          paddingRight: "1.5rem",
        }}
      >
        {/* Mock Draft Board HUD */}
        <div
          style={{
            backgroundColor: "#1e293b",
            color: "#f8fafc",
            borderRadius: "0.75rem",
            padding: "1.25rem",
          }}
        >
          <h3
            style={{
              fontSize: "1.1rem",
              fontWeight: "bold",
              margin: "0 0 0.75rem 0",
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
            }}
          >
            <span>⚡</span> Draft Simulator
          </h3>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "0.5rem",
              fontSize: "0.9rem",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ color: "#94a3b8" }}>Round/Pick:</span>
              <span style={{ fontWeight: "bold" }}>
                Round {currentRound} (Pick {currentOverallPick})
              </span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ color: "#94a3b8" }}>Active Team:</span>
              <span
                style={{
                  fontWeight: "bold",
                  color: activeTeamId === targetTeamId ? "#38bdf8" : "#cbd5e1",
                }}
              >
                {activeTeamId === targetTeamId
                  ? "👉 YOUR TEAM"
                  : `Team ${activeTeamId}`}
              </span>
            </div>
            <div
              style={{ marginTop: "0.75rem", display: "flex", gap: "0.5rem" }}
            >
              <button
                onClick={autoDraftNext}
                disabled={draftedIds.length >= MOCK_PLAYERS.length}
                style={{
                  flex: 1,
                  padding: "0.5rem",
                  fontSize: "0.8rem",
                  fontWeight: "bold",
                  backgroundColor: "#3b82f6",
                  color: "white",
                  border: "none",
                  borderRadius: "0.375rem",
                  cursor: "pointer",
                  opacity: draftedIds.length >= MOCK_PLAYERS.length ? 0.5 : 1,
                }}
              >
                CPU Draft Pick
              </button>
              <button
                onClick={resetDraft}
                style={{
                  padding: "0.5rem 0.75rem",
                  fontSize: "0.8rem",
                  fontWeight: "bold",
                  backgroundColor: "#475569",
                  color: "white",
                  border: "none",
                  borderRadius: "0.375rem",
                  cursor: "pointer",
                }}
              >
                Reset
              </button>
            </div>
          </div>
        </div>

        {/* Strategy Preferences */}
        <div
          style={{
            backgroundColor: "#fff",
            borderRadius: "0.75rem",
            border: "1px solid #e2e8f0",
            padding: "1.25rem",
          }}
        >
          <h4
            style={{
              fontSize: "0.95rem",
              fontWeight: "bold",
              margin: "0 0 0.75rem 0",
              color: "#1e293b",
            }}
          >
            Personal Strategy Config
          </h4>
          <div
            style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}
          >
            {[
              { key: "BPA", name: "Best Player Available (BPA)" },
              { key: "SCARCITY", name: "Positional Scarcity" },
              { key: "SOS", name: "Strength of Schedule" },
              { key: "HERO_RB", name: "Hero RB" },
              { key: "ZERO_RB", name: "Zero RB" },
              { key: "ROBUST_WR", name: "Robust WR" },
            ].map((strat) => (
              <label
                key={strat.key}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.5rem",
                  fontSize: "0.85rem",
                  cursor: "pointer",
                  padding: "0.375rem 0.5rem",
                  borderRadius: "0.25rem",
                  backgroundColor:
                    strategy === strat.key ? "#f0f9ff" : "transparent",
                  border:
                    strategy === strat.key
                      ? "1px solid #bae6fd"
                      : "1px solid transparent",
                  fontWeight: strategy === strat.key ? "bold" : "normal",
                  color: strategy === strat.key ? "#0369a1" : "#475569",
                }}
              >
                <input
                  type="radio"
                  name="strategy"
                  checked={strategy === strat.key}
                  onChange={() =>
                    updatePreference({ strategy: strat.key as StrategyKey })
                  }
                />
                {strat.name}
              </label>
            ))}
          </div>
        </div>

        {/* League Scoring Weightings */}
        <div
          style={{
            backgroundColor: "#fff",
            borderRadius: "0.75rem",
            border: "1px solid #e2e8f0",
            padding: "1.25rem",
          }}
        >
          <h4
            style={{
              fontSize: "0.95rem",
              fontWeight: "bold",
              margin: "0 0 0.5rem 0",
              color: "#1e293b",
            }}
          >
            League Scoring Weighting
          </h4>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "0.75rem",
              fontSize: "0.85rem",
            }}
          >
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={isPpr}
                onChange={(e) => {
                  const val = e.target.checked
                  updatePreference({
                    isPpr: val,
                    receptionPoints: val ? 1.0 : 0.0,
                  })
                }}
              />
              Enable PPR Scoring
            </label>
            {isPpr && (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "0.25rem",
                  paddingLeft: "1.25rem",
                }}
              >
                <span style={{ fontSize: "0.75rem", color: "#64748b" }}>
                  Points Per Reception:
                </span>
                <select
                  value={receptionPoints}
                  onChange={(e) =>
                    updatePreference({
                      receptionPoints: parseFloat(e.target.value),
                    })
                  }
                  style={{
                    padding: "0.25rem",
                    borderRadius: "0.25rem",
                    border: "1px solid #cbd5e1",
                  }}
                >
                  <option value="1.0">1.0 (Full PPR)</option>
                  <option value="0.5">0.5 (Half PPR)</option>
                  <option value="1.5">1.5 (TE Premium)</option>
                </select>
              </div>
            )}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "0.25rem",
              }}
            >
              <span style={{ fontSize: "0.75rem", color: "#64748b" }}>
                Number of Teams:
              </span>
              <input
                type="number"
                min={8}
                max={16}
                value={numTeams}
                onChange={(e) =>
                  updatePreference({ numTeams: parseInt(e.target.value) || 12 })
                }
                style={{
                  padding: "0.25rem 0.5rem",
                  borderRadius: "0.25rem",
                  border: "1px solid #cbd5e1",
                  width: "100%",
                }}
              />
            </div>
          </div>
        </div>

        {/* Manual Situation / Injury Editor */}
        <div
          style={{
            backgroundColor: "#fff",
            borderRadius: "0.75rem",
            border: "1px solid #e2e8f0",
            padding: "1.25rem",
          }}
        >
          <h4
            style={{
              fontSize: "0.95rem",
              fontWeight: "bold",
              margin: "0 0 0.5rem 0",
              color: "#1e293b",
            }}
          >
            Situation & News Editor
          </h4>
          {selectedPlayerId === null ? (
            <p style={{ fontSize: "0.8rem", color: "#64748b", margin: 0 }}>
              💡 Click any player's name in the tables or cards to edit their
              notes, transfer situation, or injury status.
            </p>
          ) : (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "0.5rem",
                fontSize: "0.85rem",
              }}
            >
              <p
                style={{
                  margin: "0 0 0.25rem 0",
                  fontWeight: "bold",
                  color: "#1d4ed8",
                }}
              >
                Editing:{" "}
                {MOCK_PLAYERS.find((p) => p.id === selectedPlayerId)?.name}
              </p>

              <label
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "0.25rem",
                }}
              >
                <span style={{ fontSize: "0.75rem", color: "#64748b" }}>
                  Situation Tag:
                </span>
                <select
                  value={editTag}
                  onChange={(e) =>
                    setEditTag(e.target.value as Player["situationTag"])
                  }
                  style={{
                    padding: "0.25rem",
                    borderRadius: "0.25rem",
                    border: "1px solid #cbd5e1",
                  }}
                >
                  <option value="none">None (Standard)</option>
                  <option value="new-situation">
                    New Situation / Transfer
                  </option>
                  <option value="injury">Injury (Caution)</option>
                  <option value="suspension">Suspension (Penalty)</option>
                  <option value="news-event">News Event / Hype</option>
                </select>
              </label>

              <label
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "0.25rem",
                }}
              >
                <span style={{ fontSize: "0.75rem", color: "#64748b" }}>
                  Custom Notes:
                </span>
                <textarea
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="e.g. Traded; WR1 on team."
                  style={{
                    padding: "0.375rem",
                    borderRadius: "0.25rem",
                    border: "1px solid #cbd5e1",
                    fontSize: "0.8rem",
                    minHeight: "50px",
                    resize: "vertical",
                  }}
                />
              </label>

              <div
                style={{ display: "flex", gap: "0.5rem", marginTop: "0.25rem" }}
              >
                <button
                  onClick={saveCustomSituation}
                  style={{
                    flex: 1,
                    padding: "0.375rem",
                    fontSize: "0.8rem",
                    fontWeight: "bold",
                    backgroundColor: "#16a34a",
                    color: "white",
                    border: "none",
                    borderRadius: "0.25rem",
                    cursor: "pointer",
                  }}
                >
                  Save
                </button>
                <button
                  onClick={() => setSelectedPlayerId(null)}
                  style={{
                    padding: "0.375rem 0.5rem",
                    fontSize: "0.8rem",
                    backgroundColor: "#e2e8f0",
                    border: "none",
                    borderRadius: "0.25rem",
                    cursor: "pointer",
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Your Roster HUD */}
        <div
          style={{
            backgroundColor: "#f8fafc",
            borderRadius: "0.75rem",
            border: "1px solid #e2e8f0",
            padding: "1.25rem",
            flex: 1,
          }}
        >
          <h4
            style={{
              fontSize: "0.95rem",
              fontWeight: "bold",
              margin: "0 0 0.5rem 0",
              color: "#1e293b",
            }}
          >
            Your Roster ({teamRoster.length})
          </h4>
          {teamRoster.length === 0 ? (
            <p style={{ fontSize: "0.8rem", color: "#64748b", margin: 0 }}>
              Roster empty. Trigger draft picks to fill!
            </p>
          ) : (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "0.35rem",
                overflowY: "auto",
                maxHeight: "200px",
              }}
            >
              {teamRoster.map((player, idx) => (
                <div
                  key={idx}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    padding: "0.35rem 0.5rem",
                    backgroundColor: "#f1f5f9",
                    borderRadius: "0.25rem",
                    fontSize: "0.8rem",
                  }}
                >
                  <span style={{ fontWeight: "bold" }}>
                    [{player.position}] {player.name}
                  </span>
                  <span style={{ color: "#64748b" }}>{player.team}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ================= RIGHT COLUMN: INTERACTIVE TABS VIEW ================= */}
      <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
        {/* Navigation Tabs */}
        <div
          style={{
            display: "flex",
            gap: "0.5rem",
            borderBottom: "2px solid #e2e8f0",
            paddingBottom: "0.5rem",
          }}
        >
          {[
            {
              id: "board",
              label: "📊 The Draft Board",
              desc: "Featured Cards + Comprehensive War Room Table",
            },
            {
              id: "optimizer",
              label: "🎯 Roster Optimizer",
              desc: "Roster gaps and positional recommendations",
            },
            {
              id: "opponents",
              label: "👥 Opponent Rosters",
              desc: "Roster lists and positional counts of other teams",
            },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              style={{
                padding: "0.5rem 1.25rem",
                fontSize: "0.9rem",
                fontWeight: "bold",
                backgroundColor:
                  activeTab === tab.id ? "#1e293b" : "transparent",
                color: activeTab === tab.id ? "white" : "#475569",
                border: "none",
                borderRadius: "0.375rem",
                cursor: "pointer",
                transition: "all 0.15s ease",
              }}
              title={tab.desc}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* ================= TAB 1: DRAFT BOARD VIEW ================= */}
        {activeTab === "board" && (
          <div
            style={{ display: "flex", flexDirection: "column", gap: "2rem" }}
          >
            {/* TOP ROW: Smaller version of Decision Cards */}
            <div>
              <h4
                style={{
                  margin: "0 0 0.75rem 0",
                  fontSize: "1rem",
                  fontWeight: "bold",
                  color: "#1e293b",
                  display: "flex",
                  alignItems: "center",
                  gap: "0.5rem",
                }}
              >
                <span>🔥</span> Top Featured Player Recommendations
              </h4>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, 1fr)",
                  gap: "1rem",
                }}
              >
                {recommendations.slice(0, 3).map((rec, idx) => {
                  const p = rec.player
                  const isWatch = watchlist.includes(p.id)
                  const colors = situationColors[p.situationTag || "none"]

                  let cardLabel = "⭐ Top Value"
                  let badgeColor = "#3b82f6"
                  if (idx === 0) {
                    cardLabel = "🔥 Best Available"
                    badgeColor = "#ef4444"
                  } else if (p.position === "TE" || p.position === "RB") {
                    cardLabel = "💎 Scarcity Pick"
                    badgeColor = "#8b5cf6"
                  } else if (isWatch) {
                    cardLabel = "⭐ Watchlist Star"
                    badgeColor = "#eab308"
                  }

                  return (
                    <div
                      key={p.id}
                      style={{
                        border: "1px solid #e2e8f0",
                        borderRadius: "0.75rem",
                        overflow: "hidden",
                        backgroundColor: "white",
                        display: "flex",
                        flexDirection: "column",
                        boxShadow: "0 2px 4px rgba(0,0,0,0.02)",
                      }}
                    >
                      <div
                        style={{
                          backgroundColor: badgeColor,
                          color: "white",
                          padding: "0.375rem 0.75rem",
                          fontSize: "0.7rem",
                          fontWeight: "bold",
                          textTransform: "uppercase",
                          letterSpacing: "0.05em",
                        }}
                      >
                        {cardLabel}
                      </div>
                      <div
                        style={{
                          padding: "0.75rem 1rem",
                          flex: 1,
                          display: "flex",
                          flexDirection: "column",
                          gap: "0.5rem",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "flex-start",
                          }}
                        >
                          <div>
                            <h5
                              style={{
                                margin: 0,
                                fontSize: "0.95rem",
                                fontWeight: "bold",
                                color: "#1e293b",
                                cursor: "pointer",
                                textDecoration: "underline",
                              }}
                              onClick={() => handleEditPlayerClick(p)}
                            >
                              {p.name}
                            </h5>
                            <span
                              style={{ fontSize: "0.75rem", color: "#64748b" }}
                            >
                              {p.position} — {p.team}
                            </span>
                          </div>
                          <span
                            style={{
                              fontSize: "1.1rem",
                              fontWeight: "900",
                              color: "#1d4ed8",
                            }}
                          >
                            {rec.score}
                          </span>
                        </div>

                        {/* SoS & ADP line */}
                        <div
                          style={{
                            display: "flex",
                            gap: "0.5rem",
                            fontSize: "0.7rem",
                            color: "#475569",
                          }}
                        >
                          <span>
                            SoS: <strong>{p.sosRating}/10</strong>
                          </span>
                          <span>•</span>
                          <span>
                            ADP: <strong>{p.adp}</strong>
                          </span>
                        </div>

                        {/* Likely availability forecaster */}
                        <div
                          style={{
                            backgroundColor: "#fdf2f8",
                            borderRadius: "0.25rem",
                            padding: "0.25rem 0.5rem",
                            fontSize: "0.75rem",
                            color: "#db2777",
                          }}
                        >
                          ⏰ Likely gone by{" "}
                          <strong>Pick {rec.likelyLastPick.pick}</strong> (Round{" "}
                          {rec.likelyLastPick.round})
                        </div>

                        {/* Special Note if any */}
                        {p.situationTag && p.situationTag !== "none" && (
                          <div
                            style={{
                              fontSize: "0.7rem",
                              color: colors.text,
                              backgroundColor: colors.bg,
                              border: `1px solid ${colors.border}`,
                              borderRadius: "0.25rem",
                              padding: "0.25rem",
                            }}
                          >
                            <strong>{p.situationTag.toUpperCase()}:</strong>{" "}
                            {p.situationNotes}
                          </div>
                        )}

                        <div style={{ flex: 1 }} />
                        <div
                          style={{
                            display: "flex",
                            gap: "0.5rem",
                            borderTop: "1px solid #f1f5f9",
                            paddingTop: "0.5rem",
                          }}
                        >
                          <button
                            onClick={() => toggleWatchlist(p.id)}
                            style={{
                              flex: 1,
                              padding: "0.25rem",
                              fontSize: "0.75rem",
                              border: "1px solid #cbd5e1",
                              borderRadius: "0.25rem",
                              cursor: "pointer",
                              backgroundColor: isWatch ? "#fef08a" : "#f8fafc",
                            }}
                          >
                            {isWatch ? "★ Watchlisted" : "☆ Watchlist"}
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* LOWER ROW: The Comprehensive War Room Board (Variant A) */}
            <div>
              <h4
                style={{
                  margin: "0 0 0.75rem 0",
                  fontSize: "1rem",
                  fontWeight: "bold",
                  color: "#1e293b",
                  display: "flex",
                  alignItems: "center",
                  gap: "0.5rem",
                }}
              >
                <span>📊</span> War Room Board & Strategy Evaluator
              </h4>
              <div
                style={{
                  overflowX: "auto",
                  border: "1px solid #e2e8f0",
                  borderRadius: "0.75rem",
                  backgroundColor: "white",
                }}
              >
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    textAlign: "left",
                    fontSize: "0.85rem",
                  }}
                >
                  <thead>
                    <tr
                      style={{
                        backgroundColor: "#f8fafc",
                        borderBottom: "1px solid #e2e8f0",
                      }}
                    >
                      <th style={{ padding: "0.75rem 1rem" }}>Rank</th>
                      <th style={{ padding: "0.75rem 1rem" }}>
                        Player / Situation
                      </th>
                      <th style={{ padding: "0.75rem 1rem" }}>Pos</th>
                      <th style={{ padding: "0.75rem 1rem" }}>ADP</th>
                      <th style={{ padding: "0.75rem 1rem" }}>Score</th>
                      <th style={{ padding: "0.75rem 1rem" }}>
                        Last Pick Forecast
                      </th>
                      <th style={{ padding: "0.75rem 1rem" }}>
                        Recommendation Weighting Reason
                      </th>
                      <th
                        style={{ padding: "0.75rem 1rem", textAlign: "center" }}
                      >
                        Watch
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {recommendations.slice(0, 10).map((rec, index) => {
                      const p = rec.player
                      const isWatch = watchlist.includes(p.id)
                      const colors = situationColors[p.situationTag || "none"]

                      return (
                        <tr
                          key={p.id}
                          style={{
                            borderBottom: "1px solid #e2e8f0",
                            verticalAlign: "middle",
                            backgroundColor: isWatch
                              ? "#fef08a1a"
                              : "transparent",
                          }}
                        >
                          <td
                            style={{
                              padding: "0.75rem 1rem",
                              fontWeight: "bold",
                              color: "#64748b",
                            }}
                          >
                            #{index + 1}
                          </td>
                          <td style={{ padding: "0.75rem 1rem" }}>
                            <div
                              style={{
                                fontWeight: "bold",
                                color: "#1e293b",
                                cursor: "pointer",
                                textDecoration: "underline",
                              }}
                              onClick={() => handleEditPlayerClick(p)}
                            >
                              {p.name}
                            </div>
                            <div
                              style={{ fontSize: "0.75rem", color: "#64748b" }}
                            >
                              {p.team}
                            </div>
                            {p.situationTag && p.situationTag !== "none" && (
                              <span
                                style={{
                                  display: "inline-block",
                                  padding: "0.125rem 0.375rem",
                                  fontSize: "0.7rem",
                                  fontWeight: "600",
                                  borderRadius: "0.25rem",
                                  marginTop: "0.25rem",
                                  backgroundColor: colors.bg,
                                  color: colors.text,
                                  border: `1px solid ${colors.border}`,
                                }}
                              >
                                {p.situationTag.toUpperCase()}:{" "}
                                {p.situationNotes}
                              </span>
                            )}
                          </td>
                          <td style={{ padding: "0.75rem 1rem" }}>
                            <span
                              style={{
                                padding: "0.25rem 0.5rem",
                                borderRadius: "0.25rem",
                                fontWeight: "bold",
                                fontSize: "0.75rem",
                                backgroundColor:
                                  p.position === "WR"
                                    ? "#ffe4e6"
                                    : p.position === "RB"
                                      ? "#ecfdf5"
                                      : "#eff6ff",
                              }}
                            >
                              {p.position}
                            </span>
                          </td>
                          <td
                            style={{
                              padding: "0.75rem 1rem",
                              color: "#475569",
                            }}
                          >
                            {p.adp}
                          </td>
                          <td
                            style={{
                              padding: "0.75rem 1rem",
                              fontWeight: "bold",
                              color: "#1d4ed8",
                            }}
                          >
                            {rec.score}
                          </td>
                          <td
                            style={{
                              padding: "0.75rem 1rem",
                              color: "#b45309",
                              fontWeight: "600",
                            }}
                          >
                            Round {rec.likelyLastPick.round}{" "}
                            <span
                              style={{
                                fontSize: "0.75rem",
                                fontWeight: "normal",
                                color: "#64748b",
                              }}
                            >
                              (Pick {rec.likelyLastPick.pick})
                            </span>
                          </td>
                          <td
                            style={{
                              padding: "0.75rem 1rem",
                              color: "#475569",
                              fontSize: "0.8rem",
                              maxWidth: "300px",
                            }}
                          >
                            {rec.recommendationsReason}
                          </td>
                          <td
                            style={{
                              padding: "0.75rem 1rem",
                              textAlign: "center",
                            }}
                          >
                            <button
                              onClick={() => toggleWatchlist(p.id)}
                              style={{
                                background: "none",
                                border: "none",
                                fontSize: "1.25rem",
                                cursor: "pointer",
                              }}
                            >
                              {isWatch ? "⭐" : "☆"}
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 2: ROSTER OPTIMIZER ================= */}
        {activeTab === "optimizer" && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "1.5rem",
            }}
          >
            {/* Positional Needs Checklist */}
            <div
              style={{
                backgroundColor: "white",
                border: "1px solid #e2e8f0",
                borderRadius: "0.75rem",
                padding: "1.25rem",
              }}
            >
              <h4
                style={{
                  margin: "0 0 1rem 0",
                  fontSize: "1rem",
                  fontWeight: "bold",
                  color: "#1e293b",
                }}
              >
                Roster Gaps & Targets
              </h4>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "0.75rem",
                }}
              >
                {[
                  {
                    slot: "QB",
                    count: teamRoster.filter((p) => p.position === "QB").length,
                    required: 1,
                  },
                  {
                    slot: "RB",
                    count: teamRoster.filter((p) => p.position === "RB").length,
                    required: 2,
                  },
                  {
                    slot: "WR",
                    count: teamRoster.filter((p) => p.position === "WR").length,
                    required: 2,
                  },
                  {
                    slot: "TE",
                    count: teamRoster.filter((p) => p.position === "TE").length,
                    required: 1,
                  },
                  {
                    slot: "DST",
                    count: teamRoster.filter((p) => p.position === "DST")
                      .length,
                    required: 1,
                  },
                  {
                    slot: "K",
                    count: teamRoster.filter((p) => p.position === "K").length,
                    required: 1,
                  },
                ].map((pos) => {
                  const diff = pos.required - pos.count
                  const isFilled = diff <= 0

                  return (
                    <div
                      key={pos.slot}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        padding: "0.75rem",
                        borderRadius: "0.5rem",
                        backgroundColor: isFilled ? "#f0fdf4" : "#fef2f2",
                        border: isFilled
                          ? "1px solid #bbf7d0"
                          : "1px solid #fecaca",
                        justifyContent: "space-between",
                      }}
                    >
                      <div>
                        <strong
                          style={{
                            fontSize: "0.9rem",
                            color: isFilled ? "#16a34a" : "#b91c1c",
                          }}
                        >
                          {pos.slot} {isFilled ? "✓ Filled" : `⚠ Need ${diff}`}
                        </strong>
                        <div style={{ fontSize: "0.75rem", color: "#64748b" }}>
                          Have: {pos.count} / {pos.required} required
                        </div>
                      </div>

                      {/* Target recommendations specifically for this position */}
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: "0.25rem",
                          alignItems: "flex-end",
                        }}
                      >
                        {recommendations
                          .filter((rec) => rec.player.position === pos.slot)
                          .slice(0, 1)
                          .map((rec) => (
                            <div
                              key={rec.player.id}
                              style={{
                                display: "flex",
                                gap: "0.5rem",
                                alignItems: "center",
                              }}
                            >
                              <span
                                style={{
                                  fontSize: "0.75rem",
                                  color: "#1d4ed8",
                                  fontWeight: "bold",
                                }}
                              >
                                {rec.player.name} ({rec.score} pts)
                              </span>
                              <button
                                onClick={() => toggleWatchlist(rec.player.id)}
                                style={{
                                  background: "none",
                                  border: "none",
                                  cursor: "pointer",
                                  fontSize: "1rem",
                                }}
                              >
                                {watchlist.includes(rec.player.id) ? "⭐" : "☆"}
                              </button>
                            </div>
                          ))}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Position Specific Recommendations List */}
            <div
              style={{
                backgroundColor: "white",
                border: "1px solid #e2e8f0",
                borderRadius: "0.75rem",
                padding: "1.25rem",
              }}
            >
              <h4
                style={{
                  margin: "0 0 0.75rem 0",
                  fontSize: "1rem",
                  fontWeight: "bold",
                  color: "#1e293b",
                }}
              >
                Draft Targets by Rank
              </h4>
              <p
                style={{
                  margin: "0 0 1rem 0",
                  fontSize: "0.75rem",
                  color: "#64748b",
                }}
              >
                Your selected strategy <strong>{strategy}</strong> adjusts these
                scores instantly according to the round and rosters.
              </p>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "0.5rem",
                }}
              >
                {recommendations.slice(0, 6).map((rec) => {
                  const p = rec.player
                  const isWatch = watchlist.includes(p.id)
                  const colors = situationColors[p.situationTag || "none"]

                  return (
                    <div
                      key={p.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "0.5rem",
                        borderBottom: "1px solid #f1f5f9",
                      }}
                    >
                      <div>
                        <span
                          style={{
                            fontSize: "0.8rem",
                            fontWeight: "bold",
                            cursor: "pointer",
                            textDecoration: "underline",
                          }}
                          onClick={() => handleEditPlayerClick(p)}
                        >
                          {p.name}
                        </span>
                        <span
                          style={{
                            margin: "0 0.5rem",
                            fontSize: "0.7rem",
                            padding: "0.125rem 0.25rem",
                            backgroundColor: "#e2e8f0",
                            borderRadius: "0.25rem",
                          }}
                        >
                          {p.position}
                        </span>
                        {p.situationTag && p.situationTag !== "none" && (
                          <div
                            style={{
                              fontSize: "0.65rem",
                              color: colors.text,
                              display: "inline-block",
                            }}
                          >
                            ({p.situationNotes})
                          </div>
                        )}
                      </div>
                      <div
                        style={{
                          display: "flex",
                          gap: "0.5rem",
                          alignItems: "center",
                        }}
                      >
                        <span
                          style={{
                            fontSize: "0.8rem",
                            fontWeight: "bold",
                            color: "#10b981",
                          }}
                        >
                          {rec.score} pts
                        </span>
                        <button
                          onClick={() => toggleWatchlist(p.id)}
                          style={{
                            background: "none",
                            border: "none",
                            cursor: "pointer",
                            fontSize: "1rem",
                          }}
                        >
                          {isWatch ? "★" : "☆"}
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 3: OPPONENT ROSTERS ================= */}
        {activeTab === "opponents" && (
          <div>
            <h4
              style={{
                margin: "0 0 0.5rem 0",
                fontSize: "1rem",
                fontWeight: "bold",
                color: "#1e293b",
              }}
            >
              Opponent Rosters & Positional Counts
            </h4>
            <p
              style={{
                margin: "0 0 1.25rem 0",
                fontSize: "0.8rem",
                color: "#64748b",
              }}
            >
              Check what your competitors have drafted. Anticipate their needs
              before making your next move!
            </p>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: "1rem",
              }}
            >
              {Array.from({ length: numTeams }).map((_, idx) => {
                const id = idx + 1
                const roster = getTeamRosterList(id)
                const counts = getRosterPositions(roster.map((p) => p.id))
                const isOurTeam = id === targetTeamId

                return (
                  <div
                    key={id}
                    style={{
                      border: isOurTeam
                        ? "2px solid #38bdf8"
                        : "1px solid #e2e8f0",
                      backgroundColor: isOurTeam ? "#f0f9ff" : "white",
                      borderRadius: "0.75rem",
                      padding: "1rem",
                      display: "flex",
                      flexDirection: "column",
                      gap: "0.5rem",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        borderBottom: "1px solid #e2e8f0",
                        paddingBottom: "0.25rem",
                      }}
                    >
                      <strong
                        style={{
                          fontSize: "0.9rem",
                          color: isOurTeam ? "#0369a1" : "#1e293b",
                        }}
                      >
                        {isOurTeam ? "👤 Your Team (Team 1)" : `👥 Team ${id}`}
                      </strong>
                      <span
                        style={{
                          fontSize: "0.75rem",
                          backgroundColor: "#e2e8f0",
                          padding: "0.125rem 0.375rem",
                          borderRadius: "0.25rem",
                          fontWeight: "600",
                        }}
                      >
                        {roster.length} Picks
                      </span>
                    </div>

                    {/* Positional count breakdown row */}
                    <div
                      style={{
                        display: "flex",
                        gap: "0.35rem",
                        fontSize: "0.75rem",
                        flexWrap: "wrap",
                        color: "#475569",
                      }}
                    >
                      <span>
                        QB: <strong>{counts.QB}</strong>
                      </span>
                      <span>
                        RB: <strong>{counts.RB}</strong>
                      </span>
                      <span>
                        WR: <strong>{counts.WR}</strong>
                      </span>
                      <span>
                        TE: <strong>{counts.TE}</strong>
                      </span>
                      <span>
                        D: <strong>{counts.DST}</strong>
                      </span>
                      <span>
                        K: <strong>{counts.K}</strong>
                      </span>
                    </div>

                    {/* Drafted players list */}
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "0.25rem",
                        fontSize: "0.75rem",
                        marginTop: "0.25rem",
                        borderTop: "1px dashed #cbd5e1",
                        paddingTop: "0.5rem",
                        maxHeight: "100px",
                        overflowY: "auto",
                      }}
                    >
                      {roster.length === 0 ? (
                        <span style={{ color: "#94a3b8", fontStyle: "italic" }}>
                          No picks yet
                        </span>
                      ) : (
                        roster.map((player) => (
                          <div
                            key={player.id}
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                            }}
                          >
                            <span>
                              <strong>{player.position}</strong> {player.name}
                            </span>
                            <span style={{ color: "#64748b" }}>
                              {player.team}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
