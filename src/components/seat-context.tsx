"use client"

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react"

type SeatContextValue = {
  targetTeamId: number | null
  setTargetTeamId: (id: number) => void
}

const SeatContext = createContext<SeatContextValue | null>(null)

export function SeatProvider({ children }: { children: ReactNode }) {
  const [targetTeamId, setTargetTeamIdState] = useState<number | null>(null)
  const setTargetTeamId = useCallback((id: number) => {
    setTargetTeamIdState(id)
  }, [])
  const value = useMemo(
    () => ({ targetTeamId, setTargetTeamId }),
    [targetTeamId, setTargetTeamId]
  )
  return <SeatContext.Provider value={value}>{children}</SeatContext.Provider>
}

export function useSeat() {
  const ctx = useContext(SeatContext)
  if (!ctx) {
    return {
      targetTeamId: null as number | null,
      setTargetTeamId: (_id: number) => {},
    }
  }
  return ctx
}
