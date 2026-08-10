import { Player } from "../../../../data/recommendation-engine"
import s from "./style.module.css"

export interface CheatSheetProps {
  players: Player[]
  draftedIds: number[]
  onEditPlayer?: (player: Player) => void
}

type SheetRow = {
  overallRank: number
  posRank: number
  player: Player
  drafted: boolean
}

export function CheatSheet({
  players,
  draftedIds,
  onEditPlayer,
}: CheatSheetProps) {
  const draftedSet = new Set(draftedIds)

  const posCounters: Record<string, number> = {
    QB: 0,
    RB: 0,
    WR: 0,
    TE: 0,
    DST: 0,
    K: 0,
  }

  const rows: SheetRow[] = [...players]
    .sort((a, b) => a.adp - b.adp)
    .map((player, index) => {
      posCounters[player.position] = (posCounters[player.position] || 0) + 1
      return {
        overallRank: index + 1,
        posRank: posCounters[player.position],
        player,
        drafted: draftedSet.has(player.id),
      }
    })

  return (
    <div className={s.root}>
      <h4 className={s.heading}>
        <span>📋</span> ADP Cheat Sheet
      </h4>
      <p className={s.blurb}>
        Full pool ranked by ADP. Drafted players are grayed out.
      </p>
      <div className={s.grid}>
        {rows.map((row) => (
          <div
            key={row.player.id}
            className={row.drafted ? s.rowDrafted : s.row}
            onClick={
              onEditPlayer && !row.drafted
                ? () => onEditPlayer(row.player)
                : undefined
            }
            role={onEditPlayer && !row.drafted ? "button" : undefined}
          >
            <span className={s.rank}>{row.overallRank}.</span>
            <span className={s.posTag}>
              ({row.player.position}
              {row.posRank})
            </span>
            <span className={s.name}>{row.player.name}</span>
            <span className={s.team}>, {row.player.team}</span>
            {row.player.byeWeek != null && (
              <span className={s.bye}> Bye {row.player.byeWeek}</span>
            )}
            <span className={s.adp}> ADP {row.player.adp.toFixed(1)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
