import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** Joins class names and lets a later Tailwind class win over an earlier one (what the shadcn and AI Elements components expect). */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
