import s from "./style.module.css"
import { DraftState } from "../../../data/draft-state"

interface DraftStreamProps {
  data: DraftState
  isLoading: boolean
}

export function DraftStream({ data, isLoading }: DraftStreamProps) {
  const currentPickNum = data.currentPick?.overallPick ?? 1

  const recentPicks = data.recentPicks || []
  const pastPicks = recentPicks.slice(-2)

  return (
    <div className={s.container}>
      <div className={s.headerRow}>
        <h3 className={s.title}>Draft Stream</h3>
        <div className={`${s.status} ${isLoading ? s.active : ""}`}>
          <div className={s.spinner}></div>
          <span>● Live</span>
        </div>
      </div>
      <div className={s.pickList}>
        {/* Past Picks */}
        {pastPicks.map((pick) => (
          <div key={pick.overallPick} className={s.pick}>
            <span className={s.pickLabel}>Pick {pick.overallPick}:</span>
            {data.teams?.[pick.teamId] || "Team"} selected player{" "}
            {pick.playerId}
          </div>
        ))}

        {/* Current Pick */}
        <div className={`${s.pick} ${s.currentPick}`}>
          <span className={s.pickLabel}>Pick {currentPickNum} (NOW):</span>
          {data.teams?.[data.currentPick?.teamId] || "On the clock"}
        </div>

        {/* Future Mock Picks */}
        {[1, 2, 3].map((i) => (
          <div key={`future-${i}`} className={s.pick} style={{ opacity: 0.6 }}>
            <span className={s.pickLabel}>Pick {currentPickNum + i}:</span>
            Upcoming
          </div>
        ))}
      </div>
    </div>
  )
}
