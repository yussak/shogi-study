import { Color, Square } from "tsshogi"

export function relativeSquare(side: Color, file: number, rank: number) {
  const square = new Square(file, rank)
  return side === Color.BLACK ? square : square.opposite
}

export function forwardSquare(side: Color, square: Square) {
  return new Square(square.file, square.rank + (side === Color.BLACK ? -1 : 1))
}

export function adjacent(a: Square, b: Square) {
  return Math.max(Math.abs(a.file - b.file), Math.abs(a.rank - b.rank)) === 1
}
