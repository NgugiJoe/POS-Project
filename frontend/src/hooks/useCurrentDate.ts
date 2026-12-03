import { useEffect, useState } from 'react'

export default function useCurrentDate() {
  const [currentDate, setCurrentDate] = useState(
    () => new Date(),
  )

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentDate(new Date())
    }, 60_000)

    return () => window.clearInterval(timer)
  }, [])

  return currentDate
}