import { useHealth } from '../HealthProvider'

/**
 * A number that changes when what the person logged has (a meal, a check-in answer, a goal, a place). A card that draws logged data
 * calls this, so it is drawn again when it changes, even if the screen above it did not pass anything new.
 */
export const useVersion = () => useHealth().version
