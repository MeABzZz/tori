export function toriDisplayName(raw: string) {
  const name = raw.trim().normalize('NFC')
  if (
    !name ||
    Array.from(name).length > 40 ||
    /[\u0000-\u001f\u007f-\u009f]/.test(name) ||
    /[^\s@]+@[^\s@]+\.[^\s@]+/.test(name)
  ) {
    return null
  }
  return name
}
