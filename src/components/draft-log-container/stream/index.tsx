"use client"

import s from "./style.module.css"
import { DraftState } from "../../../data/draft-state"
import { useSeat } from "../../seat-context"

interface DraftStreamProps {
  data: DraftState
  isLoading: boolean
}

function teamForOverallPick(
  overallPick: number,
  pickOrder: number[]
): number | null {
  const n = pickOrder.length
  if (n === 0 || overallPick < 1) return null
  const round = Math.ceil(overallPick / n)
  const idx = (overallPick - 1) % n
  const teamId = round % 2 === 1 ? pickOrder[idx] : pickOrder[n - 1 - idx]
  return teamId ?? null
}

export function DraftStream({ data, isLoading }: DraftStreamProps) {
  const { targetTeamId: seatFromContext } = useSeat()
  const youTeamId = seatFromContext ?? data.defaultTeamId ?? null

  const currentPickNum = data.currentPick?.overallPick ?? 1
  const pickOrder =
    data.settingsSnapshot?.pickOrder ??
    data.leagueTeams
      ?.slice()
      .sort((a, b) => a.draftSlot - b.draftSlot)
      .map((t) => t.id) ??
    []

  const numTeams = data.settingsSnapshot?.teamCount || pickOrder.length || 12
  const rosterSize = data.settingsSnapshot?.rosterSize || 16
  const totalPicks = Math.max(numTeams * rosterSize, currentPickNum)

  const teamName = (teamId: number | null | undefined) => {
    if (teamId == null) return "TBD"
    return data.teams?.[teamId] || `Team ${teamId}`
  }

  const draftedByOverall = new Map(
    (data.recentPicks || []).map((p) => [p.overallPick, p])
  )

  const rows = Array.from({ length: totalPicks }, (_, i) => {
    const overall = i + 1
    const drafted = draftedByOverall.get(overall)
    const teamId =
      drafted?.teamId ??
      (overall === currentPickNum ? data.currentPick?.teamId : null) ??
      teamForOverallPick(overall, pickOrder)
    const isCurrent = overall === currentPickNum && !drafted
    const isPast = !!drafted
    const isYou = youTeamId != null && teamId === youTeamId
    return { overall, teamId, drafted, isCurrent, isPast, isYou }
  })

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
        {rows.map((row) => {
          const className = [
            s.pick,
            row.isCurrent ? s.currentPick : "",
            row.isYou ? s.youPick : "",
          ]
            .filter(Boolean)
            .join(" ")

          return (
            <div
              key={row.overall}
              className={className}
              style={
                !row.isPast && !row.isCurrent ? { opacity: 0.55 } : undefined
              }
            >
              <span className={s.pickLabel}>
                Pick {row.overall}
                {row.isCurrent ? " (NOW)" : ""}:
              </span>
              {row.isPast
                ? `${teamName(row.teamId)} · player ${row.drafted!.playerId}`
                : teamName(row.teamId)}
              {row.isYou ? <span className={s.youTag}>you</span> : null}
            </div>
          )
        })}
      </div>
    </div>
  )
}
