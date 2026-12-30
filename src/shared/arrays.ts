export type NonEmpty<T> = [T, ...T[]]

export function isNonEmpty<T>(values: T[]): values is NonEmpty<T> {
  return values.length > 0
}

// 対応する要素が必須のときだけ使う。欠けていてもよい場合は呼び出し側で分岐する。
export function requiredAt<T>(values: readonly T[], index: number): T {
  const value = values[index]
  if (value === undefined) throw new RangeError(`要素がありません（位置 ${index}、全${values.length}件）`)
  return value
}
