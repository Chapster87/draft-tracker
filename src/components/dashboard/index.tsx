"use client"

import { MOCK_PLAYERS } from "../../data/recommendation-engine"
import { useDashboardState } from "./_hooks/use-dashboard-state"
import { Sidebar } from "./_components/sidebar"
import { DashboardTabs } from "./_components/dashboard-tabs"
import { FeaturedRecommendations } from "./_components/featured-recommendations"
import { WarRoomBoard } from "./_components/war-room-board"
import { RosterOptimizer } from "./_components/roster-optimizer"
import { OpponentRosters } from "./_components/opponent-rosters"
import s from "./style.module.css"

export function Dashboard() {
  const state = useDashboardState()

  return (
    <div className={s.root}>
      <div className={s.layout}>
        <Sidebar
          currentRound={state.currentRound}
          currentOverallPick={state.currentOverallPick}
          activeTeamId={state.activeTeamId}
          targetTeamId={state.targetTeamId}
          isDraftComplete={state.draftedIds.length >= MOCK_PLAYERS.length}
          onAutoDraft={state.autoDraftNext}
          onReset={state.resetDraft}
          strategy={state.strategy}
          onStrategyChange={(next) =>
            state.updatePreference({ strategy: next })
          }
          isPpr={state.isPpr}
          receptionPoints={state.receptionPoints}
          numTeams={state.numTeams}
          onLeagueChange={(fields) => state.updatePreference(fields)}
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
              />
            </div>
          )}

          {state.activeTab === "optimizer" && (
            <RosterOptimizer
              teamRoster={state.teamRoster}
              recommendations={state.recommendations}
              watchlist={state.watchlist}
              strategy={state.strategy}
              onEditPlayer={state.handleEditPlayerClick}
              onToggleWatchlist={state.toggleWatchlist}
            />
          )}

          {state.activeTab === "opponents" && (
            <OpponentRosters
              numTeams={state.numTeams}
              targetTeamId={state.targetTeamId}
              getTeamRosterList={state.getTeamRosterList}
            />
          )}
        </div>
      </div>
    </div>
  )
}
