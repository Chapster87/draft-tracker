"use client"

import { useDashboardState } from "./_hooks/use-dashboard-state"
import { Sidebar } from "./_components/sidebar"
import { DashboardTabs } from "./_components/dashboard-tabs"
import { FeaturedRecommendations } from "./_components/featured-recommendations"
import { WarRoomBoard } from "./_components/war-room-board"
import { CheatSheet } from "./_components/cheat-sheet"
import { RosterOptimizer } from "./_components/roster-optimizer"
import { OpponentSnap } from "./_components/opponent-snap"
import { LeagueHub } from "./_components/league-hub"
import { PredictionsPanel } from "./_components/predictions-panel"
import s from "./style.module.css"

export function Dashboard() {
  const state = useDashboardState()

  const sourceBadge = (() => {
    switch (state.playersLoadState) {
      case "live":
        return {
          className: s.sourceBadgeLive,
          text: `Live ESPN players · ${state.playerPool.length} in pool`,
        }
      case "loading":
        return {
          className: s.sourceBadgeLoading,
          text: "Loading ESPN player pool…",
        }
      case "error":
        return {
          className: s.sourceBadgeError,
          text: "Could not load ESPN players — check auth/session",
        }
      case "empty":
      default:
        return {
          className: s.sourceBadgeEmpty,
          text: "No ESPN player data found",
        }
    }
  })()

  const hasPlayers =
    state.playersLoadState === "live" && state.playerPool.length > 0

  return (
    <div className={s.root}>
      <div className={sourceBadge.className} role="status">
        {sourceBadge.text}
      </div>
      <div className={s.layout}>
        <Sidebar
          targetTeamId={state.targetTeamId}
          defaultTeamId={state.defaultTeamId}
          leagueTeams={state.leagueTeams}
          onSeatChange={state.setTargetTeamId}
          strategy={state.strategy}
          onStrategyChange={(next) =>
            state.updatePreference({ strategy: next })
          }
          playerName={state.selectedPlayerName}
          editTag={state.editTag}
          editNotes={state.editNotes}
          onTagChange={state.setEditTag}
          onNotesChange={state.setEditNotes}
          onSaveSituation={state.saveCustomSituation}
          onCancelSituation={state.clearSelectedPlayer}
          teamRoster={state.teamRoster}
        />

        <div className={s.main}>
          <DashboardTabs
            activeTab={state.activeTab}
            onTabChange={state.setActiveTab}
          />

          {state.activeTab === "hub" ? (
            <LeagueHub
              leagueName={state.leagueName}
              teams={state.leagueTeams}
              settings={state.settingsSnapshot}
              targetTeamId={state.targetTeamId}
              defaultTeamId={state.defaultTeamId}
              players={Object.fromEntries(
                state.playerPool.map((p) => [
                  p.id,
                  { name: p.name, position: p.position, team: p.team },
                ])
              )}
            />
          ) : !hasPlayers ? (
            <div className={s.playersUnavailable}>
              {state.playersLoadState === "loading"
                ? "Fetching live player pool from ESPN…"
                : state.playersLoadState === "error"
                  ? "Player data unavailable. Recommendations are paused until ESPN responds."
                  : "No player data returned from ESPN."}
            </div>
          ) : (
            <>
              {state.activeTab === "board" && (
                <div className={s.board}>
                  <FeaturedRecommendations
                    recommendations={state.recommendations}
                    watchlist={state.watchlist}
                    onEditPlayer={state.handleEditPlayerClick}
                    onToggleWatchlist={state.toggleWatchlist}
                  />
                  <WarRoomBoard
                    recommendations={state.recommendations}
                    watchlist={state.watchlist}
                    onEditPlayer={state.handleEditPlayerClick}
                    onToggleWatchlist={state.toggleWatchlist}
                    youCentricBias={state.youCentricBias}
                  />
                </div>
              )}

              {state.activeTab === "cheatSheet" && (
                <CheatSheet
                  players={state.playerPool}
                  draftedIds={state.draftedIds}
                  onEditPlayer={state.handleEditPlayerClick}
                />
              )}

              {state.activeTab === "optimizer" && (
                <RosterOptimizer
                  teamRoster={state.teamRoster}
                  recommendations={state.recommendations}
                  watchlist={state.watchlist}
                  strategy={state.strategy}
                  onEditPlayer={state.handleEditPlayerClick}
                  onToggleWatchlist={state.toggleWatchlist}
                  rosterSlots={state.settingsSnapshot?.rosterSlots}
                />
              )}

              {state.activeTab === "opponents" && (
                <OpponentSnap
                  numTeams={state.numTeams}
                  targetTeamId={state.targetTeamId}
                  teams={state.teams}
                  getTeamRosterList={state.getTeamRosterList}
                />
              )}

              {state.activeTab === "predictions" && (
                <PredictionsPanel
                  inputs={{
                    teams: state.teams,
                    leagueTeams: state.leagueTeams,
                    settingsSnapshot: state.settingsSnapshot,
                    playerPool: state.playerPool,
                    draftedPicks: state.draftedPicks,
                    profilesByManagerId: state.profilesByManagerId,
                    habitWeight: state.habitWeight,
                  }}
                  targetTeamId={state.targetTeamId}
                  habitWeight={state.habitWeight}
                  onHabitWeightChange={state.updateHabitWeight}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
