import type { LeagueTeam } from "../../../../data/draft-state"
import { Player, StrategyKey } from "../../../../data/recommendation-engine"
import { DraftSimulator } from "../draft-simulator"
import { StrategyConfig } from "../strategy-config"
import { SituationEditor } from "../situation-editor"
import { TeamRoster } from "../team-roster"
import s from "./style.module.css"

export interface SidebarProps {
  currentRound: number
  currentOverallPick: number
  activeTeamId: number
  targetTeamId: number
  defaultTeamId: number
  leagueTeams: LeagueTeam[]
  onSeatChange: (teamId: number) => void
  isDraftComplete: boolean
  onAutoDraft: () => void
  onReset: () => void
  strategy: StrategyKey
  onStrategyChange: (strategy: StrategyKey) => void
  playerName: string | null
  editTag: Player["situationTag"]
  editNotes: string
  onTagChange: (tag: Player["situationTag"]) => void
  onNotesChange: (notes: string) => void
  onSaveSituation: () => void
  onCancelSituation: () => void
  teamRoster: Player[]
}

export function Sidebar({
  currentRound,
  currentOverallPick,
  activeTeamId,
  targetTeamId,
  defaultTeamId,
  leagueTeams,
  onSeatChange,
  isDraftComplete,
  onAutoDraft,
  onReset,
  strategy,
  onStrategyChange,
  playerName,
  editTag,
  editNotes,
  onTagChange,
  onNotesChange,
  onSaveSituation,
  onCancelSituation,
  teamRoster,
}: SidebarProps) {
  const seatOptions = leagueTeams
    .slice()
    .sort((a, b) => a.draftSlot - b.draftSlot)

  return (
    <aside className={s.root}>
      <div className={s.seatBlock}>
        <label className={s.seatLabel}>
          <span className={s.seatLabelText}>Viewing as</span>
          <select
            className={s.seatSelect}
            value={targetTeamId}
            onChange={(e) => onSeatChange(Number(e.target.value))}
            disabled={seatOptions.length === 0}
          >
            {seatOptions.length === 0 ? (
              <option value={targetTeamId}>Team {targetTeamId}</option>
            ) : (
              seatOptions.map((t) => (
                <option key={t.id} value={t.id}>
                  Slot {t.draftSlot} — {t.name}
                  {t.ownerName ? ` · ${t.ownerName}` : ""}
                </option>
              ))
            )}
          </select>
        </label>
        <p className={s.seatHint}>
          {targetTeamId === defaultTeamId
            ? `Default seat ${defaultTeamId} (TEAM_ID)`
            : `Override · default is ${defaultTeamId}`}
          {" · "}drives Hub, Opponent Snap, recommendations
        </p>
      </div>
      <DraftSimulator
        currentRound={currentRound}
        currentOverallPick={currentOverallPick}
        activeTeamId={activeTeamId}
        targetTeamId={targetTeamId}
        isDraftComplete={isDraftComplete}
        onAutoDraft={onAutoDraft}
        onReset={onReset}
      />
      <StrategyConfig strategy={strategy} onStrategyChange={onStrategyChange} />
      <SituationEditor
        playerName={playerName}
        editTag={editTag}
        editNotes={editNotes}
        onTagChange={onTagChange}
        onNotesChange={onNotesChange}
        onSave={onSaveSituation}
        onCancel={onCancelSituation}
      />
      <TeamRoster roster={teamRoster} />
    </aside>
  )
}
