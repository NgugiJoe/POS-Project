import type { ReactNode } from 'react'

import {
  Navigate,
  Outlet,
} from 'react-router'

import useAccess from '../../hooks/useAccess'

import type { AppPath } from '../../types/access'

import {
  canAccess,
  getHomePath,
} from '../../types/access'

export function RequireSession() {
  const { employee } = useAccess()

  if (!employee) {
    return <Navigate to="/login" replace />
  }

  return <Outlet />
}

interface RequireAccessProps {
  path: AppPath
  children: ReactNode
}

export function RequireAccess({
  path,
  children,
}: RequireAccessProps) {
  const { employee } = useAccess()

  if (!employee) {
    return <Navigate to="/login" replace />
  }

  if (!canAccess(employee.role, path)) {
    return (
      <Navigate
        to={getHomePath(employee.role)}
        replace
      />
    )
  }

  return <>{children}</>
}