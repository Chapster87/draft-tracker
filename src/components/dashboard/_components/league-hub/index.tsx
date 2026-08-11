"use client"

import { useEffect, useMemo, useState } from "react"
import type {
  LeagueSettingsSnapshot,
  LeagueTeam,
} from "../../../../data/draft-state"
import type { ManagerTendencyProfile } from "../../../../data/tendencies"
import { formatTendencyLines } from "./_helpers/format-tendency"
import s from "./style.module.css"

function snakePickForRound(draftSlot: number, round: number, numTeams: number) {
  if (numTeams <= 0) return draftSlot
  if (round % 2 === 1) return (round - 1) * numTeams + draftSlot
  return round * numTeams - draftSlot + 1
}

type HistoryPick = {
  overallPickNumber: number
  roundId: number
  roundPickNumber: number
  teamId: number
  playerId: number
  primaryOwner?: string
  autoDraftTypeId?: number
  keeper?: boolean
}

type HistoryTeam = {
  teamId: number
  abbrev?: string
  name?: string
  primaryOwner: string
}

type HistoryMember = {
  id: string
  displayName?: string
  firstName?: string
}

type HistorySeason = {
  seasonId: number
  source?: string
  draft?: {
    drafted?: boolean
    type?: string
    completeDate?: number
  }
  teams?: HistoryTeam[]
  members?: HistoryMember[]
  picks?: HistoryPick[]
}

type HistoryResponse = {
  seasons?: HistorySeason[]
  error?: string
  detail?: string
}

export type HubPlayerInfo = {
  name: string
  position?: string
  team?: string
}

export interface LeagueHubProps {
  leagueName: string | null
  teams: LeagueTeam[]
  settings: LeagueSettingsSnapshot | null
  targetTeamId: number
  defaultTeamId: number
  /** Optional ESPN playerId → display info for past-draft pick labels. */
  players?: Record<number, HubPlayerInfo>
}

function memberLabel(
  ownerId: string | undefined,
  members: HistoryMember[] | undefined
): string {
  if (!ownerId) return "—"
  const m = (members ?? []).find((x) => x.id === ownerId)
  if (!m) return ownerId.slice(0, 10) + "…"
  return m.displayName || m.firstName || ownerId.slice(0, 10) + "…"
}

function teamLabel(team: HistoryTeam | undefined, teamId: number): string {
  if (!team) return `Team ${teamId}`
  return team.name || team.abbrev || `Team ${teamId}`
}

function playerLabel(
  playerId: number,
  players: Record<number, HubPlayerInfo> | undefined
): string {
  const p = players?.[playerId]
  if (!p?.name) return `Player ${playerId}`
  const bits = [p.name]
  if (p.position) bits.push(p.position)
  if (p.team) bits.push(p.team)
  return bits.length > 1 ? `${p.name} (${bits.slice(1).join(" · ")})` : p.name
}

export function LeagueHub({
  leagueName,
  teams,
  settings,
  targetTeamId,
  defaultTeamId,
  players,
}: LeagueHubProps) {
  const n = settings?.teamCount || teams.length || 12
  const ordered = teams.slice().sort((a, b) => a.draftSlot - b.draftSlot)
  const you = teams.find((t) => t.id === targetTeamId)

  const [historyStatus, setHistoryStatus] = useState<
    "loading" | "ready" | "error"
  >("loading")
  const [historyError, setHistoryError] = useState<string | null>(null)
  const [historySeasons, setHistorySeasons] = useState<HistorySeason[]>([])
  const [selectedSeasonId, setSelectedSeasonId] = useState<number | null>(null)

  const [tendenciesStatus, setTendenciesStatus] = useState<
    "loading" | "ready" | "error"
  >("loading")
  const [tendenciesError, setTendenciesError] = useState<string | null>(null)
  const [profilesByManagerId, setProfilesByManagerId] = useState<
    Record<string, ManagerTendencyProfile>
  >({})
  const [tendencySeasonIds, setTendencySeasonIds] = useState<number[]>([])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setHistoryStatus("loading")
      setHistoryError(null)
      try {
        const res = await fetch("/api/draft/history?window=default")
        const data = (await res.json()) as HistoryResponse
        if (!res.ok) {
          throw new Error(data.detail || data.error || `HTTP ${res.status}`)
        }
        if (cancelled) return
        const seasons = (data.seasons ?? [])
          .slice()
          .sort((a, b) => b.seasonId - a.seasonId)
        setHistorySeasons(seasons)
        setSelectedSeasonId((prev) => {
          if (prev != null && seasons.some((x) => x.seasonId === prev)) {
            return prev
          }
          return seasons[0]?.seasonId ?? null
        })
        setHistoryStatus("ready")
      } catch (err) {
        if (cancelled) return
        setHistoryError(err instanceof Error ? err.message : "Failed to load")
        setHistoryStatus("error")
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setTendenciesStatus("loading")
      setTendenciesError(null)
      try {
        const res = await fetch("/api/draft/tendencies?window=default")
        const data = (await res.json()) as {
          profilesByManagerId?: Record<string, ManagerTendencyProfile>
          seasonIds?: number[]
          error?: string
          detail?: string
        }
        if (!res.ok) {
          throw new Error(data.detail || data.error || `HTTP ${res.status}`)
        }
        if (cancelled) return
        setProfilesByManagerId(data.profilesByManagerId ?? {})
        setTendencySeasonIds(data.seasonIds ?? [])
        setTendenciesStatus("ready")
      } catch (err) {
        if (cancelled) return
        setTendenciesError(
          err instanceof Error ? err.message : "Failed to load"
        )
        setTendenciesStatus("error")
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const selectedSeason = useMemo(
    () => historySeasons.find((x) => x.seasonId === selectedSeasonId) ?? null,
    [historySeasons, selectedSeasonId]
  )

  const teamById = useMemo(() => {
    const map = new Map<number, HistoryTeam>()
    for (const t of selectedSeason?.teams ?? []) map.set(t.teamId, t)
    return map
  }, [selectedSeason])

  const picks = useMemo(() => {
    const list = selectedSeason?.picks ?? []
    return list
      .slice()
      .sort((a, b) => a.overallPickNumber - b.overallPickNumber)
  }, [selectedSeason])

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
          Draft order · scouting cards
          {tendenciesStatus === "ready" && tendencySeasonIds.length > 0
            ? ` · ${tendencySeasonIds[0]}–${tendencySeasonIds[tendencySeasonIds.length - 1]}`
            : ""}
          {tendenciesStatus === "loading" ? " · loading tendencies…" : ""}
          {tendenciesStatus === "error"
            ? ` · tendencies unavailable (${tendenciesError})`
            : ""}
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
                    {tendenciesStatus === "loading" ? (
                      <div className={s.tendencyPlaceholder}>Loading…</div>
                    ) : (
                      formatTendencyLines(
                        t.primaryOwner
                          ? profilesByManagerId[t.primaryOwner]
                          : null
                      ).map((line) => {
                        const emptyish =
                          line.status === "empty" || line.status === "missing"
                        return (
                          <div key={line.key} className={s.tendencyRow}>
                            <span className={s.tendencyKey}>{line.key}</span>
                            <span
                              className={
                                emptyish
                                  ? s.tendencyEmpty
                                  : line.status === "partial"
                                    ? s.tendencyPartial
                                    : s.tendencyText
                              }
                              title={line.title}
                            >
                              {line.text}
                            </span>
                          </div>
                        )
                      })
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      <section className={s.card}>
        <div className={s.sectionLabel}>Past drafts</div>

        {historyStatus === "loading" ? (
          <p className={s.empty}>Loading draft history…</p>
        ) : historyStatus === "error" ? (
          <p className={s.empty}>Could not load history: {historyError}</p>
        ) : historySeasons.length === 0 ? (
          <p className={s.empty}>
            No completed drafts cached yet. Open this tab once while logged in
            to lazy-fill from ESPN.
          </p>
        ) : (
          <div className={s.pastDraftsPanel}>
            <div className={s.seasonTabs} role="tablist" aria-label="Seasons">
              {historySeasons.map((season) => {
                const active = season.seasonId === selectedSeasonId
                const count = season.picks?.length ?? 0
                return (
                  <button
                    key={season.seasonId}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={active ? s.seasonTabActive : s.seasonTab}
                    onClick={() => setSelectedSeasonId(season.seasonId)}
                  >
                    {season.seasonId}
                    <span className={s.meta}> · {count} picks</span>
                  </button>
                )
              })}
            </div>

            {selectedSeason ? (
              <>
                <p className={s.pastDraftsHeader}>
                  <strong>{selectedSeason.seasonId} draft</strong>
                  <span className={s.meta}>
                    {" "}
                    · {picks.length} picks
                    {selectedSeason.draft?.type
                      ? ` · ${selectedSeason.draft.type}`
                      : ""}
                    {selectedSeason.source ? ` · ${selectedSeason.source}` : ""}
                  </span>
                </p>

                {picks.length === 0 ? (
                  <p className={s.empty}>No picks in this season file.</p>
                ) : (
                  <div className={s.pickBoard}>
                    <table className={s.pickTable}>
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Rd</th>
                          <th>Team</th>
                          <th>Manager</th>
                          <th>Player</th>
                        </tr>
                      </thead>
                      <tbody>
                        {picks.map((pick) => {
                          const team = teamById.get(pick.teamId)
                          const owner = pick.primaryOwner || team?.primaryOwner
                          return (
                            <tr
                              key={`${selectedSeason.seasonId}-${pick.overallPickNumber}`}
                            >
                              <td className={s.pickOverall}>
                                {pick.overallPickNumber}
                              </td>
                              <td className={s.meta}>
                                {pick.roundId}.{pick.roundPickNumber}
                              </td>
                              <td>{teamLabel(team, pick.teamId)}</td>
                              <td className={s.meta}>
                                {memberLabel(owner, selectedSeason.members)}
                              </td>
                              <td>
                                {playerLabel(pick.playerId, players)}
                                {pick.keeper ? (
                                  <span className={s.meta}> · keeper</span>
                                ) : null}
                                {pick.autoDraftTypeId &&
                                pick.autoDraftTypeId > 0 ? (
                                  <span className={s.meta}> · auto</span>
                                ) : null}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            ) : null}
          </div>
        )}
      </section>
    </div>
  )
}
