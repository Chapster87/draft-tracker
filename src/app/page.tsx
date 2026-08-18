"use client"

import { useState, useEffect } from "react"
import { useDraftPolling } from "../hooks/useDraftPolling"
import { SessionInfo } from "@components/session-info"
import { DraftSessionControls } from "@components/draft-session-controls"
import { DraftBoard } from "@components/draft-board"
import { ScoringDropdown } from "@components/scoring-dropdown"
import { Dashboard } from "@components/dashboard"
import { SeatProvider } from "../components/seat-context"
import s from "./style.module.css"

interface AuthStatus {
  status: string
  swid?: string
  espn_s2?: string
  lastUpdated?: string
  error?: string
}

import { DraftState } from "../data/draft-state"

interface DraftData extends DraftState {
  scoringRules?: Record<string, number>
}

export default function Home() {
  const { data, isLoading, error } = useDraftPolling() as {
    data: DraftData | null
    isLoading: boolean
    error: string | null
  }
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null)
  const [sessionActive, setSessionActive] = useState(false)

  type SessionInfo = {
    active: boolean
    mode?: "mock" | "manual"
    status?: "idle" | "running" | "paused" | "complete"
    nextPick?: number
    totalPicks?: number
    onClockTeamId?: number | null
    isUserSeat?: boolean
  }
  const [sessionInfo, setSessionInfo] = useState<SessionInfo | null>(null)

  useEffect(() => {
    fetch("/api/draft/status")
      .then((res) => res.json())
      .then((data) => setAuthStatus(data))
      .catch((err) => console.error("Failed to fetch status:", err))
  }, [data])

  // The draft board only appears while a draft session is running — a stopped
  // or never-started draft hides it.
  useEffect(() => {
    let cancelled = false
    const check = async () => {
      try {
        const res = await fetch("/api/draft/session")
        const info = (await res.json()) as SessionInfo | null
        if (!cancelled) {
          setSessionInfo(info ?? { active: false })
          setSessionActive(Boolean(info?.active))
        }
      } catch {
        /* keep previous state */
      }
    }
    check()
    const t = setInterval(check, 2500)
    return () => {
      cancelled = true
      clearInterval(t)
    }
  }, [])

  return (
    <SeatProvider>
      <div className={s.draftControls}>
        <DraftSessionControls />
      </div>
      <main className={s.main}>
        <header className={s.header}>
          <div className={s.headerRow}>
            <h1 className={s.title}>🏈 NFL Draft Tracker</h1>

            <div className={s.statusIndicator}>
              <SessionInfo authStatus={authStatus} />
              <span className={s.pulse}></span>
              <span
                style={{
                  fontSize: "0.85rem",
                  fontWeight: "600",
                  color: "#16a34a",
                }}
              >
                ESPN Session Automation: Active
              </span>
            </div>
          </div>
          <div className={s.headerTools}>
            {data && data.scoringRules && (
              <ScoringDropdown scoringRules={data.scoringRules} />
            )}
          </div>
        </header>

        {sessionActive && data && (
          <>
            <div className={s.sessionBanner}>
              <span className={s.sessionBannerLabel}>Draft session:</span>
              <span className={s.sessionBannerText}>
                {sessionInfo?.mode === "mock" ? "Mock" : "Manual"} draft · pick{" "}
                {sessionInfo?.nextPick ?? "—"}/{sessionInfo?.totalPicks ?? "—"}
                {sessionInfo?.status === "paused"
                  ? " · paused"
                  : sessionInfo?.status === "complete"
                    ? " · complete"
                    : sessionInfo?.onClockTeamId != null
                      ? ` · ${
                          data.teams?.[sessionInfo.onClockTeamId] ??
                          `Team ${sessionInfo.onClockTeamId}`
                        } on clock${
                          sessionInfo.isUserSeat ? " (your pick)" : ""
                        }`
                      : ""}
              </span>
            </div>
            <DraftBoard data={data} />
          </>
        )}

        <section className={s.bottomSection}>
          <div>
            <h2
              style={{
                fontSize: "1.5rem",
                fontWeight: "800",
                color: "#1e293b",
                margin: "0 0 1rem 0",
              }}
            >
              🎯 Recommendation Engine Playground
            </h2>
            <Dashboard />
          </div>
        </section>
      </main>
    </SeatProvider>
  )
}
