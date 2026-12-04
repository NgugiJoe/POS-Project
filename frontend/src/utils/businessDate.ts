const businessDateFormatter = new Intl.DateTimeFormat(
  'en-KE',
  {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'Africa/Nairobi',
  },
)

export function getBusinessDate(
  value: Date | string,
): string {
  const date =
    typeof value === 'string'
      ? new Date(value)
      : value

  const parts =
    businessDateFormatter.formatToParts(date)

  const year = parts.find(
    (part) => part.type === 'year',
  )?.value

  const month = parts.find(
    (part) => part.type === 'month',
  )?.value

  const day = parts.find(
    (part) => part.type === 'day',
  )?.value

  return `${year}-${month}-${day}`
}

export function isBusinessDate(
  value: string,
): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }

  const date = new Date(
    `${value}T00:00:00.000Z`,
  )

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  )
}

export function shiftBusinessDate(
  value: string,
  days: number,
): string {
  const date = new Date(
    `${value}T00:00:00.000Z`,
  )

  date.setUTCDate(
    date.getUTCDate() + days,
  )

  return date.toISOString().slice(0, 10)
}

export function isDateInRange(
  value: string,
  start: string,
  end: string,
): boolean {
  return value >= start && value <= end
}

const displayFormatter = new Intl.DateTimeFormat(
  'en-KE',
  {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Africa/Nairobi',
  },
)

export function formatBusinessDate(
  value: string,
): string {
  return displayFormatter.format(
    new Date(`${value}T00:00:00.000Z`),
  )
}