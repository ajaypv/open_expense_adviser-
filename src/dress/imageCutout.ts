/**
 * Client-side image helpers: resize photos and strip solid/white studio backgrounds
 * via a border flood-fill so CSS drop-shadow matches the built-in garments.
 */

export function fileToDataUrl(file: File, maxDim = 960): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read the image file.'))
    reader.onload = () => {
      const raw = reader.result as string
      const img = new Image()
      img.onerror = () => reject(new Error('Could not decode the image.'))
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height))
        const w = Math.max(1, Math.round(img.width * scale))
        const h = Math.max(1, Math.round(img.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(raw)
          return
        }
        ctx.drawImage(img, 0, 0, w, h)
        resolve(canvas.toDataURL('image/png'))
      }
      img.src = raw
    }
    reader.readAsDataURL(file)
  })
}

export async function removeSolidBackground(dataUrl: string, tolerance = 34): Promise<string> {
  const img = new Image()
  img.crossOrigin = 'anonymous'
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve()
    img.onerror = () => reject(new Error('Could not load image for cutout.'))
    img.src = dataUrl
  })

  const w = img.naturalWidth || img.width
  const h = img.naturalHeight || img.height
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return dataUrl

  ctx.drawImage(img, 0, 0, w, h)
  const imgData = ctx.getImageData(0, 0, w, h)
  const data = imgData.data

  // Sample average corner color as background reference
  const corners = [
    0,
    (w - 1) * 4,
    (h - 1) * w * 4,
    ((h - 1) * w + (w - 1)) * 4,
  ]
  let refR = 0
  let refG = 0
  let refB = 0
  for (const idx of corners) {
    refR += data[idx]
    refG += data[idx + 1]
    refB += data[idx + 2]
  }
  refR /= corners.length
  refG /= corners.length
  refB /= corners.length

  const distSq = (idx: number) => {
    const dr = data[idx] - refR
    const dg = data[idx + 1] - refG
    const db = data[idx + 2] - refB
    return dr * dr + dg * dg + db * db
  }
  const threshSq = tolerance * tolerance * 3
  const softSq = (tolerance + 18) * (tolerance + 18) * 3

  // Flood-fill from all 4 borders so enclosed white details on the garment stay intact
  const visited = new Uint8Array(w * h)
  const stack: number[] = []

  const pushIfBg = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return
    const p = y * w + x
    if (visited[p]) return
    const d = distSq(p * 4)
    if (d <= threshSq) {
      visited[p] = 1
      stack.push(p)
    }
  }

  for (let x = 0; x < w; x++) {
    pushIfBg(x, 0)
    pushIfBg(x, h - 1)
  }
  for (let y = 0; y < h; y++) {
    pushIfBg(0, y)
    pushIfBg(w - 1, y)
  }

  while (stack.length > 0) {
    const p = stack.pop()!
    const x = p % w
    const y = (p - x) / w
    data[p * 4 + 3] = 0
    pushIfBg(x + 1, y)
    pushIfBg(x - 1, y)
    pushIfBg(x, y + 1)
    pushIfBg(x, y - 1)
  }

  // Soft feather pass on edge pixels touching transparent background
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x
      if (visited[p]) continue
      const touchesBg =
        visited[p - 1] || visited[p + 1] || visited[p - w] || visited[p + w]
      if (!touchesBg) continue
      const d = distSq(p * 4)
      if (d < softSq) {
        const ratio = Math.max(0, Math.min(1, (d - threshSq) / (softSq - threshSq)))
        data[p * 4 + 3] = Math.round(data[p * 4 + 3] * ratio)
      }
    }
  }

  ctx.putImageData(imgData, 0, 0)

  // Crop transparent margins for clean carousel alignment
  let minX = w
  let minY = h
  let maxX = 0
  let maxY = 0
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 20) {
        if (x < minX) minX = x
        if (y < minY) minY = y
        if (x > maxX) maxX = x
        if (y > maxY) maxY = y
      }
    }
  }
  if (maxX <= minX || maxY <= minY) return dataUrl

  const pad = Math.round(Math.max(maxX - minX, maxY - minY) * 0.04)
  minX = Math.max(0, minX - pad)
  minY = Math.max(0, minY - pad)
  maxX = Math.min(w - 1, maxX + pad)
  maxY = Math.min(h - 1, maxY + pad)

  const outW = maxX - minX + 1
  const outH = maxY - minY + 1
  const out = document.createElement('canvas')
  out.width = outW
  out.height = outH
  const outCtx = out.getContext('2d')
  if (!outCtx) return canvas.toDataURL('image/webp', 0.9)
  outCtx.drawImage(canvas, minX, minY, outW, outH, 0, 0, outW, outH)
  return out.toDataURL('image/webp', 0.9)
}

export function splitDataUrl(dataUrl: string): { mimeType: string; data: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/)
  if (!match) return { mimeType: 'image/png', data: dataUrl }
  return { mimeType: match[1], data: match[2] }
}
