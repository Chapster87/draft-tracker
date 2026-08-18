import { Player } from "../../../../data/recommendation-engine"
import { PlayerRecommendation } from "../../_hooks/use-dashboard-state"
import type { YouCentricBiasResult } from "../../../../data/recommendation-bias"
import { SITUATION_COLORS } from "../../_static/situation-colors"
import s from "./style.module.css"

export interface WarRoomBoardProps {
  recommendations: PlayerRecommendation[]
  watchlist: number[]
  onEditPlayer: (player: Player) => void
  onToggleWatchlist: (id: number) => void
  /** Optional you-centric bias (threat chips for opponents ahead). */
  youCentricBias: YouCentricBiasResult | null
}

function positionClass(position: string): string {
  if (position === "WR") return s.posWr
  if (position === "RB") return s.posRb
  return s.posDefault
}

export function WarRoomBoard({
  recommendations,
  watchlist,
  onEditPlayer,
  onToggleWatchlist,
  youCentricBias,
}: WarRoomBoardProps) {
  const threatChips = youCentricBias?.opponentsAhead.slice(0, 2) ?? []

  return (
    <div>
      <h4 className={s.heading}>
        <span>📊</span> War Room Board & Strategy Evaluator
      </h4>
      {threatChips.length > 0 ? (
        <div className={s.chipRow}>
          <span className={s.chipLabel}>Upcoming threats</span>
          {threatChips.map((opp) => (
            <span key={`${opp.teamId}-${opp.pickNumber}`} className={s.chip}>
              {opp.displayName ?? `Team ${opp.teamId}`} · pick {opp.pickNumber}
              {opp.likelyPositions.length > 0
                ? ` · likely ${opp.likelyPositions.join("/")}`
                : ""}
            </span>
          ))}
        </div>
      ) : null}
      <div className={s.tableWrap}>
        <table className={s.table}>
          <thead>
            <tr className={s.headRow}>
              <th className={s.th}>Rank</th>
              <th className={s.th}>Player / Situation</th>
              <th className={s.th}>Pos</th>
              <th className={s.th}>ADP</th>
              <th className={s.th}>Score</th>
              <th className={s.th}>Last Pick Forecast</th>
              <th className={s.th}>Recommendation Weighting Reason</th>
              <th className={`${s.th} ${s.thCenter}`}>Watch</th>
            </tr>
          </thead>
          <tbody>
            {recommendations.slice(0, 10).map((rec, index) => {
              const p = rec.player
              const isWatch = watchlist.includes(p.id)
              const colors = SITUATION_COLORS[p.situationTag || "none"]

              return (
                <tr key={p.id} className={isWatch ? s.rowWatch : s.row}>
                  <td className={s.rank}>#{index + 1}</td>
                  <td className={s.td}>
                    <div
                      className={s.playerName}
                      onClick={() => onEditPlayer(p)}
                    >
                      {p.name}
                    </div>
                    <div className={s.team}>{p.team}</div>
                    {p.situationTag && p.situationTag !== "none" && (
                      <span
                        className={s.situationBadge}
                        style={{
                          backgroundColor: colors.bg,
                          color: colors.text,
                          borderColor: colors.border,
                        }}
                      >
                        {p.situationTag.toUpperCase()}: {p.situationNotes}
                      </span>
                    )}
                  </td>
                  <td className={s.td}>
                    <span className={`${s.pos} ${positionClass(p.position)}`}>
                      {p.position}
                    </span>
                  </td>
                  <td className={s.adp}>{p.adp}</td>
                  <td className={s.score}>{rec.score}</td>
                  <td className={s.forecast}>
                    Round {rec.likelyLastPick.round}{" "}
                    <span className={s.forecastPick}>
                      (Pick {rec.likelyLastPick.pick})
                    </span>
                  </td>
                  <td className={s.reason}>{rec.recommendationsReason}</td>
                  <td className={s.watchCell}>
                    <button
                      type="button"
                      className={s.watchButton}
                      onClick={() => onToggleWatchlist(p.id)}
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
  )
}
