import s from "./style.module.css"

export interface DraftSimulatorProps {
  currentRound: number
  currentOverallPick: number
  activeTeamId: number
  targetTeamId: number
  isDraftComplete: boolean
  onAutoDraft: () => void
  onReset: () => void
}

export function DraftSimulator({
  currentRound,
  currentOverallPick,
  activeTeamId,
  targetTeamId,
  isDraftComplete,
  onAutoDraft,
  onReset,
}: DraftSimulatorProps) {
  const isOurTurn = activeTeamId === targetTeamId

  return (
    <div className={s.root}>
      <h3 className={s.title}>
        <span>⚡</span> Draft Simulator
      </h3>

      <div className={s.meta}>
        <div className={s.row}>
          <span className={s.label}>Round/Pick:</span>
          <span className={s.value}>
            Round {currentRound} (Pick {currentOverallPick})
          </span>
        </div>

        <div className={s.row}>
          <span className={s.label}>Active Team:</span>
          <span className={isOurTurn ? s.activeOurs : s.activeOther}>
            {isOurTurn ? "👉 YOUR TEAM" : `Team ${activeTeamId}`}
          </span>
        </div>

        <div className={s.actions}>
          <button
            type="button"
            className={s.primaryButton}
            onClick={onAutoDraft}
            disabled={isDraftComplete}
          >
            CPU Draft Pick
          </button>
          <button type="button" className={s.secondaryButton} onClick={onReset}>
            Reset
          </button>
        </div>
      </div>
    </div>
  )
}
