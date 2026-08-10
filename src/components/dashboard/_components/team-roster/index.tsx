import { Player } from "../../../../data/recommendation-engine"
import s from "./style.module.css"

export interface TeamRosterProps {
  roster: Player[]
}

export function TeamRoster({ roster }: TeamRosterProps) {
  return (
    <div className={s.root}>
      <h4 className={s.title}>Your Roster ({roster.length})</h4>
      {roster.length === 0 ? (
        <p className={s.empty}>Roster empty. Trigger draft picks to fill!</p>
      ) : (
        <div className={s.list}>
          {roster.map((player) => (
            <div key={player.id} className={s.row}>
              <span className={s.name}>
                [{player.position}] {player.name}
              </span>
              <span className={s.team}>{player.team}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
