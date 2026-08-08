import { DraftState } from "../_data/draft-state"

interface DraftDashboardProps {
  data: DraftState
}

export function DraftDashboard({ data }: DraftDashboardProps) {
  if (!data.currentPick) return <div>No draft data available.</div>

  return (
    <div className="p-4">
      <h2 className="text-xl font-bold mb-4">
        Draft Status: {data.status || "unknown"}
      </h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="border p-4 rounded">
          <h3 className="font-semibold">Current Pick</h3>
          <p>Overall: {data.currentPick?.overallPick ?? "N/A"}</p>
          <p>
            Team:{" "}
            {data.teams?.[data.currentPick?.teamId] ||
              data.currentPick?.teamId ||
              "N/A"}
          </p>
        </div>
        <div className="border p-4 rounded">
          <h3 className="font-semibold">Recent Picks</h3>
          <ul className="text-sm">
            {data.recentPicks?.slice(0, 5).map((pick, i) => (
              <li key={i}>
                Pick {pick.overallPick}:{" "}
                {data.teams?.[pick.teamId] || pick.teamId}
              </li>
            )) ?? <li>No recent picks.</li>}
          </ul>
        </div>
      </div>
    </div>
  )
}
