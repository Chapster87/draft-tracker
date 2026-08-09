import s from "./style.module.css"
import { DraftState } from "../../data/draft-state"

interface DraftLogProps {
  data: DraftState
}

export function DraftLog({ data }: DraftLogProps) {
  return (
    <div className={s.container}>
      {data.recentPicks?.length > 0 ? (
        data.recentPicks.map((pick, i) => (
          <div key={i} className={s.logEntry}>
            Pick {pick.overallPick}:{" "}
            {data.teams?.[pick.teamId] || `Team ${pick.teamId}`} selected Player
            ID {pick.playerId}
          </div>
        ))
      ) : (
        <div className={s.logEntry}>No picks made yet.</div>
      )}
    </div>
  )
}
