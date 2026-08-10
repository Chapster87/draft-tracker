import { Player } from "../../../../data/recommendation-engine"
import { PlayerRecommendation } from "../../_hooks/use-dashboard-state"
import { SITUATION_COLORS } from "../../_static/situation-colors"
import s from "./style.module.css"

export interface FeaturedRecommendationsProps {
  recommendations: PlayerRecommendation[]
  watchlist: number[]
  onEditPlayer: (player: Player) => void
  onToggleWatchlist: (id: number) => void
}

function getCardMeta(
  idx: number,
  position: string,
  isWatch: boolean
): { label: string; badgeClass: string } {
  if (idx === 0) {
    return { label: "🔥 Best Available", badgeClass: s.badgeBest }
  }
  if (position === "TE" || position === "RB") {
    return { label: "💎 Scarcity Pick", badgeClass: s.badgeScarcity }
  }
  if (isWatch) {
    return { label: "⭐ Watchlist Star", badgeClass: s.badgeWatch }
  }
  return { label: "⭐ Top Value", badgeClass: s.badgeValue }
}

export function FeaturedRecommendations({
  recommendations,
  watchlist,
  onEditPlayer,
  onToggleWatchlist,
}: FeaturedRecommendationsProps) {
  return (
    <div>
      <h4 className={s.heading}>
        <span>🔥</span> Top Featured Player Recommendations
      </h4>
      <div className={s.grid}>
        {recommendations.slice(0, 3).map((rec, idx) => {
          const p = rec.player
          const isWatch = watchlist.includes(p.id)
          const colors = SITUATION_COLORS[p.situationTag || "none"]
          const { label, badgeClass } = getCardMeta(idx, p.position, isWatch)

          return (
            <div key={p.id} className={s.card}>
              <div className={`${s.badge} ${badgeClass}`}>{label}</div>
              <div className={s.body}>
                <div className={s.headerRow}>
                  <div>
                    <h5
                      className={s.playerName}
                      onClick={() => onEditPlayer(p)}
                    >
                      {p.name}
                    </h5>
                    <span className={s.meta}>
                      {p.position} — {p.team}
                    </span>
                  </div>
                  <span className={s.score}>{rec.score}</span>
                </div>

                <div className={s.stats}>
                  <span>
                    SoS: <strong>{p.sosRating}/10</strong>
                  </span>
                  <span>•</span>
                  <span>
                    ADP: <strong>{p.adp}</strong>
                  </span>
                </div>

                <div className={s.forecast}>
                  ⏰ Likely gone by{" "}
                  <strong>Pick {rec.likelyLastPick.pick}</strong> (Round{" "}
                  {rec.likelyLastPick.round})
                </div>

                {p.situationTag && p.situationTag !== "none" && (
                  <div
                    className={s.situation}
                    style={{
                      color: colors.text,
                      backgroundColor: colors.bg,
                      borderColor: colors.border,
                    }}
                  >
                    <strong>{p.situationTag.toUpperCase()}:</strong>{" "}
                    {p.situationNotes}
                  </div>
                )}

                <div className={s.spacer} />
                <div className={s.actions}>
                  <button
                    type="button"
                    className={isWatch ? s.watchActive : s.watchButton}
                    onClick={() => onToggleWatchlist(p.id)}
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
  )
}
