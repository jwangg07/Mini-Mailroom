// The source art and finish textures use the same 256 tones per material.
// Keeping the original color while changing texture must preserve the stain.
export const rgb = (hex: string) => [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16))

export function ramp(...colors: string[]) {
  const stops = colors.map(rgb)
  return Array.from({ length: 256 }, (_, i) => {
    const t = i / 255 * (stops.length - 1)
    const left = Math.min(Math.floor(t), stops.length - 2)
    return stops[left].map((a, c) => Math.round(a + (stops[left + 1][c] - a) * (t - left)))
  })
}

export const cherry = ramp('0d0714', '2d0b14', '631711', '952616', 'bf3e1b', 'd4531f', 'f87f25', 'ffad43', 'ffe797')
export const olive = ramp('0d0816', '16101a', '28340d', '4a5f0e', '798814', 'a1b41a', 'ccde28', 'eff14e', 'fff5a1')
export const oak = ramp('1e0a19', '411120', '6e211b', '972d1d', 'b84020', 'd25124', 'e9692f', 'fe983d', 'ffe292')
export const glazing = ramp('080b20', '0b1331', '23304e', '555472', 'a89797')
export const plaster = ramp('291424', '4c2333', '713546', '8f4856', 'ae6265', 'c77d75', 'e19b7e', 'f4c195', 'ffefcd')
export const panel = ramp('191326', '24211d', '223416', '36481e', '475a25', '66712b', '819334', 'acb954', 'dee598')
