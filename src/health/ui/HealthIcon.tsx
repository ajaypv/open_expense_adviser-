import {
  Activity, Bed, Beef, BatteryCharging, Bike, Brain, Briefcase, Camera, Candy, Check, ChevronRight, CircleHelp, Copy, Droplet, Dumbbell, Ellipsis,
  FileText, Flame, Flower2, Footprints, Gauge, Heart, HeartPulse, House, Images, Info, MapPin, Maximize2, Medal, MessageSquare, Moon,
  Mountain, Percent, PersonStanding, Plus, RefreshCw, Ruler, Scale, Search, SendHorizontal, Shield, Thermometer, Timer,
  Minimize2, Play, Scan, Trash2, TrendingUp, Utensils, Vibrate, Waves, Wind, X, Zap, type LucideProps,
} from 'lucide-react'
import type { ComponentType } from 'react'
import type { IconName } from './icons'
import { StrandsIcon } from './StrandsIcon'

// The AI icons ('sparkles', 'assistant') are the strands, not a lucide icon, so every AI mark in the app is the same one.
const ICONS: Record<IconName, ComponentType<LucideProps>> = {
  activity: Activity, bed: Bed, bike: Bike, brain: Brain, briefcase: Briefcase, camera: Camera, candy: Candy, check: Check, help: CircleHelp, copy: Copy,
  droplet: Droplet, dumbbell: Dumbbell, more: Ellipsis, flame: Flame, flower: Flower2, steps: Footprints, gauge: Gauge, heart: Heart,
  pulse: HeartPulse, home: House, mountain: Mountain, pin: MapPin, medal: Medal, moon: Moon, walk: PersonStanding, percent: Percent,
  plus: Plus, refresh: RefreshCw, ruler: Ruler, scale: Scale, search: Search, thermo: Thermometer, timer: Timer, trend: TrendingUp,
  food: Utensils, meat: Beef, waves: Waves, wind: Wind, close: X, zap: Zap, battery: BatteryCharging, trash: Trash2, vibrate: Vibrate,
  shield: Shield, info: Info, expand: Maximize2, sparkles: StrandsIcon, assistant: StrandsIcon, file: FileText, chat: MessageSquare, images: Images, send: SendHorizontal,
  chevron: ChevronRight, scan: Scan, shrink: Minimize2, play: Play,
}

/** One of the health icons, drawn at the size of the text around it unless a size is given. */
export function HealthIcon({ name, size = 20, className }: { name: IconName; size?: number; className?: string }) {
  const Glyph = ICONS[name]
  return <Glyph size={size} className={className} aria-hidden="true" focusable="false" />
}
