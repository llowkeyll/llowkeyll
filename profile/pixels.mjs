// Seven rows per glyph. Each hexadecimal pair encodes five bits.
const glyphs = {
  A: '0e11111f111111',
  B: '1e11111e11111e',
  C: '0f10101010100f',
  D: '1e11111111111e',
  E: '1f10101e10101f',
  F: '1f10101e101010',
  G: '0f10101711110f',
  H: '1111111f111111',
  I: '1f04040404041f',
  J: '0702020212120c',
  K: '11121418141211',
  L: '1010101010101f',
  M: '111b1515111111',
  N: '11191915131311',
  O: '0e11111111110e',
  P: '1e11111e101010',
  Q: '0e11111115120d',
  R: '1e11111e141211',
  S: '0f10100e01011e',
  T: '1f040404040404',
  U: '1111111111110e',
  V: '11111111110a04',
  W: '11111115151b11',
  X: '11110a040a1111',
  Y: '11110a04040404',
  Z: '1f01020408101f',
}
export function lit(name, x, y) {
  const glyph = glyphs[name[Math.floor(x / 6)]]
  return (
    glyph &&
    y >= 0 &&
    y < 7 &&
    x >= 0 &&
    x % 6 < 5 &&
    parseInt(glyph.slice(y * 2, y * 2 + 2), 16) & (16 >> x % 6)
  )
}
