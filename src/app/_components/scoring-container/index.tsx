import { useState } from "react"
import s from "./style.module.css"
import { DraftStream } from "../draft-stream"
import { ScoringInfo } from "../scoring-info"
import { DraftLog } from "../draft-log-container"
import { DraftState } from "../../_data/draft-state"

interface ScoringContainerProps {
  data: DraftState
  scoringRules: Record<string, number> | undefined
  isLoading: boolean
}

export function ScoringContainer({
  data,
  scoringRules,
  isLoading,
}: ScoringContainerProps) {
  const [activeTab, setActiveTab] = useState("Stream")

  return (
    <div className={s.container}>
      <div className={s.tabs}>
        <button
          className={`${s.tab} ${activeTab === "Stream" ? s.tabActive : ""}`}
          onClick={() => setActiveTab("Stream")}
        >
          Draft Stream
        </button>
        <button
          className={`${s.tab} ${activeTab === "Log" ? s.tabActive : ""}`}
          onClick={() => setActiveTab("Log")}
        >
          History
        </button>
        <button
          className={`${s.tab} ${activeTab === "Scoring" ? s.tabActive : ""}`}
          onClick={() => setActiveTab("Scoring")}
        >
          Scoring
        </button>
      </div>
      <div className={s.content}>
        {activeTab === "Stream" && (
          <DraftStream data={data} isLoading={isLoading} />
        )}
        {activeTab === "Log" && <DraftLog data={data} />}
        {activeTab === "Scoring" && <ScoringInfo scoringRules={scoringRules} />}
      </div>
    </div>
  )
}
