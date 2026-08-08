"use client"

import { useState, useEffect } from "react"
import { useDraftPolling } from "./_hooks/useDraftPolling"
import { DraftDashboard } from "./_components/DraftDashboard"

interface AuthStatus {
  status: string
  swid?: string
  espn_s2?: string
  lastUpdated?: string
  error?: string
}

export default function Home() {
  const { data, isLoading, error } = useDraftPolling()
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null)

  useEffect(() => {
    fetch("/api/draft/status")
      .then((res) => res.json())
      .then((data) => setAuthStatus(data))
      .catch((err) => console.error("Failed to fetch status:", err))
  }, [data]) // Re-fetch status whenever draft data updates

  return (
    <main
      style={{
        padding: "2rem",
        fontFamily: "system-ui, sans-serif",
        maxWidth: "1200px",
        margin: "0 auto",
      }}
    >
      <div
        style={{
          borderBottom: "1px solid #eaeaea",
          paddingBottom: "1.5rem",
          marginBottom: "2rem",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "1rem",
          }}
        >
          <h1 style={{ margin: 0, fontSize: "2rem", fontWeight: "800" }}>
            🏈 NFL Draft Tracker
          </h1>

          {/* Headless Automation Status Indicator */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
              backgroundColor: "#f0fdf4",
              border: "1px solid #bbf7d0",
              padding: "0.5rem 1rem",
              borderRadius: "2rem",
            }}
          >
            <span
              style={{
                display: "inline-block",
                width: "10px",
                height: "10px",
                backgroundColor: "#22c55e",
                borderRadius: "50%",
                animation: "pulse 1.5s infinite",
              }}
            ></span>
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

        {/* Real Authenticated Cookie Details Container */}
        {authStatus && authStatus.status === "Authenticated" && (
          <div
            style={{
              backgroundColor: "#f8fafc",
              border: "1px solid #e2e8f0",
              borderRadius: "0.5rem",
              padding: "1rem",
              marginTop: "1rem",
            }}
          >
            <h3
              style={{
                margin: "0 0 0.5rem 0",
                fontSize: "0.95rem",
                fontWeight: "700",
                color: "#334155",
              }}
            >
              🔐 Active Session Evidence:
            </h3>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "1.5rem",
                fontSize: "0.8rem",
                color: "#475569",
              }}
            >
              <div>
                <strong>SWID (User ID):</strong>{" "}
                <code
                  style={{
                    backgroundColor: "#f1f5f9",
                    padding: "0.15rem 0.35rem",
                    borderRadius: "0.25rem",
                  }}
                >
                  {authStatus.swid}
                </code>
              </div>
              <div>
                <strong>espn_s2 Token (Masked):</strong>{" "}
                <code
                  style={{
                    backgroundColor: "#f1f5f9",
                    padding: "0.15rem 0.35rem",
                    borderRadius: "0.25rem",
                  }}
                >
                  {authStatus.espn_s2}
                </code>
              </div>
              <div>
                <strong>Last Automation Sync:</strong>{" "}
                <span>{authStatus.lastUpdated}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      <style jsx global>{`
        @keyframes pulse {
          0% {
            transform: scale(0.95);
            box-shadow: 0 0 0 0 rgba(34, 197, 94, 0.7);
          }
          70% {
            transform: scale(1);
            box-shadow: 0 0 0 6px rgba(34, 197, 94, 0);
          }
          100% {
            transform: scale(0.95);
            box-shadow: 0 0 0 0 rgba(34, 197, 94, 0);
          }
        }
      `}</style>

      {isLoading && (
        <p style={{ fontSize: "1.1rem", color: "#666" }}>
          Loading draft data...
        </p>
      )}
      {error && (
        <div
          style={{
            padding: "1rem",
            backgroundColor: "#fef2f2",
            border: "1px solid #fca5a5",
            borderRadius: "0.5rem",
            color: "#b91c1c",
            marginBottom: "1rem",
          }}
        >
          <strong>Error:</strong> {error}
        </div>
      )}
      {data && <DraftDashboard data={data} />}
    </main>
  )
}
