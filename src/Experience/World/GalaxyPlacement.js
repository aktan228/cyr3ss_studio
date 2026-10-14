// Shared HOME framing keeps the large and small galaxies' positions swappable.
export function homeCornerPosition(width, height) {
  const openingDistance = width >= 1024 ? 7.2 : Math.max(5.5,
    1.85 / (Math.tan(Math.PI / 8) * Math.min(1, width / height) * 0.8))
  const edge = Math.tan(Math.PI / 8) * (135 + openingDistance)
  return [edge * width / height, edge, -135]
}
