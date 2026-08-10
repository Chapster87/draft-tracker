import { Player, StrategyKey } from "../../../../data/recommendation-engine"
import { DraftSimulator } from "../draft-simulator"
import { StrategyConfig } from "../strategy-config"
import { LeagueScoring } from "../league-scoring"
import { SituationEditor } from "../situation-editor"
import { TeamRoster } from "../team-roster"
import s from "./style.module.css"

export interface SidebarProps {
  currentRound: number
  currentOverallPick: number
  activeTeamId: number
  targetTeamId: number
  isDraftComplete: boolean
  onAutoDraft: () => void
  onReset: () => void
  strategy: StrategyKey
  onStrategyChange: (strategy: StrategyKey) => void
  isPpr: boolean
  receptionPoints: number
  numTeams: number
  onLeagueChange: (fields: {
    isPpr?: boolean
    receptionPoints?: number
    numTeams?: number
  }) => void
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
  isDraftComplete,
  onAutoDraft,
  onReset,
  strategy,
  onStrategyChange,
  isPpr,
  receptionPoints,
  numTeams,
  onLeagueChange,
  playerName,
  editTag,
  editNotes,
  onTagChange,
  onNotesChange,
  onSaveSituation,
  onCancelSituation,
  teamRoster,
}: SidebarProps) {
  return (
    <aside className={s.root}>
      <DraftSimulator
        currentRound={currentRound}
        currentOverallPick={currentOverallPick}
        activeTeamId={activeTeamId}
        targetTeamId={targetTeamId}
        isDraftComplete={isDraftComplete}
        onAutoDraft={onAutoDraft}
        onReset={onReset}
      />
      <StrategyConfig
        strategy={strategy}
        onStrategyChange={onStrategyChange}
      />
      <LeagueScoring
        isPpr={isPpr}
        receptionPoints={receptionPoints}
        numTeams={numTeams}
        onChange={onLeagueChange}
      />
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
