import { DashboardTab } from "../../_hooks/use-dashboard-state"
import s from "./style.module.css"

const TABS: { id: DashboardTab; label: string; desc: string }[] = [
  {
    id: "board",
    label: "📊 The Draft Board",
    desc: "Featured Cards + Comprehensive War Room Table",
  },
  {
    id: "optimizer",
    label: "🎯 Roster Optimizer",
    desc: "Roster gaps and positional recommendations",
  },
  {
    id: "opponents",
    label: "👥 Opponent Rosters",
    desc: "Roster lists and positional counts of other teams",
  },
]

export interface DashboardTabsProps {
  activeTab: DashboardTab
  onTabChange: (tab: DashboardTab) => void
}

export function DashboardTabs({ activeTab, onTabChange }: DashboardTabsProps) {
  return (
    <div className={s.root}>
      {TABS.map((tab) => (
        <button
          key={tab.id}
          type="button"
          title={tab.desc}
          className={activeTab === tab.id ? s.tabActive : s.tab}
          onClick={() => onTabChange(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}
