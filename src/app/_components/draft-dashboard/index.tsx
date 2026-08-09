import s from "./style.module.css"
import { DraftState } from "../../_data/draft-state"

interface DraftDashboardProps {
  data: DraftState
}

export function DraftDashboard({ data }: DraftDashboardProps) {
  if (!data.currentPick) return null;

  return (
    <div className={s.dashboard}>
      <h2 className={s.title}>
        Draft Status: {data.status === 'success' ? 'Active' : data.status}
      </h2>
      <div className={s.grid}>
        <div className={s.card}>
          <h3 className={s.cardTitle}>Current Pick</h3>
          <p className={s.text}>Overall: {data.currentPick?.overallPick ?? "N/A"}</p>
          <p className={s.text}>
            Team: {data.teams?.[data.currentPick?.teamId] || data.currentPick?.teamId || "N/A"}
          </p>
        </div>
        <div className={s.card}>
          <h3 className={s.cardTitle}>Recent Picks</h3>
          <ul className={s.text} style={{ listStyle: "none", padding: 0 }}>
            {data.recentPicks?.slice(0, 5).map((pick, i) => (
              <li key={i}>
                Pick {pick.overallPick}: {data.teams?.[pick.teamId] || pick.teamId}
              </li>
            )) ?? <li>No recent picks.</li>}
          </ul>
        </div>
      </div>
    </div>
  )
}
