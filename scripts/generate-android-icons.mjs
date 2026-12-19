// Draws the Android launcher icons from the same three-fold mark as the web icons (public/brand-mark.svg):
// the adaptive icon's foreground, the older square and round icons, and the splash icon. Run from the repository root
// with the Android project in android/: `node scripts/generate-android-icons.mjs`.
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { Resvg } from '@resvg/resvg-js'

const res = new URL('../android/app/src/main/res/', import.meta.url)
const mark = await readFile(new URL('../public/brand-mark.svg', import.meta.url), 'utf8')
const FOREST = '#173f35'
const CREAM = '#f4f1e8'

/** The mark centred in a square of `size`, taking `fraction` of its width. */
const placed = (size, fraction) => {
  const w = size * fraction
  return mark.replace('<svg ', `<svg x="${(size - w) / 2}" y="${(size - w) / 2}" width="${w}" height="${w}" `)
}
const svg = (size, inner) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" color="${CREAM}">${inner}</svg>`
const png = (source, px) => new Resvg(source, { fitTo: { mode: 'width', value: px } }).render().asPng()

const densities = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 }
for (const [density, px] of Object.entries(densities)) {
  const dir = `mipmap-${density}/`
  const layer = px * 2.25 // the adaptive icon's layers are 108dp, the legacy icon 48dp
  // Inside the adaptive icon's 66dp safe circle, so no shape the phone cuts it to takes any of the mark.
  await writeFile(new URL(`${dir}ic_launcher_foreground.png`, res), png(svg(layer, placed(layer, 0.56)), layer))
  await writeFile(new URL(`${dir}ic_launcher.png`, res), png(svg(px, `<rect width="${px}" height="${px}" rx="${px * 0.22}" fill="${FOREST}"/>${placed(px, 0.66)}`), px))
  await writeFile(new URL(`${dir}ic_launcher_round.png`, res), png(svg(px, `<circle cx="${px / 2}" cy="${px / 2}" r="${px / 2}" fill="${FOREST}"/>${placed(px, 0.58)}`), px))
}
await writeFile(new URL('drawable-xxhdpi/splash_icon.png', res), png(svg(384, placed(384, 0.6)), 384))
await writeFile(
  new URL('values/ic_launcher_background.xml', res),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${FOREST}</color>\n</resources>\n`,
)
console.log(`Wrote the Android icons under ${fileURLToPath(res)}`)
