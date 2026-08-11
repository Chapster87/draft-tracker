import { Player } from "../../../../data/recommendation-engine"
import s from "./style.module.css"

export interface OpponentSnapProps {
  numTeams: number
  targetTeamId: number
  teams: Record<number, string>
  getTeamRosterList: (teamId: number) => Player[]
}

export function OpponentSnap({
  numTeams,
  targetTeamId,
  teams,
  getTeamRosterList,
}: OpponentSnapProps) {
  const teamIds =
    Object.keys(teams).length > 0
      ? Object.keys(teams)
          .map(Number)
          .sort((a, b) => a - b)
      : Array.from({ length: numTeams }, (_, idx) => idx + 1)

  return (
    <div>
      <h4 className={s.heading}>Opponent Snap</h4>
      <p className={s.blurb}>
        Check what your competitors have drafted. Anticipate their needs before
        making your next move!
      </p>

      <div className={s.grid}>
        {teamIds.map((id) => {
          const roster = getTeamRosterList(id)
          const counts = {
            QB: 0,
            RB: 0,
            WR: 0,
            TE: 0,
            DST: 0,
            K: 0,
          }
          roster.forEach((p) => {
            counts[p.position]++
          })
          const isOurTeam = id === targetTeamId
          const teamName = teams[id] || `Team ${id}`

          return (
            <div key={id} className={isOurTeam ? s.cardOurs : s.card}>
              <div className={s.cardHeader}>
                <strong className={isOurTeam ? s.nameOurs : s.name}>
                  {isOurTeam ? `👤 ${teamName} (you)` : `👥 ${teamName}`}
                </strong>
                <span className={s.pickCount}>{roster.length} Picks</span>
              </div>

              <div className={s.counts}>
                <span>
                  QB: <strong>{counts.QB}</strong>
                </span>
                <span>
                  RB: <strong>{counts.RB}</strong>
                </span>
                <span>
                  WR: <strong>{counts.WR}</strong>
                </span>
                <span>
                  TE: <strong>{counts.TE}</strong>
                </span>
                <span>
                  D: <strong>{counts.DST}</strong>
                </span>
                <span>
                  K: <strong>{counts.K}</strong>
                </span>
              </div>

              <div className={s.players}>
                {roster.length === 0 ? (
                  <span className={s.empty}>No picks yet</span>
                ) : (
                  roster.map((player) => (
                    <div key={player.id} className={s.playerRow}>
                      <span>
                        <strong>{player.position}</strong> {player.name}
                      </span>
                      <span className={s.team}>{player.team}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
