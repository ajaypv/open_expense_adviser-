/** Helpers for the flow tests of the food, chat, water and copy sheets: a shell to open a sheet in, and a faked Gemini. */
import { useEffect } from 'react'
import { vi } from 'vitest'
import * as Food from '../../data/food'
import { HealthUiProvider, useHealthUi, type SheetId, type SheetProps } from '../HealthUi'
import { HealthSheetHost } from '../sheets'

export function Probe({ open, props }: { open?: SheetId; props?: SheetProps }) {
  const { tab, sheet, openSheet } = useHealthUi()
  useEffect(() => {
    if (open) openSheet(open, props)
  }, [open, props, openSheet])
  return (
    <p data-testid="where">{`tab:${tab} sheet:${sheet?.id ?? 'none'}${sheet && sheet.props.question ? ` question:${String(sheet.props.question)}` : ''}${sheet && sheet.props.start ? ` start:${String(sheet.props.start)}` : ''}`}</p>
  )
}

/** The Health UI state and the sheet host, with `open` opened on mount, as the shell does. */
export function Shell({ open, props }: { open?: SheetId; props?: SheetProps }) {
  return (
    <HealthUiProvider>
      <Probe open={open} props={props} />
      <HealthSheetHost />
    </HealthUiProvider>
  )
}

/** Empties the food log (it is kept in memory between tests of one file). */
export function clearFood() {
  for (const e of [...Food.foodEntries()]) Food.removeFood(e.id)
}

export type Answer = string | { status: number; message: string } | Error

/** Replaces `fetch` with a Gemini that lists one model and then gives each answer in turn (a JSON text, an HTTP error, or a network error). */
export function fakeGemini(answers: Answer[]) {
  const queue = [...answers]
  const sent: { url: string; body: unknown }[] = []
  const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
    const u = String(url)
    // The message box reads an attached photo back through its own blob: address; that is not a request to Gemini.
    if (u.startsWith('blob:') || u.startsWith('data:')) return new Response(new Blob(['x']))
    if (u.includes('/models?')) {
      return new Response(JSON.stringify({ models: [{ name: 'models/gemini-2.5-flash-lite', supportedGenerationMethods: ['generateContent'] }] }), { status: 200 })
    }
    sent.push({ url: u, body: init?.body ? JSON.parse(String(init.body)) : null })
    const next = queue.shift()
    if (next === undefined) throw new Error('No answer left in the fake Gemini')
    if (next instanceof Error) throw next
    if (typeof next !== 'string') return new Response(JSON.stringify({ error: { message: next.message } }), { status: next.status })
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: next }] } }] }), { status: 200 })
  })
  vi.stubGlobal('fetch', fetchMock)
  return { sent, fetchMock }
}

export const DOSA = JSON.stringify({
  name: 'Two dosa with sambar',
  items: [
    { name: 'Dosa', portion: '2 pieces', calories: 240, protein_g: 6, carbs_g: 42, fat_g: 5 },
    { name: 'Sambar', portion: '1 bowl', calories: 170, protein_g: 4, carbs_g: 30, fat_g: 4 },
  ],
  calories: 410,
  protein_g: 10,
  carbs_g: 72,
  fat_g: 9,
  confidence: 'medium',
  notes: 'Portion guessed.',
})
