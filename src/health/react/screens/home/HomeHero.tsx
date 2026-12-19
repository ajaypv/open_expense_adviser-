import { BodyPreview } from '../../body/BodyPreview'
import { useHealthUi } from '../../HealthUi'

/**
 * Reference anatomy and source-labelled readings. The user controls minimising; it never hides while being read.
 * Tapping a part or the expand button opens the body page.
 */
export function HomeHero() {
  const { openSheet } = useHealthUi()
  return (
    <div data-home-hero className="scroll-mt-4">
      <BodyPreview onOpen={() => openSheet('body')} />
    </div>
  )
}
