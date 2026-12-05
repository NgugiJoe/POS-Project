import { useSyncExternalStore } from 'react'
import { getAccessSnapshot, subscribeToAccess, signIn, signOut, saveEmployee, toggleEmployeeStatus, saveBusinessSettings, refreshSession } from '../services/accessService.js'
export default function useAccess() {
  const snapshot = useSyncExternalStore(subscribeToAccess, getAccessSnapshot)
  return { ...snapshot, storageError: snapshot.error, signIn, signOut, saveEmployee, toggleEmployeeStatus, saveBusinessSettings, refreshSession }
}
