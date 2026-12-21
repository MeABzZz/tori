export function toriDisplayName(raw: string) {
  const name = raw.trim().normalize('NFC')
  if (
    !name ||
    Array.from(name).length > 40 ||
    Array.from(name).some((character) => {
      const point = character.charCodeAt(0)
      return point <= 0x1f || (point >= 0x7f && point <= 0x9f)
    }) ||
    /[^\s@]+@[^\s@]+\.[^\s@]+/.test(name)
  ) {
    return null
  }
  return name
}
