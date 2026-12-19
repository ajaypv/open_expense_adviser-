import { createContext, useContext } from 'react'

/**
 * Whether the thing a picture is on is the one being looked at. A row of cards has many pictures that move; only the card in the middle
 * should be running, and the ones at its edges (and further) stand still, drawn once. True where nothing says otherwise.
 */
export const LiveContext = createContext(true)
export const useLive = () => useContext(LiveContext)
