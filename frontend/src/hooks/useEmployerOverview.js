import { createContext, useContext } from 'react'

export const EmployerOverviewContext = createContext(null)
export default function useEmployerOverview() {
  return useContext(EmployerOverviewContext)
}
