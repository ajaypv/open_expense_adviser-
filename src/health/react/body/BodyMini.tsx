/**
 * The body preview minimised: a small figure of the 3D body, with nothing behind it, beside Refresh at the top of Home, painted as the preview is. It is on screen
 * only while the preview is closed (there is one 3D canvas, and it lives in whichever of the two is showing). A tap opens the preview again,
 * at the top of the page.
 */
import { haptics } from '../../core/haptics'
import { prefersReducedMotion } from '../../core/util'
import { BodyCanvas } from './BodyCanvas'
import { bodyDock } from './bodyDock'
import { referenceLooks } from './referenceLooks'

export function BodyMini() {
  return (
    // z-10: the Overview sheet under it is pulled up over this row (its heading has a negative margin) and sits at z-index 1 inside the pager's
    // transformed track, which is later in the page, so without this it lies on top and takes the tap meant for the button.
    <div data-beam-source className="relative z-10 h-14 w-12 shrink-0">
      {/* Just the figure: no tile, glow or ring behind it, so it sits in the header like the icons beside it. */}
      <BodyCanvas looks={referenceLooks} pins={[]} selected={null} onPick={() => {}} className="body-stage-bare h-14 w-12" />
      {/* The canvas would take the tap as a tap on a part, so a button covers it: it is also what a keyboard or a screen reader reaches. */}
      <button
        type="button"
        aria-label="Show the body preview"
        aria-expanded={false}
        onClick={(e) => {
          haptics.tap()
          bodyDock.setOpen(true)
          e.currentTarget.closest('main')?.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
        }}
        className="absolute inset-0 rounded-2xl active:bg-ink/10"
      />
    </div>
  )
}
