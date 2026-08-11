"use client"

import { useState, useEffect } from "react"
import { useDraftPolling } from "../hooks/useDraftPolling"
import { ScoringContainer } from "@components/draft-log-container/scoring"
import { SessionInfo } from "@components/session-info"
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

  useEffect(() => {
    fetch("/api/draft/status")
      .then((res) => res.json())
      .then((data) => setAuthStatus(data))
      .catch((err) => console.error("Failed to fetch status:", err))
  }, [data])

  return (
    <SeatProvider>
      <main className={s.main}>
        <div className={s.header}>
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
        </div>

        {/* Layout grid removed */}

        <div className={s.bottomSection}>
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

          <aside>
            {data && data.scoringRules && (
              <ScoringContainer
                data={data}
                isLoading={isLoading}
                scoringRules={data.scoringRules}
              />
            )}
          </aside>
        </div>
      </main>
    </SeatProvider>
  )
}
