export function getTripRegionOptions(regions) {
  if (!Array.isArray(regions)) {
    return []
  }

  const seen = new Set()
  const unique = []

  for (const region of regions) {
    const trimmed = String(region ?? '').trim()
    if (!trimmed) continue
    const key = trimmed.toLocaleLowerCase('ru')
    if (seen.has(key)) continue
    seen.add(key)
    unique.push(trimmed)
  }

  return unique
    .sort((a, b) => a.localeCompare(b, 'ru', { sensitivity: 'base' }))
    .map((name) => ({ value: name, label: name }))
}

export function filterTripRegionOption(input, option) {
  const query = String(input ?? '').trim().toLocaleLowerCase('ru')
  if (!query) {
    return true
  }
  const label = String(option?.label ?? option?.value ?? '').toLocaleLowerCase('ru')
  return label.includes(query)
}
