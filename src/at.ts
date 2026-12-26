export function at<T>(items: readonly T[], index: number): T {
  const value = items[index]
  if (value === undefined)
    throw new RangeError(`Missing entry ${index} of ${items.length}`)
  return value
}
