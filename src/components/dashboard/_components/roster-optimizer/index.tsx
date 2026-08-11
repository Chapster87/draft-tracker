import {
  Player,
  RosterSlotCounts,
  resolveRosterSlots,
  StrategyKey,
} from "../../../../data/recommendation-engine"
import { PlayerRecommendation } from "../../_hooks/use-dashboard-state"
import { SITUATION_COLORS } from "../../_static/situation-colors"
import s from "./style.module.css"

const PURE_SLOTS = ["QB", "RB", "WR", "TE", "DST", "K"] as const
const FLEX_ELIGIBLE = new Set(["RB", "WR", "TE"])

function buildGapRows(
  teamRoster: Player[],
  slots: RosterSlotCounts
): { slot: string; have: number; required: number }[] {
  const counts: Record<string, number> = {
    QB: 0,
    RB: 0,
    WR: 0,
    TE: 0,
    DST: 0,
    K: 0,
  }
  for (const p of teamRoster) {
    counts[p.position] = (counts[p.position] || 0) + 1
  }

  const pureHave: Record<string, number> = {}
  let flexPool = 0
  for (const pos of PURE_SLOTS) {
    const have = counts[pos] || 0
    const req = slots[pos] || 0
    pureHave[pos] = Math.min(have, req)
    if (FLEX_ELIGIBLE.has(pos)) {
      flexPool += Math.max(0, have - req)
    }
  }

  const flexHave = Math.min(flexPool, slots.FLEX || 0)
  const starterFilled =
    PURE_SLOTS.reduce((sum, pos) => sum + pureHave[pos], 0) + flexHave
  const benchHave = Math.max(0, teamRoster.length - starterFilled)

  const rows: { slot: string; have: number; required: number }[] =
    PURE_SLOTS.filter((pos) => (slots[pos] || 0) > 0).map((pos) => ({
      slot: pos,
      have: pureHave[pos],
      required: slots[pos],
    }))

  if ((slots.FLEX || 0) > 0) {
    rows.push({ slot: "FLEX", have: flexHave, required: slots.FLEX })
  }
  if ((slots.BENCH || 0) > 0) {
    rows.push({
      slot: "BENCH",
      have: Math.min(benchHave, slots.BENCH),
      required: slots.BENCH,
    })
  }
  return rows
}

export interface RosterOptimizerProps {
  teamRoster: Player[]
  recommendations: PlayerRecommendation[]
  watchlist: number[]
  strategy: StrategyKey
  onEditPlayer: (player: Player) => void
  onToggleWatchlist: (id: number) => void
  rosterSlots?: RosterSlotCounts
}

export function RosterOptimizer({
  teamRoster,
  recommendations,
  watchlist,
  strategy,
  onEditPlayer,
  onToggleWatchlist,
  rosterSlots,
}: RosterOptimizerProps) {
  const slots = resolveRosterSlots(rosterSlots)
  const gapRows = buildGapRows(teamRoster, slots)

  return (
    <div className={s.root}>
      <div className={s.panel}>
        <h4 className={s.title}>Roster Gaps & Targets</h4>
        <div className={s.gaps}>
          {gapRows.map((pos) => {
            const diff = pos.required - pos.have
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
                    Have: {pos.have} / {pos.required} required
                  </div>
                </div>

                <div className={s.targetCol}>
                  {recommendations
                    .filter((rec) =>
                      pos.slot === "FLEX"
                        ? FLEX_ELIGIBLE.has(rec.player.position)
                        : pos.slot === "BENCH"
                          ? true
                          : rec.player.position === pos.slot
                    )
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
