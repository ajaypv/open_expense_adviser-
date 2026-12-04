import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BottomNav, TABS, TAB_ORDER } from './BottomNav'

const render = (current: Parameters<typeof BottomNav>[0]['current']) =>
  renderToStaticMarkup(createElement(BottomNav, { current, onSelect: () => {} }))

describe('BottomNav', () => {
  it('has Home, Activity, Insights and the Money/Health switch; Goals and Settings are at the top of a screen instead', () => {
    expect(TABS.map((t) => t.id)).toEqual(['home', 'activity', 'insights'])
    expect(TAB_ORDER).toEqual(['home', 'activity', 'insights', 'settings'])
    const html = render('home')
    for (const label of ['Home', 'Activity', 'Insights', 'Health']) expect(html).toContain(`>${label}<`)
    expect(html).not.toContain('>Settings<')
    expect(html).not.toContain('Goals')
    expect((html.match(/<button/g) ?? []).length).toBe(4)
  })

  it('puts the switch to Health last, after Insights', () => {
    const html = render('home')
    expect(html.indexOf('>Insights<')).toBeLessThan(html.indexOf('>Health<'))
    expect(html).toContain('aria-label="Switch to Health"')
  })

  it('lays the places out in four equal columns', () => {
    expect(render('home')).toContain('grid-cols-4')
  })

  it('draws every icon the same size', () => {
    expect((render('home').match(/<svg[^>]*width="21"/g) ?? []).length).toBe(4)
  })

  it('marks only the current tab, and no tab while Settings is what is open', () => {
    const html = render('insights')
    expect((html.match(/aria-current="page"/g) ?? []).length).toBe(1)
    expect(html).toMatch(/aria-current="page"[^>]*>[^]*?>Insights</)
    expect((render('settings').match(/aria-current="page"/g) ?? []).length).toBe(0)
  })
})
