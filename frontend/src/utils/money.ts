export function parseMoney(
  value: string,
): number | null {
  const cleaned = value.trim()

  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return null
  }

  const [whole, fraction = ''] =
    cleaned.split('.')

  const amount =
    Number(whole) * 100 +
    Number(fraction.padEnd(2, '0'))

  if (!Number.isSafeInteger(amount)) {
    return null
  }

  return amount
}