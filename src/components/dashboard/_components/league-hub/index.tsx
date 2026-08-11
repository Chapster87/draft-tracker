"use client"

import type {
  LeagueSettingsSnapshot,
  LeagueTeam,
} from "../../../../data/draft-state"
import s from "./style.module.css"

function snakePickForRound(draftSlot: number, round: number, numTeams: number) {
  if (numTeams <= 0) return draftSlot
  if (round % 2 === 1) return (round - 1) * numTeams + draftSlot
  return round * numTeams - draftSlot + 1
}

export interface LeagueHubProps {
  leagueName: string | null
  teams: LeagueTeam[]
  settings: LeagueSettingsSnapshot | null
  targetTeamId: number
  defaultTeamId: number
}

export function LeagueHub({
  leagueName,
  teams,
  settings,
  targetTeamId,
  defaultTeamId,
}: LeagueHubProps) {
  const n = settings?.teamCount || teams.length || 12
  const ordered = teams.slice().sort((a, b) => a.draftSlot - b.draftSlot)
  const you = teams.find((t) => t.id === targetTeamId)

  return (
    <div className={s.root}>
      <header className={s.topBar}>
        <div className={s.identity}>
          <div className={s.kicker}>League Hub</div>
          <h3 className={s.title}>{leagueName ?? "League"}</h3>
          <p className={s.youLine}>
            You · <strong>{you?.name ?? `Team ${targetTeamId}`}</strong>
            {you?.ownerName ? (
              <span className={s.meta}> · {you.ownerName}</span>
            ) : null}
            {you ? (
              <span className={s.meta}>
                {" "}
                · slot {you.draftSlot} · R1 #
                {snakePickForRound(you.draftSlot, 1, n)}
              </span>
            ) : null}
          </p>
          <p className={s.defaultHint}>
            Default seat {defaultTeamId} (TEAM_ID)
            {targetTeamId !== defaultTeamId
              ? ` · viewing override ${targetTeamId}`
              : ""}
            {" · "}
            change seat in sidebar
          </p>
        </div>

        {settings ? (
          <div className={s.settingsChips}>
            <span className={s.chip}>{settings.scoringLabel}</span>
            <span className={s.chip}>{settings.receptionPoints} PPR</span>
            <span className={s.chip}>{settings.teamCount} teams</span>
            <span className={s.chip}>{settings.rosterSize} roster</span>
            {settings.playoffTeams != null ? (
              <span className={s.chip}>{settings.playoffTeams} playoff</span>
            ) : null}
            <span className={s.chip}>{settings.draftType}</span>
            <span className={s.chipMuted}>ESPN read-only</span>
          </div>
        ) : (
          <span className={s.chipMuted}>Settings loading…</span>
        )}
      </header>

      <section>
        <div className={s.sectionLabel}>
          Draft order · scouting cards (A/B/D placeholders)
        </div>
        {ordered.length === 0 ? (
          <p className={s.empty}>Waiting for league teams from ESPN…</p>
        ) : (
          <div className={s.grid}>
            {ordered.map((t) => {
              const isYou = t.id === targetTeamId
              return (
                <article key={t.id} className={isYou ? s.cardYou : s.card}>
                  <div className={s.cardHeader}>
                    <span className={s.slot}>{t.draftSlot}</span>
                    <div className={s.cardTitles}>
                      <strong>
                        {t.name}
                        {isYou ? " (you)" : ""}
                      </strong>
                      <span className={s.meta}>
                        {t.ownerName ?? "owner unknown"} · R1 #
                        {snakePickForRound(t.draftSlot, 1, n)} · R2 #
                        {snakePickForRound(t.draftSlot, 2, n)}
                      </span>
                    </div>
                  </div>
                  <div className={s.tendencies}>
                    <div className={s.tendencyTitle}>Tendencies</div>
                    {(["A", "B", "D"] as const).map((key) => (
                      <div key={key} className={s.tendencyRow}>
                        <span className={s.tendencyKey}>{key}</span>
                        <span className={s.tendencyPlaceholder}>
                          {key === "A"
                            ? "Early-round mix"
                            : key === "B"
                              ? "Reach vs ADP"
                              : "Late-round habits"}{" "}
                          — TBD
                        </span>
                      </div>
                    ))}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
