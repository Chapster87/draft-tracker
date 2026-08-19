import { DashboardTab } from "../../_hooks/use-dashboard-state"
import s from "./style.module.css"

const TABS: { id: DashboardTab; label: string; desc: string }[] = [
  {
    id: "board",
    label: "⚔️ War Room",
    desc: "Featured recommendations + comprehensive war room table",
  },
  {
    id: "cheatSheet",
    label: "📋 Cheat Sheet",
    desc: "Full player pool ranked by ADP — drafted players grayed out",
  },
  {
    id: "optimizer",
    label: "🎯 Roster Optimizer",
    desc: "Roster gaps and positional recommendations",
  },
  {
    id: "opponents",
    label: "👥 Opponent Snap",
    desc: "Live positional counts and short rosters by real team name",
  },
  {
    id: "predictions",
    label: "🔮 Predictions",
    desc: "Live opponent strategy tags, projected next picks, and likely players",
  },
  {
    id: "hub",
    label: "🏟️ League Hub",
    desc: "Identity, draft order, settings snapshot, manager scouting cards",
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
