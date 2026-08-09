import { useState } from "react"
import s from "./style.module.css"

export function SessionInfo({ authStatus }: { authStatus: any }) {
  const [isOpen, setIsOpen] = useState(false)

  if (authStatus?.status !== "Authenticated") return null

  return (
    <div style={{ position: "relative", display: "inline-block" }}>
      <button className={s.button} onClick={() => setIsOpen(!isOpen)}>
        {isOpen ? "Hide Info" : "Session Details"}
      </button>
      {isOpen && (
        <div className={s.popover}>
          <h3
            style={{ margin: "0 0 8px 0", fontSize: "14px", color: "#1e293b" }}
          >
            Active Session
          </h3>
          <p style={{ fontSize: "12px", color: "#475569", margin: "4px 0" }}>
            <strong>SWID:</strong> {authStatus.swid}
          </p>
          <p
            style={{
              fontSize: "12px",
              color: "#475569",
              margin: "4px 0",
              wordBreak: "break-all",
            }}
          >
            <strong>Token:</strong> {authStatus.espn_s2}
          </p>
          <p style={{ fontSize: "12px", color: "#475569", margin: "4px 0" }}>
            <strong>Last Sync:</strong> {authStatus.lastUpdated}
          </p>
        </div>
      )}
    </div>
  )
}
