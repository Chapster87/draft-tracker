"use client"

import s from "./style.module.css"
import type { DraftState } from "../../data/draft-state"
import { useSeat } from "../seat-context"

interface DraftBoardProps {
  data: DraftState
}

const POS_CLASS: Record<string, string> = {
  QB: s.posQB,
  RB: s.posRB,
  WR: s.posWR,
  TE: s.posTE,
  K: s.posK,
  DST: s.posDST,
}

/** Overall pick for a round (1-based) + slot (1-based) in a snake draft. */
function overallForRoundSlot(round: number, slot: number, n: number): number {
  return (round - 1) * n + (round % 2 === 1 ? slot : n - slot + 1)
}

export function DraftBoard({ data }: DraftBoardProps) {
  const { targetTeamId: seatFromContext } = useSeat()
  const youTeamId = seatFromContext ?? data.defaultTeamId ?? null

  const pickOrder =
    data.settingsSnapshot?.pickOrder ??
    data.leagueTeams
      ?.slice()
      .sort((a, b) => a.draftSlot - b.draftSlot)
      .map((t) => t.id) ??
    []
  const n = pickOrder.length
  if (n === 0) return null

  const rosterSize = data.settingsSnapshot?.rosterSize ?? 16
  const currentPickNum = data.currentPick?.overallPick ?? 1
  const draftedByOverall = new Map(
    (data.recentPicks || []).map((p) => [p.overallPick, p])
  )

  const teamLabel = (teamId: number) =>
    data.leagueTeams?.find((t) => t.id === teamId)?.abbrev ||
    data.teams?.[teamId] ||
    `Team ${teamId}`

  const playerName = (playerId: number) => {
    const p = data.players?.[playerId]
    if (!p?.name) return `player ${playerId}`
    const bits = [p.name]
    if (p.position) bits.push(p.position)
    if (p.team) bits.push(p.team)
    return bits.length > 1 ? `${p.name} (${bits.slice(1).join(" · ")})` : p.name
  }

  const splitName = (name: string): { first: string; last: string } => {
    const idx = name.lastIndexOf(" ")
    if (idx === -1) return { first: "", last: name }
    return { first: name.slice(0, idx), last: name.slice(idx + 1) }
  }

  const rounds = Array.from({ length: rosterSize }, (_, i) => i + 1)

  return (
    <div className={s.root} style={{ "--cols": n } as React.CSSProperties}>
      <div className={s.row}>
        <span className={`${s.cell} ${s.roundLabel}`}>Rd</span>
        {pickOrder.map((teamId) => (
          <span
            key={teamId}
            className={`${s.cell} ${s.teamCell} ${
              youTeamId === teamId ? s.youColumn : ""
            }`}
            title={
              data.leagueTeams?.find((t) => t.id === teamId)?.name ??
              data.teams?.[teamId]
            }
          >
            {teamLabel(teamId)}
          </span>
        ))}
      </div>
      {rounds.map((round) => (
        <div key={round} className={s.row}>
          <span className={`${s.cell} ${s.roundLabel}`}>{round}</span>
          {pickOrder.map((teamId, slotIdx) => {
            const overall = overallForRoundSlot(round, slotIdx + 1, n)
            const drafted = draftedByOverall.get(overall)
            const isCurrent = overall === currentPickNum && !drafted
            const isYou = youTeamId != null && teamId === youTeamId
            const posClass = drafted
              ? (POS_CLASS[data.players?.[drafted.playerId]?.position ?? ""] ??
                "")
              : ""
            const draftedPlayer = drafted
              ? data.players?.[drafted.playerId]
              : undefined
            const nameParts = draftedPlayer?.name
              ? splitName(draftedPlayer.name)
              : { first: "", last: drafted ? `player ${drafted.playerId}` : "" }
            const cellClass = [
              s.cell,
              isCurrent ? s.current : !drafted ? s.future : "",
              isYou ? s.youCell : "",
              posClass,
            ]
              .filter(Boolean)
              .join(" ")
            return (
              <span
                key={overall}
                className={cellClass}
                title={
                  drafted
                    ? `Pick ${overall} · ${playerName(drafted.playerId)}`
                    : isCurrent
                      ? `Pick ${overall} · on the clock`
                      : `Pick ${overall}`
                }
              >
                {drafted ? (
                  <span className={s.cardBody}>
                    {posClass && (
                      <span className={`${s.posTag} ${posClass}`}>
                        {draftedPlayer?.position}
                      </span>
                    )}
                    <span className={s.nameBlock}>
                      {nameParts.first ? (
                        <span className={s.firstName}>{nameParts.first}</span>
                      ) : null}
                      <span className={s.lastName}>{nameParts.last}</span>
                    </span>
                  </span>
                ) : isCurrent ? (
                  "NOW"
                ) : (
                  "—"
                )}
              </span>
            )
          })}
        </div>
      ))}
    </div>
  )
}
