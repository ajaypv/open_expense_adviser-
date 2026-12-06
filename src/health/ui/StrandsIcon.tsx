/**
 * The AI mark: three flowing strands, a still drawing of the animated strands the AI page and the chat show. It takes the colour of the
 * text around it and the same props as a lucide icon, so it can stand in wherever one was used for the AI.
 */
import type { LucideProps } from 'lucide-react'

export function StrandsIcon({ size = 20, strokeWidth = 2, absoluteStrokeWidth: _abs, color, ...rest }: LucideProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color ?? 'currentColor'}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      <path d="M2 8c3.2-5 6.2-5 9.4-.5S17.6 12.6 22 6.5" />
      <path d="M2 13.5c3.2-5 6.2-5 9.4-.5s6.2 4.6 10.6-1.5" />
      <path d="M2 19c3.2-5 6.2-5 9.4-.5s6.2 4.6 10.6-1.5" />
    </svg>
  )
}
