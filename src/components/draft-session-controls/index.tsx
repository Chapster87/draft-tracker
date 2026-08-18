"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import s from "./style.module.css"

type SessionMode = "mock" | "manual"
type SessionStatus = "idle" | "running" | "paused" | "complete"

type SessionInfo =
  | {
      active: true
      mode: SessionMode
      status: SessionStatus
      nextPick: number
      totalPicks: number
      onClockTeamId: number | null
      isUserSeat: boolean
      draftedCount: number
    }
  | { active: false }

type PoolPlayer = {
  id: number
  name: string
  position: string
  team: string
  adp: number
}

export function DraftSessionControls() {
  const [info, setInfo] = useState<SessionInfo>({ active: false })
  const [players, setPlayers] = useState<PoolPlayer[]>([])
  const [draftedIds, setDraftedIds] = useState<Set<number>>(new Set())
  const [teamNames, setTeamNames] = useState<Record<number, string>>({})
  const [query, setQuery] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    const sessionRes = await fetch("/api/draft/session")
    const session = (await sessionRes.json().catch(() => null)) as
      | SessionInfo
      | null
    setInfo(session ?? { active: false })
    // Only pull the pool while a session is active — idle state never touches
    // the poll route (avoids needless ESPN fetches).
    if (session && session.active) {
      const pollRes = await fetch("/api/draft/poll")
      const poll = await pollRes.json().catch(() => null)
      if (poll?.players && typeof poll.players === "object") {
        setPlayers(Object.values(poll.players) as PoolPlayer[])
      }
      if (Array.isArray(poll?.recentPicks)) {
        setDraftedIds(
          new Set(
            poll.recentPicks.map((p: { playerId: number }) => p.playerId)
          )
        )
      }
      if (poll?.teams && typeof poll.teams === "object") {
        setTeamNames(poll.teams as Record<number, string>)
      }
    }
  }, [])

  useEffect(() => {
    refresh()
    const t = setInterval(refresh, 2500)
    return () => clearInterval(t)
  }, [refresh])

  const act = async (action: string, extra?: Record<string, unknown>) => {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch("/api/draft/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data?.error ?? "Request failed")
      } else {
        setInfo(data ?? { active: false })
        refresh()
      }
    } finally {
      setBusy(false)
    }
  }

  const undrafted = useMemo(() => {
    const q = query.trim().toLowerCase()
    return players
      .filter((p) => !draftedIds.has(p.id))
      .filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.position.toLowerCase().includes(q) ||
          p.team.toLowerCase().includes(q)
      )
      .sort((a, b) => a.adp - b.adp)
  }, [players, draftedIds, query])

  const recordable =
    info.active &&
    info.status === "running" &&
    (info.mode === "manual" || info.isUserSeat)

  const onClockName =
    info.active && info.onClockTeamId != null
      ? teamNames[info.onClockTeamId] ?? `Team ${info.onClockTeamId}`
      : null

  return (
    <div className={s.controls}>
      <span className={s.label}>Draft session:</span>

      {!info.active ? (
        <>
          <button
            className={s.button}
            onClick={() => act("start", { mode: "mock" })}
            disabled={busy}
          >
            ▶ Start mock draft
          </button>
          <button
            className={s.button}
            onClick={() => act("start", { mode: "manual" })}
            disabled={busy}
          >
            ✍ Start manual draft
          </button>
        </>
      ) : (
        <>
          <span className={s.status}>
            {info.mode === "mock" ? "Mock" : "Manual"} draft · pick{" "}
            {info.nextPick}/{info.totalPicks}
            {info.status === "paused"
              ? " · paused"
              : info.status === "complete"
                ? " · complete"
                : onClockName
                  ? ` · ${onClockName} on clock${
                      info.isUserSeat ? " (your pick)" : ""
                    }`
                  : ""}
          </span>

          {recordable && (
            <div className={s.picker}>
              <input
                className={s.search}
                type="search"
                placeholder="Search undrafted players…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <div className={s.list}>
                {undrafted.slice(0, 25).map((p) => (
                  <button
                    key={p.id}
                    className={s.player}
                    onClick={() => act("record", { playerId: p.id })}
                    disabled={busy}
                  >
                    <span className={s.playerName}>{p.name}</span>
                    <span className={s.playerMeta}>
                      {p.position} · {p.team} · ADP {p.adp > 0 ? p.adp : "—"}
                    </span>
                  </button>
                ))}
                {undrafted.length === 0 && (
                  <span className={s.empty}>No undrafted players</span>
                )}
              </div>
            </div>
          )}

          {info.status === "running" && (
            <button
              className={s.button}
              onClick={() => act("autopick")}
              disabled={busy}
            >
              ⚡ Autopick
            </button>
          )}

          {info.status === "paused" ? (
            <button
              className={s.button}
              onClick={() => act("resume")}
              disabled={busy}
            >
              ▶ Resume
            </button>
          ) : info.status === "running" ? (
            <button
              className={s.button}
              onClick={() => act("pause")}
              disabled={busy}
            >
              ⏸ Pause
            </button>
          ) : null}

          <button
            className={s.button}
            onClick={() => act("reset")}
            disabled={busy}
          >
            ↺ Reset
          </button>
          <button
            className={s.button}
            onClick={() => act("stop")}
            disabled={busy}
          >
            ■ Stop
          </button>
        </>
      )}

      {error && <span className={s.error}>{error}</span>}
    </div>
  )
}
