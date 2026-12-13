// Blue sky icon: white four-point sparkles + soft clouds. Original artwork.
import { writeFile, mkdir } from 'node:fs/promises'
import { Resvg } from '@resvg/resvg-js'

const star = (cx, cy, r, rot = 0, k = 0.2) => {
  const c = r * k
  return `<path transform="rotate(${rot} ${cx} ${cy})" d="M${cx} ${cy - r}C${cx + c} ${cy - c} ${cx + c} ${cy - c} ${cx + r} ${cy}C${cx + c} ${cy + c} ${cx + c} ${cy + c} ${cx} ${cy + r}C${cx - c} ${cy + c} ${cx - c} ${cy + c} ${cx - r} ${cy}C${cx - c} ${cy - c} ${cx - c} ${cy - c} ${cx} ${cy - r}Z" fill="#fff"/>`
}
const cloud = (x, y, s, o) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#fff" opacity="${o}" filter="url(#soft)">
  <circle cx="0" cy="0" r="9"/><circle cx="11" cy="3" r="7"/><circle cx="-10" cy="4" r="6"/><ellipse cx="1" cy="7" rx="18" ry="6"/></g>`
const art = `<defs><filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.4"/></filter><path id="fold" d="M64 22C83.8 22 100.4 35.7 104.8 54.2C106 59.2 102.2 64 97 64H78"/></defs>
  ${cloud(22,22,0.75,0.8)}${cloud(88,90,0.8,0.8)}
  <g transform="translate(54 54) scale(0.5) translate(-64 -64)" fill="none" stroke="#fff" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"><use href="#fold"/><use href="#fold" transform="rotate(120 64 64)"/><use href="#fold" transform="rotate(240 64 64)"/></g>`
const bg = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2879FE"/><stop offset="1" stop-color="#2879FE"/></linearGradient></defs><rect width="108" height="108" fill="url(#g)"/>`

const svg = (size, { bgOn, round = false, scale = 1 }) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 108 108">
  ${round ? '<clipPath id="r"><circle cx="54" cy="54" r="54"/></clipPath>' : ''}
  <g ${round ? 'clip-path="url(#r)"' : ''}>${bgOn ? bg : ''}<g transform="translate(54 54) scale(${scale}) translate(-54 -54)">${art}</g></g></svg>`
const png = (s) => new Resvg(s).render().asPng()

const res = new URL('../android/app/src/main/res/', import.meta.url)
const dens = { mdpi: [48, 108], hdpi: [72, 162], xhdpi: [96, 216], xxhdpi: [144, 324], xxxhdpi: [192, 432] }
for (const [d, [legacy, fg]] of Object.entries(dens)) {
  const dir = new URL(`mipmap-${d}/`, res)
  await writeFile(new URL('ic_launcher_foreground.png', dir), png(svg(fg, { bgOn: false })))
  await writeFile(new URL('ic_launcher.png', dir), png(svg(legacy, { bgOn: true, scale: 1.2 })))
  await writeFile(new URL('ic_launcher_round.png', dir), png(svg(legacy, { bgOn: true, round: true, scale: 1.2 })))
}
await writeFile(new URL('drawable-xxhdpi/splash_icon_12.png', res), png(svg(432, { bgOn: false, scale: 0.62 })))
await writeFile(new URL('drawable-xxhdpi/splash_icon.png', res), png(svg(576, { bgOn: false, scale: 1 })))
const pub = new URL('../public/', import.meta.url)
await writeFile(new URL('icons/icon-192.png', pub), png(svg(192, { bgOn: true, scale: 1.2 })))
await writeFile(new URL('icons/icon-512.png', pub), png(svg(512, { bgOn: true, scale: 1.2 })))
await writeFile(new URL('icons/icon-maskable-512.png', pub), png(svg(512, { bgOn: true, scale: 1 })))
await writeFile(new URL('icons/apple-touch-icon.png', pub), png(svg(180, { bgOn: true, scale: 1.2 })))
await writeFile(new URL('favicon.svg', pub), svg(512, { bgOn: true, round: true, scale: 1.2 }))
await writeFile(new URL('values/ic_launcher_background.xml', res), `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#2879FE</color>\n</resources>\n`)
console.log('done')
