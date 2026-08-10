import { Player, StrategyKey } from "../../../../data/recommendation-engine"
import { PlayerRecommendation } from "../../_hooks/use-dashboard-state"
import { SITUATION_COLORS } from "../../_static/situation-colors"
import s from "./style.module.css"

const POSITION_REQUIREMENTS = [
  { slot: "QB", required: 1 },
  { slot: "RB", required: 2 },
  { slot: "WR", required: 2 },
  { slot: "TE", required: 1 },
  { slot: "DST", required: 1 },
  { slot: "K", required: 1 },
] as const

export interface RosterOptimizerProps {
  teamRoster: Player[]
  recommendations: PlayerRecommendation[]
  watchlist: number[]
  strategy: StrategyKey
  onEditPlayer: (player: Player) => void
  onToggleWatchlist: (id: number) => void
}

export function RosterOptimizer({
  teamRoster,
  recommendations,
  watchlist,
  strategy,
  onEditPlayer,
  onToggleWatchlist,
}: RosterOptimizerProps) {
  return (
    <div className={s.root}>
      <div className={s.panel}>
        <h4 className={s.title}>Roster Gaps & Targets</h4>
        <div className={s.gaps}>
          {POSITION_REQUIREMENTS.map((pos) => {
            const count = teamRoster.filter((p) => p.position === pos.slot)
              .length
            const diff = pos.required - count
            const isFilled = diff <= 0

            return (
              <div
                key={pos.slot}
                className={isFilled ? s.gapFilled : s.gapOpen}
              >
                <div>
                  <strong className={isFilled ? s.filledText : s.openText}>
                    {pos.slot} {isFilled ? "✓ Filled" : `⚠ Need ${diff}`}
                  </strong>
                  <div className={s.have}>
                    Have: {count} / {pos.required} required
                  </div>
                </div>

                <div className={s.targetCol}>
                  {recommendations
                    .filter((rec) => rec.player.position === pos.slot)
                    .slice(0, 1)
                    .map((rec) => (
                      <div key={rec.player.id} className={s.targetRow}>
                        <span className={s.targetName}>
                          {rec.player.name} ({rec.score} pts)
                        </span>
                        <button
                          type="button"
                          className={s.iconButton}
                          onClick={() => onToggleWatchlist(rec.player.id)}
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

      <div className={s.panel}>
        <h4 className={s.title}>Draft Targets by Rank</h4>
        <p className={s.blurb}>
          Your selected strategy <strong>{strategy}</strong> adjusts these
          scores instantly according to the round and rosters.
        </p>

        <div className={s.targets}>
          {recommendations.slice(0, 6).map((rec) => {
            const p = rec.player
            const isWatch = watchlist.includes(p.id)
            const colors = SITUATION_COLORS[p.situationTag || "none"]

            return (
              <div key={p.id} className={s.targetItem}>
                <div>
                  <span
                    className={s.playerLink}
                    onClick={() => onEditPlayer(p)}
                  >
                    {p.name}
                  </span>
                  <span className={s.posChip}>{p.position}</span>
                  {p.situationTag && p.situationTag !== "none" && (
                    <div
                      className={s.situationNote}
                      style={{ color: colors.text }}
                    >
                      ({p.situationNotes})
                    </div>
                  )}
                </div>
                <div className={s.targetMeta}>
                  <span className={s.pts}>{rec.score} pts</span>
                  <button
                    type="button"
                    className={s.iconButton}
                    onClick={() => onToggleWatchlist(p.id)}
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
  )
}
