import { useEffect, useState } from 'react'
import { colorRgb } from './roomAppearance'
import type { RoomColor } from './roomAppearance'
import sheet from './assets/characters/dot.png'

// Models share the animation strips in assistantMotion. The anchor sits
// between the boots, 24px from the left and 36px from the top of a frame.
export const assistantModel = {
  name: 'Dot',
  sheet,
  width: 48,
  height: 40,
  anchorX: 24,
  anchorY: 36,
}

// Repaint only shell tones above the collar, preserving eyes and uniform.
const shell = new Set([0xfffae7, 0xffedce, 0xffdeac, 0xf2c692, 0xe5ac7f, 0xce8963, 0xa76850])

export function useAssistantSheet(color: RoomColor = 'original') {
  const [painted, setPainted] = useState<{ color: RoomColor; url: string }>()
  useEffect(() => {
    const rgb = colorRgb(color)
    if (!rgb) return
    const image = new Image()
    image.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = image.width
      canvas.height = image.height
      const context = canvas.getContext('2d')
      if (!context) return
      context.drawImage(image, 0, 0)
      const pixels = context.getImageData(0, 0, image.width, image.height)
      const data = pixels.data
      for (let p = 0; p < data.length; p += 4) {
        if (Math.floor(p / 4 / image.width) % assistantModel.height >= 22) continue
        if (!shell.has(data[p] * 65536 + data[p + 1] * 256 + data[p + 2])) continue
        const shade = data[p + 1] / 214
        for (let i = 0; i < 3; i++) data[p + i] = rgb[i] * shade
      }
      context.putImageData(pixels, 0, 0)
      setPainted({ color, url: canvas.toDataURL() })
    }
    image.src = sheet
    return () => { image.onload = null }
  }, [color])
  return painted?.color === color ? painted.url : sheet
}
