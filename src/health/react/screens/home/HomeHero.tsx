import { BodyPreview } from '../../body/BodyPreview'
import { useHealthUi } from '../../HealthUi'

/**
 * The 3D body on Home: what the app knows (coloured parts) and what it does not, and one button for the best next step. Tapping a part
 * or the expand button opens the body page (the 'body' sheet).
 */
export function HomeHero() {
  const { openSheet } = useHealthUi()
  return (
    <div data-home-hero className="mt-4 scroll-mt-4">
      <BodyPreview onOpen={() => openSheet('body')} />
    </div>
  )
}
