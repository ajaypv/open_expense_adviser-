import { GESTURES, STRENGTHS, setGestures, toggleGesture, useGesturePrefs } from '../../ui/gestures'
import { card, Group, RadioList, Switch } from './parts'

/**
 * The choices for moving the phone to go between Money and Health: each movement is its own switch (any number can be on, none to turn it off),
 * then how firm a movement must be, and a buzz. Used in Settings and on Health's More page.
 */
export function GestureControls({ titled = true }: { /** Says what it is at the top; left off where a heading already does. */ titled?: boolean }) {
  const prefs = useGesturePrefs()
  const scaled = GESTURES.some((g) => g.scaled && prefs.gestures.includes(g.id))
  return (
    <div className="grid gap-4">
      <div>
        {titled && <p className="font-semibold">Switch with the phone</p>}
        <p className="text-sm text-ink-2">Choose how you go between Money and Health. Turn all off to use the tab at the bottom only.</p>
      </div>
      <ul className="divide-y divide-line">
        {GESTURES.map((g) => (
          <li key={g.id} className="py-1">
            <Switch label={g.label} detail={g.detail} checked={prefs.gestures.includes(g.id)} onChange={(on) => toggleGesture(g.id, on)} />
          </li>
        ))}
      </ul>
      {scaled && (
        <RadioList
          name="gesture-strength"
          label="How firm a shake, twist or knock must be"
          value={prefs.strength}
          options={STRENGTHS.map(({ id, label, detail }) => ({ id, label, detail }))}
          onChange={(strength) => setGestures({ strength })}
        />
      )}
      {prefs.gestures.length > 0 && <Switch label="Buzz when it switches" detail="A short vibration, if haptics are on" checked={prefs.buzz} onChange={(buzz) => setGestures({ buzz })} />}
    </div>
  )
}

/** On the Appearance page of Settings, under the theme. */
export function GestureSection() {
  return (
    <Group id="gesture-title" title="Switch with the phone" hint="Move the phone to change between the two halves of the app.">
      <div className={`${card} p-4`}>
        <GestureControls titled={false} />
      </div>
    </Group>
  )
}
