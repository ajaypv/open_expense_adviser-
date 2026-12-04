import { BodyPreview } from '../../body/BodyPreview'
import { useHealthUi } from '../../HealthUi'

/**
 * The 3D body on Home, at the very top: what the app knows (coloured parts) and what it does not, and one button for the best next step.
 * Tapping a part or the expand button opens the body page (the 'body' sheet). It is open when the app opens and then minimises to a
 * thumbnail beside Refresh. The card carries its own space above it, so a minimised one leaves no gap.
 */
export function HomeHero() {
  const { openSheet } = useHealthUi()
  return (
    <div data-home-hero className="scroll-mt-4">
      <BodyPreview onOpen={() => openSheet('body')} />
    </div>
  )
}
