import { createContext, useContext } from 'react'

/**
 * Where pop-ups of the shadcn parts (menus, the model picker, tooltips) are drawn. The chat sheet is a native <dialog>, which sits above
 * everything else on the page, so a pop-up put at the end of <body> would be hidden behind it: they are drawn inside the sheet instead.
 */
export const PortalRoot = createContext<HTMLElement | null>(null)
export const usePortalRoot = () => useContext(PortalRoot) ?? undefined
