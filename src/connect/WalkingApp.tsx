import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { refreshLive, useLivePlace } from './livePlace';
import { describeCode } from './skyOfDay';
import { fetchRealSvgMap, type RealSvgMapData } from './realSvgMap';
import {
  motion,
  AnimatePresence,
  LayoutGroup,
  useMotionValue,
  useTransform,
  useSpring,
  useReducedMotion,
  animate,
} from 'motion/react';
import {
  MapPin,
  BarChart2,
  MessageCircle,
  Store,
  Navigation,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Users,
  Sparkles,
  Grid,
  Compass,
  Plus,
  Send,
  Menu,
  Search,
} from 'lucide-react';

// ============================================================================
// TYPES & DATA
// ============================================================================

type TabId = 'map' | 'leaderboard' | 'chats' | 'shop';
type PeriodId = 'Week' | 'Month' | 'Year';
type BadgeViewMode = 'circle' | 'loose' | 'fan';

interface Friend {
  id: string;
  name: string;
  isYou?: boolean;
  colTop: string;
  colMid: string;
  colText: string;
  km: Record<PeriodId, number>;
  mapPos: { x: number; y: number };
  walkAway: string;
  statusNote: string;
  bubble?: string;
  freeUntil?: string;
  lastMsg?: string;
  lastTime?: string;
  unread?: number;
  freeNearYou?: boolean;
}

interface BadgeItem {
  id: string;
  name: string;
  description: string;
  earned: boolean;
  date?: string;
  progress: number; // 0..100
  howToEarn: string;
}

interface ShopItem {
  id: string;
  name: string;
  cost: number;
  kind: 'bow' | 'round-shades' | 'headphones' | 'heart-shades' | 'star-shades';
}

const FRIENDS: Friend[] = [
  {
    id: 'joan',
    name: 'Joan',
    colTop: '#C4B5FD',
    colMid: '#DDD6FE',
    colText: '#6D28D9',
    km: { Week: 21.4, Month: 78.2, Year: 612.5 },
    mapPos: { x: 185, y: 695 },
    walkAway: '5 min',
    statusNote: 'Same again today?',
    bubble: 'Same again today?',
    freeUntil: '14:30',
    lastMsg: 'Same again today?',
    lastTime: '9:36',
    unread: 1,
  },
  {
    id: 'leo',
    name: 'Leo',
    colTop: '#38BDF8',
    colMid: '#7DD3FC',
    colText: '#0369A1',
    km: { Week: 18.9, Month: 84.6, Year: 540.0 },
    mapPos: { x: 64, y: 648 },
    walkAway: '6 min',
    statusNote: 'You. Show-off',
    freeUntil: '15:00',
    lastMsg: 'You. Show-off',
    lastTime: '9:12',
  },
  {
    id: 'tola',
    name: 'Tola',
    colTop: '#FCD34D',
    colMid: '#FDE68A',
    colText: '#A16207',
    km: { Week: 16.2, Month: 69.0, Year: 488.3 },
    mapPos: { x: 274, y: 408 },
    walkAway: '6 min',
    statusNote: 'Two laps of the lake, then coffee.',
    freeNearYou: true,
  },
  {
    id: 'marcus',
    name: 'Marcus',
    colTop: '#6EE7B7',
    colMid: '#A7F3D0',
    colText: '#047857',
    km: { Week: 14.1, Month: 54.4, Year: 421.0 },
    mapPos: { x: 112, y: 382 },
    walkAway: '6 min',
    statusNote: "Behaving itself. Don't tell it I said...",
    lastMsg: "Behaving itself. Don't tell it I said...",
    lastTime: '8:40',
  },
  {
    id: 'callum',
    name: 'Callum',
    colTop: '#FB923C',
    colMid: '#FDBA74',
    colText: '#C2410C',
    km: { Week: 12.0, Month: 61.5, Year: 510.2 },
    mapPos: { x: 95, y: 510 },
    walkAway: '2 min',
    statusNote: 'Still warm. Better be quick.',
    bubble: 'Still warm. Better be quick.',
    freeUntil: '13:00',
    lastMsg: 'Still warm. Better be quick.',
    lastTime: 'Now',
  },
  {
    id: 'you',
    name: 'You',
    isYou: true,
    colTop: '#A3E635',
    colMid: '#BEF264',
    colText: '#3F6212',
    km: { Week: 11.6, Month: 66.8, Year: 495.0 },
    mapPos: { x: 188, y: 525 },
    walkAway: 'You',
    statusNote: "I'm free",
  },
  {
    id: 'priya',
    name: 'Priya',
    colTop: '#F472B6',
    colMid: '#F9A8D4',
    colText: '#BE185D',
    km: { Week: 9.8, Month: 42.1, Year: 365.4 },
    mapPos: { x: 222, y: 292 },
    walkAway: '7 min',
    statusNote: 'New round here. Show me about?',
    freeNearYou: true,
  },
  {
    id: 'mina',
    name: 'Mina',
    colTop: '#FDA4AF',
    colMid: '#FECDD3',
    colText: '#BE123C',
    km: { Week: 4.2, Month: 28.4, Year: 215.0 },
    mapPos: { x: 318, y: 632 },
    walkAway: '5 min',
    statusNote: 'Half an hour away from my screen.',
    freeNearYou: true,
  },
  {
    id: 'sam',
    name: 'Sam',
    colTop: '#93C5FD',
    colMid: '#BFDBFE',
    colText: '#1D4ED8',
    km: { Week: 2.8, Month: 19.5, Year: 148.0 },
    mapPos: { x: 298, y: 210 },
    walkAway: '9 min',
    statusNote: 'Coffee walk later?',
  },
  {
    id: 'arjun',
    name: 'Arjun',
    colTop: '#34D399',
    colMid: '#A7F3D0',
    colText: '#047857',
    km: { Week: 14.2, Month: 58.6, Year: 492.0 },
    mapPos: { x: 88, y: 390 },
    walkAway: '4 min',
    statusNote: 'Evening loop near the park?',
    bubble: 'Park loop? 🌳',
    freeNearYou: true,
  },
  {
    id: 'zara',
    name: 'Zara',
    colTop: '#C084FC',
    colMid: '#E9D5FF',
    colText: '#7E22CE',
    km: { Week: 11.5, Month: 47.0, Year: 401.2 },
    mapPos: { x: 300, y: 410 },
    walkAway: '6 min',
    statusNote: 'Music on, walking fast.',
    freeNearYou: true,
  },
  {
    id: 'dev',
    name: 'Dev',
    colTop: '#FB923C',
    colMid: '#FED7AA',
    colText: '#C2410C',
    km: { Week: 8.1, Month: 34.8, Year: 298.5 },
    mapPos: { x: 140, y: 610 },
    walkAway: '8 min',
    statusNote: 'Chai walk after work.',
  },
  {
    id: 'kavya',
    name: 'Kavya',
    colTop: '#FBBF24',
    colMid: '#FDE68A',
    colText: '#B45309',
    km: { Week: 13.0, Month: 51.2, Year: 446.0 },
    mapPos: { x: 265, y: 540 },
    walkAway: '5 min',
    statusNote: 'Golden hour stroll!',
    freeNearYou: true,
  },
  {
    id: 'noah',
    name: 'Noah',
    colTop: '#38BDF8',
    colMid: '#BAE6FD',
    colText: '#0369A1',
    km: { Week: 6.4, Month: 27.1, Year: 230.0 },
    mapPos: { x: 195, y: 215 },
    walkAway: '11 min',
    statusNote: 'Easy 2 km walk today.',
  },
  {
    id: 'tara',
    name: 'Tara',
    colTop: '#F43F5E',
    colMid: '#FECDD3',
    colText: '#BE123C',
    km: { Week: 10.6, Month: 44.5, Year: 382.0 },
    mapPos: { x: 112, y: 510 },
    walkAway: '3 min',
    statusNote: 'Stretching then heading out.',
    bubble: 'Heading out!',
    freeNearYou: true,
  },
];

const BADGES: BadgeItem[] = [
  {
    id: 'first-steps',
    name: 'First steps',
    description: 'Your very first walk with somebody.',
    earned: true,
    date: 'Sat 12 Dec with Callum',
    progress: 100,
    howToEarn: 'Complete a walk with a friend.',
  },
  {
    id: 'early-bird',
    name: 'Early bird',
    description: 'Out of the door before eight.',
    earned: true,
    date: 'Mon 14 Dec',
    progress: 100,
    howToEarn: 'Start a walk before 8:00 AM.',
  },
  {
    id: 'rain-or-shine',
    name: 'Rain or shine',
    description: 'Walked a full kilometre in the rain.',
    earned: true,
    date: 'Tue 15 Dec',
    progress: 100,
    howToEarn: 'Walk 1 km while it is raining.',
  },
  {
    id: 'slow-and-steady',
    name: 'Slow & steady',
    description: 'Kept a gentle pace for 45 minutes.',
    earned: true,
    date: 'Thu 17 Dec',
    progress: 100,
    howToEarn: 'Stroll continuously for 45 minutes.',
  },
  {
    id: 'after-dark',
    name: 'After dark',
    description: 'Set off after the streetlights come on.',
    earned: false,
    progress: 35,
    howToEarn: 'Start 3 evening walks after sunset.',
  },
  {
    id: 'park-hopper',
    name: 'Park hopper',
    description: 'Walk past three parks in one week.',
    earned: false,
    progress: 60,
    howToEarn: 'Visit 3 different parks in 7 days.',
  },
  {
    id: 'century-club',
    name: 'Century club',
    description: 'Walk 100 km in a single month.',
    earned: false,
    progress: 42,
    howToEarn: 'Log 100 km total within a month.',
  },
  {
    id: 'hill-climber',
    name: 'Hill climber',
    description: 'Climb 200 m of elevation on one walk.',
    earned: false,
    progress: 20,
    howToEarn: 'Gain 200 m elevation in one session.',
  },
  {
    id: 'night-owl',
    name: 'Night owl',
    description: 'Finish a walk after 10 pm.',
    earned: false,
    progress: 15,
    howToEarn: 'Complete a late-night walk after 22:00.',
  },
];

const SHOP_ITEMS: ShopItem[] = [
  { id: 'bow', name: 'Pink Bow', cost: 2, kind: 'bow' },
  { id: 'round-shades', name: 'Round Shades', cost: 3, kind: 'round-shades' },
  { id: 'headphones', name: 'Headphones', cost: 14, kind: 'headphones' },
  { id: 'heart-shades', name: 'Heart Shades', cost: 5, kind: 'heart-shades' },
  { id: 'star-shades', name: 'Star Shades', cost: 8, kind: 'star-shades' },
];

// Loose view base anchor coordinates (inside 360x440 stage)
const LOOSE_ANCHORS: { x: number; y: number; r: number }[] = [
  { x: 255, y: 278, r: 44 }, // first-steps (big green caterpillar)
  { x: 312, y: 78, r: 28 }, // early-bird (small robin top right)
  { x: 102, y: 78, r: 34 }, // rain-or-shine (frog top left)
  { x: 224, y: 158, r: 42 }, // slow-and-steady (snail mid right)
  { x: 104, y: 368, r: 36 }, // after-dark (bottom left)
  { x: 105, y: 230, r: 48 }, // park-hopper (dog mid left)
  { x: 316, y: 210, r: 24 }, // century-club (bunny far right)
  { x: 236, y: 396, r: 28 }, // hill-climber (bottom center)
  { x: 318, y: 350, r: 26 }, // night-owl (bottom right)
];

// ============================================================================
// UTILITY HOOKS
// ============================================================================

function useBlink(seed: number, disabled: boolean) {
  const [blinking, setBlinking] = useState(false);
  useEffect(() => {
    if (disabled) {
      setBlinking(false);
      return;
    }
    let timer1: number;
    let timer2: number;
    const schedule = () => {
      const delay = 3000 + ((seed * 1371 + Math.random() * 3000) % 3000);
      timer1 = window.setTimeout(() => {
        setBlinking(true);
        timer2 = window.setTimeout(() => {
          setBlinking(false);
          schedule();
        }, 140);
      }, delay);
    };
    schedule();
    return () => {
      window.clearTimeout(timer1);
      window.clearTimeout(timer2);
    };
  }, [seed, disabled]);
  return blinking;
}

function RollingNumber({
  value,
  decimals = 0,
  suffix = '',
  className = '',
  reducedMotion = false,
}: {
  value: number;
  decimals?: number;
  suffix?: string;
  className?: string;
  reducedMotion?: boolean;
}) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    if (reducedMotion) {
      setDisplay(value);
      prevRef.current = value;
      return;
    }
    const controls = animate(prevRef.current, value, {
      duration: 0.48,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplay(latest),
    });
    prevRef.current = value;
    return () => controls.stop();
  }, [value, reducedMotion]);

  return (
    <span className={className}>
      {decimals > 0 ? display.toFixed(decimals) : Math.round(display)}
      {suffix}
    </span>
  );
}

// ============================================================================
// HAND-DRAWN SVG STICKERS: EYES, 9 HEADS, 9 BADGES, SHOP ITEMS
// ============================================================================

function StickerEyes({
  cx1 = 41,
  cx2 = 59,
  cy = 52,
  rx = 7.2,
  ry = 11.5,
  gazeX = 0,
  gazeY = 0,
  blinking = false,
  sleeping = false,
}: {
  cx1?: number;
  cx2?: number;
  cy?: number;
  rx?: number;
  ry?: number;
  gazeX?: number;
  gazeY?: number;
  blinking?: boolean;
  sleeping?: boolean;
}) {
  if (sleeping) {
    return (
      <g stroke="#7B828D" strokeWidth="2.8" fill="none" strokeLinecap="round">
        <path d={`M ${cx1 - 5.5} ${cy} Q ${cx1} ${cy + 5} ${cx1 + 5.5} ${cy}`} />
        <path d={`M ${cx2 - 5.5} ${cy} Q ${cx2} ${cy + 5} ${cx2 + 5.5} ${cy}`} />
      </g>
    );
  }
  const gx = Math.max(-2.6, Math.min(2.6, gazeX));
  const gy = Math.max(-2.2, Math.min(2.2, gazeY));
  return (
    <g
      style={{
        transformOrigin: `${(cx1 + cx2) / 2}px ${cy}px`,
        transform: blinking ? 'scaleY(0.12)' : 'scaleY(1)',
        transition: 'transform 85ms ease-in-out',
      }}
    >
      {/* Left eye */}
      <ellipse cx={cx1} cy={cy} rx={rx} ry={ry} fill="#FFFFFF" stroke="#18120F" strokeWidth="1.6" />
      <ellipse cx={cx1 + 1.1 + gx} cy={cy + 0.5 + gy} rx={rx * 0.56} ry={ry * 0.68} fill="#1C1410" />
      <circle cx={cx1 + 2.4 + gx * 0.7} cy={cy - 3.6 + gy * 0.5} r={1.8} fill="#FFFFFF" />
      {/* Right eye */}
      <ellipse cx={cx2} cy={cy} rx={rx} ry={ry} fill="#FFFFFF" stroke="#18120F" strokeWidth="1.6" />
      <ellipse cx={cx2 + 1.1 + gx} cy={cy + 0.5 + gy} rx={rx * 0.56} ry={ry * 0.68} fill="#1C1410" />
      <circle cx={cx2 + 2.4 + gx * 0.7} cy={cy - 3.6 + gy * 0.5} r={1.8} fill="#FFFFFF" />
    </g>
  );
}

function HeadSticker({
  friendId,
  size = 64,
  gazeX = 0,
  gazeY = 0,
  wornBadgeId = null,
  equippedShopItem = null,
  reducedMotion = false,
  className = '',
}: {
  friendId: string;
  size?: number;
  gazeX?: number;
  gazeY?: number;
  wornBadgeId?: string | null;
  equippedShopItem?: ShopItem['kind'] | null;
  reducedMotion?: boolean;
  className?: string;
}) {
  const seed = friendId.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  const blinking = useBlink(seed, reducedMotion);

  const renderFace = () => {
    switch (friendId) {
      case 'you':
        return (
          <>
            {/* Ears & gold hoops */}
            <circle cx="20" cy="60" r="8" fill="#7C3A1D" />
            <circle cx="80" cy="60" r="8" fill="#7C3A1D" />
            <circle cx="19" cy="68" r="5" fill="none" stroke="#FACC15" strokeWidth="3" />
            <circle cx="81" cy="68" r="5" fill="none" stroke="#FACC15" strokeWidth="3" />
            {/* Hair puffs */}
            <circle cx="24" cy="54" r="11" fill="#23140E" />
            <circle cx="76" cy="54" r="11" fill="#23140E" />
            {/* Face */}
            <ellipse cx="50" cy="60" rx="28" ry="26" fill="#7C3A1D" />
            {/* Cheeks */}
            <ellipse cx="30" cy="65" rx="5.5" ry="3.2" fill="#B45339" opacity="0.65" />
            <ellipse cx="70" cy="65" rx="5.5" ry="3.2" fill="#B45339" opacity="0.65" />
            {/* Smile */}
            <path d="M 38 69 Q 50 81 62 69 Z" fill="#FFFFFF" stroke="#2D150A" strokeWidth="1.5" strokeLinejoin="round" />
            {/* Eyes */}
            <StickerEyes cx1={40} cx2={60} cy={56} rx={7} ry={10.5} gazeX={gazeX} gazeY={gazeY} blinking={blinking} />
            {/* Green Bucket Hat */}
            <path d="M 14 48 Q 50 32 86 48 Q 89 53 82 54 Q 50 42 18 54 Q 11 53 14 48 Z" fill="#8CD926" stroke="#65A30D" strokeWidth="1.4" />
            <path d="M 24 44 C 24 20, 76 20, 76 44 Z" fill="#A3E635" stroke="#65A30D" strokeWidth="1.4" />
            <path d="M 25 39 Q 50 33 75 39" fill="none" stroke="#65A30D" strokeWidth="2.6" />
            {/* Optional pinned badge on hat */}
            {wornBadgeId && (
              <g transform="translate(54, 16) scale(0.28)">
                <BadgeArt badgeId={wornBadgeId} earned={true} gazeX={0} gazeY={0} blinking={false} />
              </g>
            )}
            {/* Optional equipped shop accessory */}
            {equippedShopItem === 'bow' && (
              <g transform="translate(18, 22) scale(0.45)">
                <path d="M22 25 C6 10, 6 42, 22 28 C38 42, 38 10, 22 25 Z" fill="#F472B6" stroke="#BE185D" strokeWidth="3" />
                <circle cx="22" cy="26" r="5" fill="#EC4899" />
              </g>
            )}
            {equippedShopItem === 'round-shades' && (
              <g stroke="#111111" strokeWidth="3">
                <circle cx="40" cy="56" r="10.5" fill="#18181B" fillOpacity="0.82" />
                <circle cx="60" cy="56" r="10.5" fill="#18181B" fillOpacity="0.82" />
                <line x1="50.5" y1="56" x2="49.5" y2="56" />
              </g>
            )}
            {equippedShopItem === 'heart-shades' && (
              <g>
                <path d="M39 64 C32 58, 28 52, 33 48 C36 46, 39 49, 39 51 C39 49, 42 46, 45 48 C50 52, 46 58, 39 64 Z" fill="#F43F5E" fillOpacity="0.82" stroke="#FFFFFF" strokeWidth="2" />
                <path d="M61 64 C54 58, 50 52, 55 48 C58 46, 61 49, 61 51 C61 49, 64 46, 67 48 C72 52, 68 58, 61 64 Z" fill="#F43F5E" fillOpacity="0.82" stroke="#FFFFFF" strokeWidth="2" />
                <line x1="48" y1="53" x2="52" y2="53" stroke="#FFFFFF" strokeWidth="2.2" />
              </g>
            )}
            {equippedShopItem === 'star-shades' && (
              <g>
                <polygon points="39,45 42,52 49,52 43,56 45,63 39,59 33,63 35,56 29,52 36,52" fill="#FACC15" fillOpacity="0.85" stroke="#CA8A04" strokeWidth="1.8" />
                <polygon points="61,45 64,52 71,52 65,56 67,63 61,59 55,63 57,56 51,52 58,52" fill="#FACC15" fillOpacity="0.85" stroke="#CA8A04" strokeWidth="1.8" />
                <line x1="48" y1="54" x2="52" y2="54" stroke="#CA8A04" strokeWidth="2" />
              </g>
            )}
            {equippedShopItem === 'headphones' && (
              <g>
                <path d="M 18 54 C 18 14, 82 14, 82 54" fill="none" stroke="#6366F1" strokeWidth="6" strokeLinecap="round" />
                <rect x="11" y="48" width="12" height="22" rx="6" fill="#EC4899" stroke="#4338CA" strokeWidth="2" />
                <rect x="77" y="48" width="12" height="22" rx="6" fill="#EC4899" stroke="#4338CA" strokeWidth="2" />
              </g>
            )}
          </>
        );
      case 'callum':
        return (
          <>
            {/* Top bun + hair stick */}
            <line x1="40" y1="22" x2="72" y2="14" stroke="#FBBF24" strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="50" cy="21" r="13" fill="#EA580C" />
            {/* Ginger hair & fluffy beard */}
            <circle cx="50" cy="54" r="32" fill="#F97316" />
            <circle cx="24" cy="58" r="12" fill="#F97316" />
            <circle cx="76" cy="58" r="12" fill="#F97316" />
            <circle cx="34" cy="74" r="13" fill="#F97316" />
            <circle cx="66" cy="74" r="13" fill="#F97316" />
            <circle cx="50" cy="78" r="14" fill="#F97316" />
            {/* Face window */}
            <ellipse cx="50" cy="52" rx="22" ry="18" fill="#FED7AA" />
            <ellipse cx="34" cy="57" rx="4.5" ry="2.8" fill="#FB7185" opacity="0.55" />
            <ellipse cx="66" cy="57" rx="4.5" ry="2.8" fill="#FB7185" opacity="0.55" />
            {/* Smile in beard */}
            <path d="M 41 66 Q 50 75 59 66 Z" fill="#FFFFFF" />
            <StickerEyes cx1={42} cx2={58} cy={50} rx={6.5} ry={10} gazeX={gazeX} gazeY={gazeY} blinking={blinking} />
          </>
        );
      case 'joan':
        return (
          <>
            {/* Lilac curls */}
            <circle cx="26" cy="40" r="16" fill="#D8B4FE" />
            <circle cx="74" cy="40" r="16" fill="#D8B4FE" />
            <circle cx="50" cy="28" r="18" fill="#D8B4FE" />
            <circle cx="35" cy="30" r="15" fill="#E9D5FF" />
            <circle cx="65" cy="30" r="15" fill="#E9D5FF" />
            <circle cx="24" cy="58" r="13" fill="#C084FC" />
            <circle cx="76" cy="58" r="13" fill="#C084FC" />
            {/* Face */}
            <ellipse cx="50" cy="58" rx="24" ry="23" fill="#F3D0B5" />
            <path d="M 42 69 Q 50 76 58 69" fill="none" stroke="#4C1D95" strokeWidth="2.8" strokeLinecap="round" />
            <StickerEyes cx1={41} cx2={59} cy={55} rx={6.2} ry={9.5} gazeX={gazeX} gazeY={gazeY} blinking={blinking} />
            {/* Purple glasses */}
            <circle cx="40" cy="56" r="11" fill="none" stroke="#7E22CE" strokeWidth="3.2" />
            <circle cx="60" cy="56" r="11" fill="none" stroke="#7E22CE" strokeWidth="3.2" />
            <line x1="51" y1="56" x2="49" y2="56" stroke="#7E22CE" strokeWidth="3.2" />
          </>
        );
      case 'leo':
        return (
          <>
            {/* Spiky navy hair */}
            <path d="M 22 44 L 28 20 L 42 28 L 54 16 L 66 28 L 78 22 L 78 44 Z" fill="#1E293B" />
            {/* Face */}
            <ellipse cx="50" cy="58" rx="26" ry="24" fill="#7DD3FC" />
            {/* Pink sweatband */}
            <path d="M 23 42 Q 50 35 77 42 L 76 50 Q 50 43 24 50 Z" fill="#EC4899" />
            <path d="M 24 46 Q 50 39 76 46" fill="none" stroke="#FBCFE8" strokeWidth="2" />
            <StickerEyes cx1={41} cx2={59} cy={56} rx={6.5} ry={10} gazeX={gazeX} gazeY={gazeY} blinking={blinking} />
            {/* Tongue & Mustache */}
            <ellipse cx="50" cy="76" rx="6" ry="7" fill="#F43F5E" />
            <path d="M 28 70 Q 39 62 50 69 Q 61 62 72 70 Q 60 76 50 71 Q 40 76 28 70 Z" fill="#1E3A8A" />
          </>
        );
      case 'tola':
        return (
          <>
            {/* Yellow headwrap */}
            <ellipse cx="50" cy="36" rx="28" ry="20" fill="#FACC15" />
            <ellipse cx="50" cy="24" rx="14" ry="9" fill="#F472B6" />
            <path d="M 24 40 Q 50 30 76 40" fill="none" stroke="#EAB308" strokeWidth="3" />
            {/* Face */}
            <ellipse cx="50" cy="60" rx="25" ry="23" fill="#6B3117" />
            <circle cx="24" cy="64" r="4" fill="#FDE047" />
            <circle cx="76" cy="64" r="4" fill="#FDE047" />
            <path d="M 40 70 Q 50 79 60 70 Z" fill="#FFFFFF" />
            <StickerEyes cx1={41} cx2={59} cy={56} rx={6.5} ry={9.8} gazeX={gazeX} gazeY={gazeY} blinking={blinking} />
          </>
        );
      case 'marcus':
        return (
          <>
            {/* Green cap */}
            <path d="M 22 46 C 22 20, 78 20, 78 46 Z" fill="#16A34A" />
            <path d="M 50 38 L 84 44 L 82 51 L 48 47 Z" fill="#92400E" />
            {/* Face */}
            <ellipse cx="50" cy="58" rx="25" ry="23" fill="#78350F" />
            {/* White fluffy beard */}
            <path d="M 24 62 Q 26 86 50 86 Q 74 86 76 62 Q 62 70 50 67 Q 38 70 24 62 Z" fill="#E2E8F0" />
            <path d="M 43 72 Q 50 78 57 72" fill="none" stroke="#475569" strokeWidth="2.5" strokeLinecap="round" />
            <StickerEyes cx1={41} cx2={59} cy={54} rx={6.5} ry={9.8} gazeX={gazeX} gazeY={gazeY} blinking={blinking} />
          </>
        );
      case 'priya':
        return (
          <>
            {/* Dark flowing hair */}
            <path d="M 22 50 C 20 20, 80 20, 78 50 L 82 78 Q 50 86 18 78 Z" fill="#1F2937" />
            {/* Face */}
            <ellipse cx="50" cy="58" rx="23" ry="23" fill="#A1552B" />
            <path d="M 41 69 Q 50 77 59 69 Z" fill="#FFFFFF" />
            <StickerEyes cx1={41} cx2={59} cy={55} rx={6.2} ry={9.5} gazeX={gazeX} gazeY={gazeY} blinking={blinking} />
            {/* Pink tinted shades */}
            <rect x="28" y="45" width="20" height="17" rx="8" fill="#EC4899" fillOpacity="0.35" stroke="#EC4899" strokeWidth="3" />
            <rect x="52" y="45" width="20" height="17" rx="8" fill="#EC4899" fillOpacity="0.35" stroke="#EC4899" strokeWidth="3" />
            <line x1="48" y1="53" x2="52" y2="53" stroke="#EC4899" strokeWidth="3" />
          </>
        );
      case 'mina':
        return (
          <>
            {/* Black bob hair */}
            <path d="M 20 56 C 18 20, 82 20, 80 56 L 80 76 L 20 76 Z" fill="#18181B" />
            {/* Face */}
            <ellipse cx="50" cy="58" rx="23" ry="22" fill="#FDE2CC" />
            {/* Bangs + pink clip */}
            <path d="M 26 44 Q 50 38 74 44 L 74 30 Q 50 22 26 30 Z" fill="#18181B" />
            <rect x="60" y="34" width="11" height="4" rx="2" fill="#F472B6" transform="rotate(-12 65 36)" />
            <StickerEyes cx1={41} cx2={59} cy={55} rx={6.2} ry={9.5} gazeX={gazeX} gazeY={gazeY} blinking={blinking} />
            {/* Red-orange glasses */}
            <circle cx="40" cy="55" r="10.5" fill="none" stroke="#F97316" strokeWidth="3" />
            <circle cx="60" cy="55" r="10.5" fill="none" stroke="#F97316" strokeWidth="3" />
            {/* Pink bubblegum */}
            <circle cx="57" cy="70" r="8.5" fill="#F472B6" stroke="#DB2777" strokeWidth="1.5" />
            <circle cx="54" cy="67" r="2.2" fill="#FFFFFF" opacity="0.8" />
          </>
        );
      case 'arjun':
        return (
          <>
            {/* Curly dark hair + coral cap backwards */}
            <circle cx="50" cy="40" r="28" fill="#1F1D1B" />
            <path d="M 24 42 C 24 22, 76 22, 76 42 Z" fill="#10B981" />
            <path d="M 64 38 L 86 41 L 84 47 L 64 44 Z" fill="#047857" />
            <ellipse cx="50" cy="58" rx="24" ry="23" fill="#B5754A" />
            {/* Short trimmed beard */}
            <path d="M 30 64 Q 50 84 70 64 Q 68 79 50 81 Q 32 79 30 64 Z" fill="#1F1D1B" opacity="0.85" />
            <StickerEyes cx1={41} cx2={59} cy={53} rx={6} ry={9} gazeX={gazeX} gazeY={gazeY} blinking={blinking} />
            <path d="M 41 66 Q 50 72 59 66" fill="none" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
          </>
        );
      case 'zara':
        return (
          <>
            {/* Twin puffs / afro hair */}
            <circle cx="28" cy="28" r="14" fill="#271D1A" />
            <circle cx="72" cy="28" r="14" fill="#271D1A" />
            <circle cx="50" cy="42" r="26" fill="#271D1A" />
            {/* Lilac headphones */}
            <path d="M 21 54 C 21 16, 79 16, 79 54" fill="none" stroke="#A855F7" strokeWidth="5.5" />
            <rect x="16" y="45" width="11" height="20" rx="5.5" fill="#9333EA" />
            <rect x="73" y="45" width="11" height="20" rx="5.5" fill="#9333EA" />
            <ellipse cx="50" cy="58" rx="24" ry="23" fill="#8C5230" />
            {/* Gold hoops */}
            <circle cx="25" cy="64" r="4.5" fill="none" stroke="#FBBF24" strokeWidth="2.2" />
            <circle cx="75" cy="64" r="4.5" fill="none" stroke="#FBBF24" strokeWidth="2.2" />
            <StickerEyes cx1={41} cx2={59} cy={54} rx={6} ry={9} gazeX={gazeX} gazeY={gazeY} blinking={blinking} />
            <path d="M 42 68 Q 50 74 58 68" fill="none" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" />
          </>
        );
      case 'dev':
        return (
          <>
            {/* Swept dark hair */}
            <path d="M 24 52 C 20 20, 78 16, 78 50 Q 62 32 24 52 Z" fill="#18181B" />
            <ellipse cx="50" cy="58" rx="24" ry="22" fill="#C98A5B" />
            <StickerEyes cx1={41} cx2={59} cy={54} rx={5.8} ry={8.8} gazeX={gazeX} gazeY={gazeY} blinking={blinking} />
            {/* Round tortoise glasses */}
            <circle cx="40" cy="54" r="10" fill="none" stroke="#7C2D12" strokeWidth="2.8" />
            <circle cx="60" cy="54" r="10" fill="none" stroke="#7C2D12" strokeWidth="2.8" />
            <line x1="50" y1="54" x2="50" y2="54" stroke="#7C2D12" strokeWidth="2.8" />
            {/* Mustache + grin */}
            <path d="M 40 66 Q 45 62 50 65 Q 55 62 60 66" fill="none" stroke="#18181B" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M 43 72 Q 50 76 57 72" fill="none" stroke="#3B2314" strokeWidth="2.3" strokeLinecap="round" />
          </>
        );
      case 'kavya':
        return (
          <>
            {/* High messy bun + golden hairband */}
            <circle cx="50" cy="19" r="12" fill="#231815" />
            <circle cx="50" cy="48" r="27" fill="#231815" />
            <ellipse cx="50" cy="58" rx="23" ry="22" fill="#D89B6C" />
            <path d="M 27 45 Q 50 31 73 45" fill="none" stroke="#F59E0B" strokeWidth="6" strokeLinecap="round" />
            <circle cx="50" cy="45" r="2.2" fill="#F43F5E" />
            <StickerEyes cx1={41} cx2={59} cy={55} rx={6} ry={9} gazeX={gazeX} gazeY={gazeY} blinking={blinking} />
            <path d="M 42 68 Q 50 75 58 68" fill="none" stroke="#7C2D12" strokeWidth="2.4" strokeLinecap="round" />
            {/* Rosy cheeks */}
            <ellipse cx="33" cy="64" rx="4.5" ry="2.8" fill="#FB7185" opacity="0.45" />
            <ellipse cx="67" cy="64" rx="4.5" ry="2.8" fill="#FB7185" opacity="0.45" />
          </>
        );
      case 'noah':
        return (
          <>
            {/* Warm wavy brown hair */}
            <path d="M 22 50 C 20 18, 80 18, 78 50 Q 65 30 50 36 Q 36 28 22 50 Z" fill="#6B4423" />
            <ellipse cx="50" cy="58" rx="24" ry="22" fill="#F6D0B1" />
            {/* Sporty sky-blue sunglasses pushed on forehead */}
            <rect x="29" y="34" width="18" height="10" rx="4" fill="#0EA5E9" stroke="#0369A1" strokeWidth="1.5" />
            <rect x="53" y="34" width="18" height="10" rx="4" fill="#0EA5E9" stroke="#0369A1" strokeWidth="1.5" />
            <line x1="47" y1="39" x2="53" y2="39" stroke="#0369A1" strokeWidth="2" />
            <StickerEyes cx1={41} cx2={59} cy={56} rx={6} ry={9} gazeX={gazeX} gazeY={gazeY} blinking={blinking} />
            <path d="M 42 69 Q 50 75 58 69" fill="none" stroke="#451A03" strokeWidth="2.4" strokeLinecap="round" />
          </>
        );
      case 'tara':
        return (
          <>
            {/* Long auburn hair */}
            <path d="M 18 62 C 16 18, 84 18, 82 62 L 82 82 L 18 82 Z" fill="#9A3412" />
            {/* Rose visor / headband */}
            <ellipse cx="50" cy="58" rx="23" ry="22" fill="#FAD3B8" />
            <path d="M 25 41 Q 50 31 75 41" fill="none" stroke="#F43F5E" strokeWidth="7" strokeLinecap="round" />
            <StickerEyes cx1={41} cx2={59} cy={55} rx={6.1} ry={9.2} gazeX={gazeX} gazeY={gazeY} blinking={blinking} />
            {/* Freckles */}
            <circle cx="33" cy="63" r="1.2" fill="#B45309" opacity="0.6" />
            <circle cx="37" cy="65" r="1.2" fill="#B45309" opacity="0.6" />
            <circle cx="63" cy="65" r="1.2" fill="#B45309" opacity="0.6" />
            <circle cx="67" cy="63" r="1.2" fill="#B45309" opacity="0.6" />
            <path d="M 43 68 Q 50 76 57 68" fill="none" stroke="#7C2D12" strokeWidth="2.4" strokeLinecap="round" />
          </>
        );
      default:
        return (
          <>
            {/* Sam: Blue & yellow beanie */}
            <path d="M 24 46 C 24 18, 76 18, 76 46 Z" fill="#3B82F6" />
            <circle cx="50" cy="18" r="7" fill="#FACC15" />
            <rect x="22" y="38" width="56" height="10" rx="5" fill="#FACC15" />
            <ellipse cx="50" cy="60" rx="24" ry="22" fill="#D98A54" />
            <path d="M 40 70 Q 50 78 60 70" fill="none" stroke="#1E293B" strokeWidth="2.8" strokeLinecap="round" />
            <StickerEyes cx1={41} cx2={59} cy={56} rx={6.2} ry={9.5} gazeX={gazeX} gazeY={gazeY} blinking={blinking} />
          </>
        );
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={`select-none overflow-visible ${className}`}
      style={{ filter: 'drop-shadow(0 5px 8px rgba(0,0,0,0.16))' }}
    >
      {/* Thick white sticker backing silhouette */}
      <g stroke="#FFFFFF" strokeWidth="12" strokeLinejoin="round" strokeLinecap="round" fill="#FFFFFF">
        {friendId === 'callum' ? (
          <>
            <circle cx="50" cy="21" r="13" />
            <circle cx="50" cy="56" r="34" />
            <circle cx="50" cy="76" r="16" />
          </>
        ) : friendId === 'you' ? (
          <>
            <path d="M 14 48 Q 50 32 86 48 Q 89 53 82 54 Q 50 42 18 54 Q 11 53 14 48 Z" />
            <path d="M 24 44 C 24 20, 76 20, 76 44 Z" />
            <ellipse cx="50" cy="60" rx="30" ry="26" />
          </>
        ) : (
          <circle cx="50" cy="54" r="34" />
        )}
      </g>
      {renderFace()}
    </svg>
  );
}

function BadgeArt({
  badgeId,
  earned,
  gazeX = 0,
  gazeY = 0,
  blinking = false,
}: {
  badgeId: string;
  earned: boolean;
  gazeX?: number;
  gazeY?: number;
  blinking?: boolean;
}) {
  switch (badgeId) {
    case 'first-steps':
      return (
        <>
          {/* Hot pink scalloped patch */}
          <path
            d="M 20 35 C 20 14, 80 14, 82 36 C 95 48, 92 78, 72 86 C 52 94, 24 90, 16 72 C 8 56, 12 42, 20 35 Z"
            fill="#F43F85"
            stroke="#FFFFFF"
            strokeWidth="8"
          />
          <path
            d="M 23 37 C 23 19, 77 19, 79 38 C 90 48, 87 74, 70 81 C 52 88, 28 85, 20 70 C 14 57, 17 44, 23 37 Z"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.8"
            strokeDasharray="4 4"
            opacity="0.8"
          />
          {/* Caterpillar body segments */}
          <circle cx="72" cy="66" r="12" fill="#65A30D" />
          <circle cx="62" cy="68" r="14" fill="#84CC16" />
          {/* Little red rainboots */}
          <path d="M 42 74 L 42 84 L 50 84 L 50 80 L 46 80 L 46 74 Z" fill="#EF4444" />
          <path d="M 55 75 L 55 85 L 64 85 L 64 81 L 60 81 L 60 75 Z" fill="#EF4444" />
          <path d="M 68 72 L 68 81 L 76 81 L 76 77 L 72 77 L 72 72 Z" fill="#EF4444" />
          {/* Antennae */}
          <path d="M 38 30 L 30 16" stroke="#84CC16" strokeWidth="4" strokeLinecap="round" />
          <circle cx="30" cy="16" r="4.5" fill="#FACC15" />
          <path d="M 54 28 L 62 15" stroke="#84CC16" strokeWidth="4" strokeLinecap="round" />
          <circle cx="62" cy="15" r="4.5" fill="#FACC15" />
          {/* Caterpillar Head */}
          <circle cx="46" cy="52" r="24" fill="#A3E635" stroke="#65A30D" strokeWidth="1.5" />
          <ellipse cx="29" cy="58" rx="4.5" ry="3" fill="#F472B6" />
          <ellipse cx="63" cy="58" rx="4.5" ry="3" fill="#F472B6" />
          <path d="M 35 62 Q 46 72 57 62" fill="none" stroke="#1E3A1E" strokeWidth="2.8" strokeLinecap="round" />
          <StickerEyes cx1={38} cx2={54} cy={49} rx={6.4} ry={10.2} gazeX={gazeX} gazeY={gazeY} blinking={blinking} />
        </>
      );
    case 'early-bird':
      return (
        <>
          {/* Scalloped sunburst yellow patch */}
          <circle cx="50" cy="52" r="39" fill="#FACC15" stroke="#FFFFFF" strokeWidth="8" />
          <circle cx="50" cy="52" r="33" fill="none" stroke="#CA8A04" strokeWidth="1.8" strokeDasharray="4 4" opacity="0.7" />
          {/* Wings */}
          <ellipse cx="24" cy="54" rx="10" ry="15" fill="#7C2D12" transform="rotate(20 24 54)" />
          <ellipse cx="77" cy="54" rx="10" ry="15" fill="#7C2D12" transform="rotate(-20 77 54)" />
          {/* Robin body */}
          <circle cx="50" cy="53" r="26" fill="#EA580C" />
          <ellipse cx="50" cy="64" rx="19" ry="14" fill="#FDBA74" />
          <path d="M 42 29 L 47 21 L 52 28 L 57 22 L 58 30" fill="#EA580C" />
          {/* Feet */}
          <path d="M 42 78 L 42 84 M 58 78 L 58 84" stroke="#92400E" strokeWidth="3" strokeLinecap="round" />
          <StickerEyes cx1={42} cx2={58} cy={48} rx={6.2} ry={10} gazeX={gazeX} gazeY={gazeY} blinking={blinking} />
          {/* Beak */}
          <polygon points="45,56 55,56 50,64" fill="#FACC15" stroke="#B45309" strokeWidth="1.2" />
        </>
      );
    case 'rain-or-shine':
      return (
        <>
          {/* Blue raindrop patch */}
          <path
            d="M 50 10 C 66 32, 86 46, 86 64 C 86 82, 70 92, 50 92 C 30 92, 14 82, 14 64 C 14 46, 34 32, 50 10 Z"
            fill="#7DD3FC"
            stroke="#FFFFFF"
            strokeWidth="8"
          />
          <path
            d="M 50 17 C 63 35, 80 48, 80 64 C 80 78, 67 86, 50 86 C 33 86, 20 78, 20 64 C 20 48, 37 35, 50 17 Z"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.8"
            strokeDasharray="4 4"
            opacity="0.85"
          />
          {/* Frog face */}
          <circle cx="36" cy="48" r="11" fill="#4ADE80" />
          <circle cx="64" cy="48" r="11" fill="#4ADE80" />
          <ellipse cx="50" cy="64" rx="25" ry="18" fill="#4ADE80" />
          <ellipse cx="32" cy="66" rx="4.5" ry="2.8" fill="#F472B6" />
          <ellipse cx="68" cy="66" rx="4.5" ry="2.8" fill="#F472B6" />
          <path d="M 38 69 Q 50 77 62 69" fill="none" stroke="#14532D" strokeWidth="2.5" strokeLinecap="round" />
          <ellipse cx="54" cy="74" rx="4" ry="4.5" fill="#FB7185" />
          <StickerEyes cx1={40} cx2={60} cy={52} rx={6} ry={9.2} gazeX={gazeX} gazeY={gazeY} blinking={blinking} />
        </>
      );
    case 'slow-and-steady':
      return (
        <>
          {/* Lavender scalloped patch */}
          <rect x="14" y="20" width="72" height="64" rx="30" fill="#E9D5FF" stroke="#FFFFFF" strokeWidth="8" />
          <rect x="20" y="26" width="60" height="52" rx="24" fill="none" stroke="#A855F7" strokeWidth="1.6" strokeDasharray="4 4" opacity="0.6" />
          {/* Spiral shell */}
          <circle cx="58" cy="52" r="22" fill="#A855F7" />
          <circle cx="58" cy="52" r="15" fill="#F472B6" />
          <circle cx="58" cy="52" r="8" fill="#FACC15" />
          {/* Snail body */}
          <path d="M 22 70 Q 22 52 38 56 Q 56 64 78 68 Q 78 78 52 78 Q 22 78 22 70 Z" fill="#FDE047" />
          <line x1="28" y1="54" x2="23" y2="40" stroke="#FDE047" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="36" y1="53" x2="34" y2="39" stroke="#FDE047" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="23" cy="40" r="3.5" fill="#F472B6" />
          <circle cx="34" cy="39" r="3.5" fill="#F472B6" />
          <StickerEyes cx1={32} cx2={45} cy={62} rx={5.2} ry={8} gazeX={gazeX} gazeY={gazeY} blinking={blinking} />
        </>
      );
    case 'after-dark':
      return (
        <>
          <path d="M 20 84 L 20 44 C 20 18, 80 18, 80 44 L 80 84 Z" fill="#E5E7EB" stroke="#FFFFFF" strokeWidth="8" strokeLinejoin="round" />
          <path d="M 25 79 L 25 45 C 25 25, 75 25, 75 45 L 75 79 Z" fill="none" stroke="#9CA3AF" strokeWidth="1.6" strokeDasharray="4 4" />
          {/* Crescent moon */}
          <path d="M 60 28 A 12 12 0 1 0 72 44 A 9 9 0 1 1 60 28 Z" fill="#CBD5E1" />
          {/* Sleeping fox/wolf */}
          <polygon points="32,54 38,34 48,48" fill="#D1D5DB" stroke="#9CA3AF" strokeWidth="1.8" />
          <polygon points="68,54 62,34 52,48" fill="#D1D5DB" stroke="#9CA3AF" strokeWidth="1.8" />
          <ellipse cx="50" cy="62" rx="22" ry="16" fill="#F3F4F6" stroke="#9CA3AF" strokeWidth="1.8" />
          <circle cx="50" cy="67" r="3.2" fill="#9CA3AF" />
          <StickerEyes cx1={41} cx2={59} cy={59} sleeping={!earned} />
        </>
      );
    case 'park-hopper':
      return (
        <>
          <circle cx="50" cy="52" r="38" fill="#E5E7EB" stroke="#FFFFFF" strokeWidth="8" />
          <circle cx="50" cy="52" r="32" fill="none" stroke="#A3E635" strokeWidth="1.8" strokeDasharray="4 4" opacity="0.7" />
          {/* Sleeping puppy */}
          <ellipse cx="24" cy="54" rx="10" ry="18" fill="#CBD5E1" stroke="#9CA3AF" strokeWidth="1.5" />
          <ellipse cx="76" cy="54" rx="10" ry="18" fill="#CBD5E1" stroke="#9CA3AF" strokeWidth="1.5" />
          <circle cx="50" cy="54" r="23" fill="#F3F4F6" stroke="#9CA3AF" strokeWidth="1.5" />
          <ellipse cx="50" cy="64" rx="5.5" ry="4" fill="#9CA3AF" />
          <path d="M 42 71 Q 50 77 58 71" fill="none" stroke="#9CA3AF" strokeWidth="2.2" strokeLinecap="round" />
          <StickerEyes cx1={41} cx2={59} cy={54} sleeping={!earned} />
        </>
      );
    case 'century-club':
      return (
        <>
          <rect x="18" y="18" width="64" height="68" rx="22" fill="#E5E7EB" stroke="#FFFFFF" strokeWidth="8" />
          <rect x="23" y="23" width="54" height="58" rx="18" fill="none" stroke="#9CA3AF" strokeWidth="1.6" strokeDasharray="4 4" />
          {/* Sleeping bunny */}
          <ellipse cx="40" cy="30" rx="6" ry="14" fill="#F3F4F6" stroke="#9CA3AF" strokeWidth="1.6" />
          <ellipse cx="60" cy="30" rx="6" ry="14" fill="#F3F4F6" stroke="#9CA3AF" strokeWidth="1.6" />
          <circle cx="50" cy="52" r="19" fill="#F3F4F6" stroke="#9CA3AF" strokeWidth="1.6" />
          <StickerEyes cx1={42} cx2={58} cy={50} sleeping={!earned} />
          <text x="50" y="79" textAnchor="middle" fontSize="13" fontWeight="800" fill="#9CA3AF">100</text>
        </>
      );
    case 'hill-climber':
      return (
        <>
          <circle cx="50" cy="52" r="38" fill="#E5E7EB" stroke="#FFFFFF" strokeWidth="8" />
          <circle cx="50" cy="52" r="32" fill="none" stroke="#9CA3AF" strokeWidth="1.6" strokeDasharray="4 4" />
          <polygon points="22,74 44,36 66,74" fill="#D1D5DB" stroke="#9CA3AF" strokeWidth="1.5" />
          <polygon points="44,74 62,44 78,74" fill="#E5E7EB" stroke="#9CA3AF" strokeWidth="1.5" />
          <circle cx="50" cy="56" r="16" fill="#F3F4F6" stroke="#9CA3AF" strokeWidth="1.6" />
          <StickerEyes cx1={44} cx2={56} cy={55} sleeping={!earned} />
        </>
      );
    default:
      return (
        <>
          <circle cx="50" cy="52" r="38" fill="#E5E7EB" stroke="#FFFFFF" strokeWidth="8" />
          <circle cx="50" cy="52" r="32" fill="none" stroke="#9CA3AF" strokeWidth="1.6" strokeDasharray="4 4" />
          {/* Sleeping owl */}
          <ellipse cx="50" cy="56" rx="22" ry="20" fill="#F3F4F6" stroke="#9CA3AF" strokeWidth="1.6" />
          <polygon points="46,60 54,60 50,66" fill="#CBD5E1" stroke="#9CA3AF" strokeWidth="1.3" />
          <StickerEyes cx1={41} cx2={59} cy={52} sleeping={!earned} />
        </>
      );
  }
}

function BadgeSticker({
  badge,
  size = 64,
  gazeX = 0,
  gazeY = 0,
  reducedMotion = false,
  className = '',
}: {
  badge: BadgeItem;
  size?: number;
  gazeX?: number;
  gazeY?: number;
  reducedMotion?: boolean;
  className?: string;
}) {
  const seed = badge.id.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  const blinking = useBlink(seed, reducedMotion || !badge.earned);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={`select-none overflow-visible ${className}`}
      style={{
        filter: badge.earned
          ? 'drop-shadow(0 6px 10px rgba(0,0,0,0.16))'
          : 'drop-shadow(0 4px 6px rgba(0,0,0,0.08))',
      }}
    >
      <BadgeArt badgeId={badge.id} earned={badge.earned} gazeX={gazeX} gazeY={gazeY} blinking={blinking} />
    </svg>
  );
}

function ShopItemSVG({ kind, size = 48 }: { kind: ShopItem['kind']; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="overflow-visible drop-shadow-md">
      {kind === 'bow' && (
        <g>
          <path d="M32 32 C10 12, 10 52, 32 35 C54 52, 54 12, 32 32 Z" fill="#F472B6" stroke="#FFFFFF" strokeWidth="3.5" />
          <circle cx="32" cy="33" r="6" fill="#EC4899" stroke="#FFFFFF" strokeWidth="2" />
        </g>
      )}
      {kind === 'round-shades' && (
        <g>
          <circle cx="20" cy="34" r="12" fill="#18181B" stroke="#FFFFFF" strokeWidth="3.5" />
          <circle cx="44" cy="34" r="12" fill="#18181B" stroke="#FFFFFF" strokeWidth="3.5" />
          <line x1="30" y1="34" x2="34" y2="34" stroke="#FFFFFF" strokeWidth="3.5" />
          <path d="M15 30 L21 26" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity="0.5" />
        </g>
      )}
      {kind === 'headphones' && (
        <g>
          <path d="M 14 38 C 14 10, 50 10, 50 38" fill="none" stroke="#6366F1" strokeWidth="6" strokeLinecap="round" />
          <rect x="8" y="32" width="12" height="20" rx="6" fill="#EC4899" stroke="#FFFFFF" strokeWidth="2.5" />
          <rect x="44" y="32" width="12" height="20" rx="6" fill="#EC4899" stroke="#FFFFFF" strokeWidth="2.5" />
        </g>
      )}
      {kind === 'heart-shades' && (
        <g>
          <path d="M20 44 C11 36, 6 28, 12 22 C16 19, 20 23, 20 26 C20 23, 24 19, 28 22 C34 28, 29 36, 20 44 Z" fill="#F43F5E" stroke="#FFFFFF" strokeWidth="2.8" />
          <path d="M44 44 C35 36, 30 28, 36 22 C40 19, 44 23, 44 26 C44 23, 48 19, 52 22 C58 28, 53 36, 44 44 Z" fill="#F43F5E" stroke="#FFFFFF" strokeWidth="2.8" />
          <line x1="30" y1="29" x2="34" y2="29" stroke="#FFFFFF" strokeWidth="3" />
        </g>
      )}
      {kind === 'star-shades' && (
        <g>
          <polygon points="20,18 23,27 32,27 25,33 28,42 20,36 12,42 15,33 8,27 17,27" fill="#FACC15" stroke="#FFFFFF" strokeWidth="2.5" />
          <polygon points="44,18 47,27 56,27 49,33 52,42 44,36 36,42 39,33 32,27 41,27" fill="#FACC15" stroke="#FFFFFF" strokeWidth="2.5" />
          <line x1="29" y1="30" x2="35" y2="30" stroke="#FFFFFF" strokeWidth="3" />
        </g>
      )}
    </svg>
  );
}

// ============================================================================
// MAP BACKGROUND SVG
// ============================================================================

function CityMapBackground({
  areaName,
  weatherText,
  isNight,
  realMap,
  zoom = 1.35,
  animateMap = true,
}: {
  areaName: string;
  weatherText?: string;
  isNight?: boolean;
  realMap?: RealSvgMapData | null;
  zoom?: number;
  animateMap?: boolean;
}) {
  if (realMap) {
    const vbW = 402 / zoom;
    const vbH = 874 / zoom;
    const vbX = (402 - vbW) / 2;
    const vbY = (874 - vbH) / 2;
    const vb = `${vbX.toFixed(1)} ${vbY.toFixed(1)} ${vbW.toFixed(1)} ${vbH.toFixed(1)}`;
    const hasRealWater = realMap.waterPolys.length > 0 || realMap.roads.some((r) => r.kind === 'water');
    return (
      <svg viewBox={vb} preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full object-cover select-none">
        {/* Base ground with soft green park wash */}
        <rect x={vbX - 40} y={vbY - 40} width={vbW + 80} height={vbH + 80} fill={isNight ? '#1E2430' : '#F1F4F0'} />
        {/* Soft ambient green meadow blobs for warmth */}
        <ellipse cx="78" cy="215" rx="68" ry="54" fill={isNight ? '#213B2A' : '#DCF2CB'} opacity={isNight ? 0.55 : 0.72} />
        <ellipse cx="348" cy="360" rx="76" ry="96" fill={isNight ? '#213B2A' : '#DAF3C8'} opacity={isNight ? 0.5 : 0.7} />
        <ellipse cx="332" cy="610" rx="64" ry="58" fill={isNight ? '#213B2A' : '#DCF2CB'} opacity={isNight ? 0.45 : 0.58} />
        {/* Subtle decorative corner pond when no OSM water polygon is mapped nearby */}
        {!hasRealWater && (
          <g opacity={isNight ? 0.65 : 0.92}>
            <path
              d="M 304 252 C 336 240, 368 256, 372 288 C 376 318, 350 342, 322 338 C 296 334, 282 308, 286 280 C 288 264, 294 256, 304 252 Z"
              fill={isNight ? '#223A52' : '#BFE2FA'}
              stroke={isNight ? '#2D4B69' : '#9AD0F5'}
              strokeWidth="2"
            />
            <motion.path
              d="M 308 282 Q 324 277 340 282"
              fill="none"
              stroke={isNight ? '#60A5FA' : '#FFFFFF'}
              strokeWidth="1.6"
              strokeLinecap="round"
              opacity="0.7"
              animate={animateMap ? { x: [0, 4, 0], opacity: [0.45, 0.9, 0.45] } : undefined}
              transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
            />
            <motion.path
              d="M 316 300 Q 332 296 346 300"
              fill="none"
              stroke={isNight ? '#60A5FA' : '#FFFFFF'}
              strokeWidth="1.4"
              strokeLinecap="round"
              opacity="0.55"
              animate={animateMap ? { x: [0, -3, 0], opacity: [0.35, 0.8, 0.35] } : undefined}
              transition={{ duration: 5.5, repeat: Infinity, ease: 'easeInOut', delay: 1 }}
            />
          </g>
        )}
        {/* Real parks & green zones */}
        {realMap.parks.map((p, i) => (
          <path key={`park-${i}`} d={p.d} fill={isNight ? '#213B2A' : '#CBEBB2'} />
        ))}
        {/* Real lakes & water bodies with soft shoreline */}
        {realMap.waterPolys.map((w, i) => (
          <path
            key={`water-${i}`}
            d={w.d}
            fill={isNight ? '#223A52' : '#BFE2FA'}
            stroke={isNight ? '#2D4B69' : '#9AD0F5'}
            strokeWidth="1.8"
          />
        ))}
        {/* Real rivers & streams */}
        {realMap.roads
          .filter((r) => r.kind === 'water')
          .map((r, i) => (
            <path
              key={`ww-${i}`}
              d={r.d}
              fill="none"
              stroke={isNight ? '#223A52' : '#BFE2FA'}
              strokeWidth="9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        {/* Real building footprints */}
        {realMap.buildings.map((b, i) => (
          <path
            key={`bld-${i}`}
            d={b.d}
            fill={isNight ? '#2C3648' : '#E2E6EB'}
            stroke={isNight ? '#232B3A' : '#D5DBE2'}
            strokeWidth="0.65"
          />
        ))}
        {/* Real walking paths */}
        {realMap.roads
          .filter((r) => r.kind === 'path')
          .map((r, i) => (
            <path
              key={`path-${i}`}
              d={r.d}
              fill="none"
              stroke={isNight ? '#445C4B' : '#FFFFFF'}
              strokeWidth="2.5"
              strokeDasharray="4 4"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.88"
            />
          ))}
        {/* Real residential & minor roads */}
        {realMap.roads
          .filter((r) => r.kind === 'minor')
          .map((r, i) => (
            <path
              key={`min-${i}`}
              d={r.d}
              fill="none"
              stroke={isNight ? '#334155' : '#FFFFFF'}
              strokeWidth="5.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        {/* Real major roads */}
        {realMap.roads
          .filter((r) => r.kind === 'major')
          .map((r, i) => (
            <path
              key={`maj-${i}`}
              d={r.d}
              fill="none"
              stroke={isNight ? '#475569' : '#FFFFFF'}
              strokeWidth="9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        {/* Cute green trees & real local amenities */}
        {realMap.markers.map((m, i) => {
          if (m.kind === 'tree') {
            return (
              <motion.g
                key={`mk-${i}`}
                transform={`translate(${m.x},${m.y})`}
                animate={animateMap && i % 2 === 0 ? { scale: [1, 1.06, 1] } : undefined}
                transition={{ duration: 3.8 + (i % 4) * 0.6, repeat: Infinity, ease: 'easeInOut' }}
              >
                <ellipse cx="0" cy="7" rx="6.5" ry="2.5" fill="rgba(0,0,0,0.08)" />
                <circle cx="0" cy="0" r="8.5" fill={isNight ? '#2F5D3A' : '#86D65B'} />
                <circle cx="2.5" cy="-2.5" r="5" fill={isNight ? '#3F7A4D' : '#AEEC82'} />
              </motion.g>
            );
          }
          const pinColor =
            m.kind === 'cafe'
              ? '#D97706'
              : m.kind === 'temple'
                ? '#EA580C'
                : m.kind === 'school'
                  ? '#2563EB'
                  : m.kind === 'hospital'
                    ? '#E11D48'
                    : m.kind === 'shop'
                      ? '#7C3AED'
                      : '#65A30D';
          return (
            <g key={`mk-${i}`} transform={`translate(${m.x},${m.y})`}>
              <rect x="-7.5" y="-5" width="15" height="10" rx="2" fill={isNight ? '#E2E8F0' : '#FFFFFF'} stroke="#94A3B8" strokeWidth="1" />
              <polygon points="-9.5,-5 0,-12 9.5,-5" fill={pinColor} />
              {m.label && (
                <text
                  x="0"
                  y="14"
                  textAnchor="middle"
                  fontSize="6.5"
                  fontWeight="700"
                  fill={isNight ? '#E2E8F0' : '#475569'}
                  paintOrder="stroke"
                  stroke={isNight ? '#1E2430' : '#F1F4F0'}
                  strokeWidth="2"
                >
                  {m.label}
                </text>
              )}
            </g>
          );
        })}
        {/* Subtle street name labels */}
        <g fill={isNight ? '#CBD5E1' : '#64748B'} fontSize="7.5" fontWeight="700" fontFamily="Inter, sans-serif">
          {realMap.roads
            .filter((r) => r.name && r.labelPos)
            .map((r, i) => (
              <text
                key={`lbl-${i}`}
                x={r.labelPos!.x}
                y={r.labelPos!.y}
                textAnchor="middle"
                paintOrder="stroke"
                stroke={isNight ? '#1E2430' : '#F1F4F0'}
                strokeWidth="2.8"
              >
                {r.name}
              </text>
            ))}
        </g>
        {/* Gentle drifting cloud wisps */}
        {!isNight && animateMap && (
          <>
            <motion.ellipse
              cx="80"
              cy="260"
              rx="32"
              ry="12"
              fill="#FFFFFF"
              opacity="0.32"
              animate={{ x: [0, 38, 0] }}
              transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
            />
            <motion.ellipse
              cx="310"
              cy="520"
              rx="36"
              ry="13"
              fill="#FFFFFF"
              opacity="0.28"
              animate={{ x: [0, -34, 0] }}
              transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }}
            />
          </>
        )}
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 402 874" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full object-cover select-none">
      {/* Base road surface (subtle tint at night) */}
      <rect width="402" height="874" fill={isNight ? '#1E2430' : '#F7F8FA'} />
      {/* City blocks */}
      <g fill={isNight ? '#283040' : '#E9ECF0'}>
        <rect x="14" y="95" width="84" height="70" rx="10" />
        <rect x="114" y="95" width="90" height="62" rx="10" />
        <rect x="14" y="182" width="76" height="110" rx="10" />
        <rect x="108" y="176" width="94" height="122" rx="10" />
        <rect x="14" y="310" width="86" height="96" rx="10" />
        <rect x="116" y="316" width="78" height="84" rx="10" />
        <rect x="14" y="425" width="72" height="114" rx="10" />
        <rect x="104" y="418" width="84" height="118" rx="10" />
        <rect x="14" y="556" width="92" height="88" rx="10" />
        <rect x="122" y="552" width="74" height="92" rx="10" />
        <rect x="14" y="662" width="104" height="92" rx="10" />
        <rect x="134" y="664" width="110" height="82" rx="10" />
        <rect x="260" y="660" width="128" height="96" rx="10" />
        <rect x="14" y="772" width="160" height="90" rx="10" />
        <rect x="192" y="766" width="196" height="96" rx="10" />
      </g>
      {/* Park on the right */}
      <path
        d="M 215 110 C 260 95, 365 92, 402 108 L 402 640 C 345 648, 255 642, 212 618 C 196 520, 202 240, 215 110 Z"
        fill={isNight ? '#213B2A' : '#DAF3C8'}
      />
      {/* Park walking trails */}
      <path d="M 236 140 Q 268 310 245 480 Q 275 560 360 590" fill="none" stroke={isNight ? '#3B5242' : '#FFFFFF'} strokeWidth="5" strokeLinecap="round" opacity="0.85" />
      <path d="M 250 320 Q 320 350 390 320" fill="none" stroke={isNight ? '#3B5242' : '#FFFFFF'} strokeWidth="4" strokeLinecap="round" opacity="0.8" />
      {/* Lake */}
      <path
        d="M 290 198 C 332 184, 385 206, 392 260 C 398 312, 365 368, 326 368 C 288 368, 266 322, 268 274 C 270 236, 268 206, 290 198 Z"
        fill={isNight ? '#223A52' : '#C6E4FA'}
      />
      {/* Park trees */}
      {[
        [242, 165],
        [278, 152],
        [232, 250],
        [258, 385],
        [330, 415],
        [295, 490],
        [235, 555],
        [355, 515],
      ].map(([tx, ty], i) => (
        <g key={i} transform={`translate(${tx},${ty})`}>
          <circle cx="0" cy="0" r="10" fill={isNight ? '#2F5D3A' : '#9AE070'} />
          <circle cx="3" cy="-3" r="6" fill={isNight ? '#3F7A4D' : '#B5EE90'} />
        </g>
      ))}
      {/* Park landmarks */}
      <g transform="translate(274, 232)">
        <rect x="-10" y="0" width="20" height="14" rx="2" fill="#D97706" />
        <polygon points="-13,0 0,-10 13,0" fill="#92400E" />
      </g>
      <g transform="translate(292, 430)">
        <rect x="-11" y="0" width="22" height="14" rx="2" fill={isNight ? '#CBD5E1' : '#FFFFFF'} stroke="#9CA3AF" strokeWidth="1.5" />
        <polygon points="-14,0 0,-9 14,0" fill="#65A30D" />
      </g>
      {/* Real current local area label */}
      <g fill={isNight ? '#94A3B8' : '#6B7280'} fontSize="10" fontWeight="700" fontFamily="Inter, sans-serif">
        <text x="116" y="172">{areaName}</text>
        {weatherText && <text x="116" y="310">{weatherText}</text>}
        <text x="204" y="295" transform="rotate(-88 204 295)">Local trail</text>
      </g>
    </svg>
  );
}

// ============================================================================
// WALKING PHOTO CARD SVGS FOR CHAT (PUSHABLE OVERLAPPING PHOTOS)
// ============================================================================

function WalkPhotoCard({ variant }: { variant: 1 | 2 }) {
  return (
    <svg viewBox="0 0 140 160" className="w-full h-full rounded-[14px] overflow-hidden">
      {variant === 1 ? (
        <>
          <rect width="140" height="160" fill="#93C5FD" />
          <path d="M0 95 Q45 75 90 92 T140 88 L140 160 L0 160 Z" fill="#65A30D" />
          <path d="M0 120 Q60 105 140 122 L140 160 L0 160 Z" fill="#4D7C0F" />
          {/* Two hikers silhouette */}
          <circle cx="52" cy="84" r="14" fill="#FED7AA" />
          <path d="M36 104 C36 96, 68 96, 68 104 L72 150 L32 150 Z" fill="#374151" />
          <circle cx="92" cy="88" r="13" fill="#7C3A1D" />
          <path d="M76 108 C76 100, 108 100, 108 108 L112 150 L72 150 Z" fill="#16A34A" />
          <circle cx="115" cy="30" r="14" fill="#FEF08A" opacity="0.9" />
        </>
      ) : (
        <>
          <rect width="140" height="160" fill="#BAE6FD" />
          <path d="M0 80 L45 42 L95 85 L140 50 L140 160 L0 160 Z" fill="#86EFAC" />
          <path d="M0 112 Q70 94 140 116 L140 160 L0 160 Z" fill="#22C55E" />
          {/* Park bench & coffee cups */}
          <rect x="34" y="106" width="72" height="14" rx="4" fill="#92400E" />
          <rect x="44" y="120" width="8" height="20" fill="#78350F" />
          <rect x="88" y="120" width="8" height="20" fill="#78350F" />
          <rect x="52" y="92" width="12" height="14" rx="2" fill="#FFFFFF" />
          <rect x="76" y="92" width="12" height="14" rx="2" fill="#FDE047" />
        </>
      )}
    </svg>
  );
}

// ============================================================================
// MAIN WALKING APP COMPONENT
// ============================================================================

export function WalkingApp({ headerRight }: { headerRight?: React.ReactNode } = {}) {
  const osReducedMotion = useReducedMotion();
  const [manualReducedMotion, setManualReducedMotion] = useState(false);
  const reducedMotion = Boolean(osReducedMotion || manualReducedMotion);
  const liveState = useLivePlace();
  const live = liveState.enabled ? liveState.live : null;
  const liveLabel =
    liveState.status === 'locating'
      ? 'Locating…'
      : live
        ? live.name
        : liveState.status === 'denied'
          ? 'Location off'
          : 'Enable location';
  const liveWeather = live ? describeCode(live.code) : undefined;
  const liveHour = new Date().getHours();
  const isNightMap = live ? liveHour < live.sunrise || liveHour >= live.sunset : liveHour < 6 || liveHour >= 19;
  const [realSvgMap, setRealSvgMap] = useState<RealSvgMapData | null>(null);
  const [svgMapStatus, setSvgMapStatus] = useState<'idle' | 'loading' | 'ready' | 'fallback'>('idle');
  const [mapZoom, setMapZoom] = useState<number>(1.35);

  useEffect(() => {
    if (!live) return;
    let active = true;
    setSvgMapStatus('loading');
    void fetchRealSvgMap(live.lat, live.lon).then((data) => {
      if (!active) return;
      if (data) {
        setRealSvgMap(data);
        setSvgMapStatus('ready');
      } else {
        setSvgMapStatus('fallback');
      }
    });
    return () => {
      active = false;
    };
  }, [live?.lat, live?.lon]);

  // Core navigation & app state
  const [activeTab, setActiveTab] = useState<TabId>('map');
  const [period, setPeriod] = useState<PeriodId>('Week');
  const [, setMapPopCount] = useState<number>(FRIENDS.length);
  const [, setShowMapBubbles] = useState(true);

  // Leaderboard horizontal scroll state (pixels from center; default centered on "You")
  const [lbOffset, setLbOffset] = useState<number>(0); // 0 = You centered
  const [columnBounceTick, setColumnBounceTick] = useState<number>(0);
  const [gazeDir, setGazeDir] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Badge drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerPreviewProgress, setDrawerPreviewProgress] = useState<number | null>(null); // for 7470-7970 mid-pull
  const [badgeView, setBadgeView] = useState<BadgeViewMode>('circle');
  const [circleIndex, setCircleIndex] = useState<number>(1); // 1 = Early bird, 0 = First steps
  const [fanIndex, setFanIndex] = useState<number>(4); // 4 = After dark
  const [looseTouched, setLooseTouched] = useState<number | null>(null);
  const [looseOffsets, setLooseOffsets] = useState<{ x: number; y: number }[]>(
    () => BADGES.map(() => ({ x: 0, y: 0 }))
  );

  // Badge wearing & friend sharing
  const [wornBadgeId, setWornBadgeId] = useState<string | null>(null);
  const [wearingFlyBadgeId, setWearingFlyBadgeId] = useState<string | null>(null);
  const [showFriendPicker, setShowFriendPicker] = useState(false);

  // Chat sheet state
  const [activeChatFriendId, setActiveChatFriendId] = useState<string | null>(null);
  const [chatSharedBadgeId, setChatSharedBadgeId] = useState<string | null>(null);
  const [chatStage, setChatStage] = useState<number>(0); // 0=badge, 1=typing, 2=reply1, 3=userReply, 4=reply2+photos
  const [chatDraft, setChatDraft] = useState<string>('');
  const [extraChatMsgs, setExtraChatMsgs] = useState<{ from: 'you' | 'friend'; text: string }[]>([]);
  const [photoSpread, setPhotoSpread] = useState<number>(0); // 0 = stacked, 1 = pushed apart

  // Shop state
  const [shopDropKey, setShopDropKey] = useState<number>(0);
  const [equippedShopItem, setEquippedShopItem] = useState<ShopItem['kind'] | null>(null);

  // Demo timeline playback state (off by default in the real app)
  const [demoPlaying, setDemoPlaying] = useState<boolean>(false);
  const [demoTimeMs, setDemoTimeMs] = useState<number>(0);
  const demoPlayingRef = useRef(demoPlaying);
  const chatBodyRef = useRef<HTMLDivElement | null>(null);
  demoPlayingRef.current = demoPlaying;

  // Drawer drag motion value
  const drawerY = useMotionValue(820);
  const springDrawerY = useSpring(drawerY, { stiffness: 320, damping: 32 });
  const drawerProgress = useTransform(springDrawerY, [820, 0], [0, 1]);
  const backdropBrightness = useTransform(drawerProgress, [0, 1], [1, 0.65]);
  const backdropBlur = useTransform(drawerProgress, [0, 1], [0, 8]);
  const backdropFilter = useTransform(
    [backdropBrightness, backdropBlur],
    ([b, bl]) => `brightness(${b}) blur(${bl}px)`
  );

  // Sync drawerY with drawerOpen / drawerPreviewProgress
  useEffect(() => {
    if (drawerPreviewProgress !== null) {
      drawerY.set(820 * (1 - drawerPreviewProgress));
    } else if (drawerOpen || activeChatFriendId !== null) {
      drawerY.set(0);
    } else {
      drawerY.set(820);
    }
  }, [drawerOpen, activeChatFriendId, drawerPreviewProgress, drawerY]);

  // Sorted friends for current period
  const sortedFriends = useMemo(() => {
    return [...FRIENDS].sort((a, b) => b.km[period] - a.km[period]);
  }, [period]);

  const maxKm = useMemo(() => Math.max(...sortedFriends.map((f) => f.km[period])), [sortedFriends, period]);

  const youRank = useMemo(() => sortedFriends.findIndex((f) => f.isYou) + 1, [sortedFriends]);
  const aheadFriend = youRank > 1 ? sortedFriends[youRank - 2] : null;
  const youKm = FRIENDS.find((f) => f.isYou)!.km[period];
  const kmBehind = aheadFriend ? Math.max(0.1, aheadFriend.km[period] - youKm).toFixed(1) : '0.0';

  // Pause auto-demo cleanly when user directly interacts with the phone
  const interruptDemo = useCallback(() => {
    if (demoPlayingRef.current) {
      setDemoPlaying(false);
    }
  }, []);

  // Deterministic timeline state resolver so both live playback AND exact timestamp scrubbing work identically
  const applyTimelineAt = useCallback((t: number) => {
    setDemoTimeMs(t);

    // 0..1230: Map screen, friends pop up 270..900ms, bubbles follow
    if (t < 1230) {
      setActiveTab('map');
      setDrawerOpen(false);
      setDrawerPreviewProgress(null);
      setActiveChatFriendId(null);
      setShowFriendPicker(false);
      setWearingFlyBadgeId(null);
      setWornBadgeId(null);
      if (t < 270) {
        setMapPopCount(0);
        setShowMapBubbles(false);
      } else if (t < 900) {
        const count = Math.min(9, Math.floor(((t - 270) / 630) * 9) + 1);
        setMapPopCount(count);
        setShowMapBubbles(t > 650);
      } else {
        setMapPopCount(9);
        setShowMapBubbles(true);
      }
      return;
    }

    // 1230..7470: Leaderboard, horizontal pan 2200..5000
    if (t < 7470) {
      setActiveTab('leaderboard');
      setDrawerOpen(false);
      setDrawerPreviewProgress(null);
      setActiveChatFriendId(null);
      setShowFriendPicker(false);
      setWearingFlyBadgeId(null);
      setWornBadgeId(null);
      setPeriod('Week');
      if (t < 2200) {
        setLbOffset(0);
        setGazeDir({ x: 0, y: 0 });
      } else if (t < 3400) {
        // Pan right to show Rank 1, 2, 3 (Joan, Leo, Tola)
        const p = Math.min(1, (t - 2200) / 900);
        const eased = 1 - Math.pow(1 - p, 3);
        setLbOffset(-eased * 320);
        setGazeDir({ x: -2.2, y: 0 });
      } else if (t < 5000) {
        // Pan back toward Priya (#7) / You (#6)
        const p = Math.min(1, (t - 3400) / 1000);
        const eased = 1 - Math.pow(1 - p, 3);
        setLbOffset((1 - eased) * -320 + eased * 24);
        setGazeDir({ x: 2.0, y: 0 });
      } else {
        setLbOffset(0);
        setGazeDir({ x: 0, y: 0 });
      }
      return;
    }

    // 7470..7970: Drawer pulling up
    if (t < 7970) {
      setActiveTab('leaderboard');
      setActiveChatFriendId(null);
      setShowFriendPicker(false);
      setWearingFlyBadgeId(null);
      setWornBadgeId(null);
      setLbOffset(0);
      const p = Math.max(0.15, Math.min(1, (t - 7470) / 500));
      setDrawerPreviewProgress(p);
      setDrawerOpen(p > 0.3);
      setBadgeView('circle');
      setCircleIndex(1);
      return;
    }

    // 7970..10900: Circle view open, turned 8800..10600
    if (t < 10900) {
      setActiveTab('leaderboard');
      setActiveChatFriendId(null);
      setShowFriendPicker(false);
      setWearingFlyBadgeId(null);
      setDrawerPreviewProgress(null);
      setDrawerOpen(true);
      setBadgeView('circle');
      if (t < 8800) {
        setCircleIndex(0);
        setGazeDir({ x: 0, y: 0 });
      } else if (t < 9700) {
        setCircleIndex(4); // After dark
        setGazeDir({ x: -2.4, y: 0 });
      } else {
        setCircleIndex(1); // Early bird
        setGazeDir({ x: 1.5, y: 0 });
      }
      return;
    }

    // 10900..14200: Loose view, pushed about 11800..14000
    if (t < 14200) {
      setActiveTab('leaderboard');
      setActiveChatFriendId(null);
      setShowFriendPicker(false);
      setWearingFlyBadgeId(null);
      setDrawerPreviewProgress(null);
      setDrawerOpen(true);
      setBadgeView('loose');
      if (t >= 11800 && t < 13200) {
        setLooseTouched(0); // Big caterpillar touched/growing
      } else if (t >= 13200) {
        setLooseTouched(3); // Snail touched
      } else {
        setLooseTouched(null);
      }
      return;
    }

    // 14200..18000: Fan view, turned 15000..17500
    if (t < 18000) {
      setActiveTab('leaderboard');
      setActiveChatFriendId(null);
      setShowFriendPicker(false);
      setWearingFlyBadgeId(null);
      setDrawerPreviewProgress(null);
      setDrawerOpen(true);
      setBadgeView('fan');
      setLooseTouched(null);
      if (t < 15000) {
        setFanIndex(1); // Early bird
      } else if (t < 16400) {
        setFanIndex(4); // After dark
      } else {
        setFanIndex(0); // First steps
      }
      return;
    }

    // 18000..18900: "Wear it" — drawer closes, badge jumps out, spins, lands on hat!
    if (t < 18900) {
      setActiveTab('leaderboard');
      setActiveChatFriendId(null);
      setShowFriendPicker(false);
      setDrawerPreviewProgress(null);
      setDrawerOpen(false);
      setWearingFlyBadgeId('first-steps');
      setWornBadgeId(t > 18650 ? 'first-steps' : null);
      return;
    }

    // 18900..21300: Leaderboard with worn pin, then drawer re-opens on First steps
    if (t < 21300) {
      setActiveTab('leaderboard');
      setActiveChatFriendId(null);
      setWearingFlyBadgeId(null);
      setWornBadgeId('first-steps');
      setDrawerPreviewProgress(null);
      if (t > 20200) {
        setDrawerOpen(true);
        setBadgeView('fan');
        setFanIndex(0);
        setShowFriendPicker(false);
      } else {
        setDrawerOpen(false);
      }
      return;
    }

    // 21300..22400: "Show a friend" row appears
    if (t < 22400) {
      setActiveTab('leaderboard');
      setActiveChatFriendId(null);
      setWearingFlyBadgeId(null);
      setWornBadgeId('first-steps');
      setDrawerPreviewProgress(null);
      setDrawerOpen(true);
      setBadgeView('fan');
      setFanIndex(0);
      setShowFriendPicker(true);
      return;
    }

    // 22400..33500: Chat with Callum (badge flies in, typing, messages, pushable photos)
    if (t < 33500) {
      setActiveTab('leaderboard');
      setDrawerPreviewProgress(null);
      setDrawerOpen(false);
      setShowFriendPicker(false);
      setWornBadgeId('first-steps');
      setActiveChatFriendId('callum');
      setChatSharedBadgeId('first-steps');
      if (t < 24500) {
        setChatStage(1); // badge + typing dots
        setChatDraft('');
        setPhotoSpread(0);
      } else if (t < 26500) {
        setChatStage(2); // Callum reply + user typing "Bring th"
        setChatDraft('Bring th');
        setPhotoSpread(0);
      } else if (t < 29200) {
        setChatStage(3); // User sent "Bring the food?"
        setChatDraft('');
        setPhotoSpread(0);
      } else {
        setChatStage(4); // "Of course I did." + two photos
        setChatDraft('');
        setPhotoSpread(t > 31800 ? 1 : 0);
      }
      return;
    }

    // 33500..35500: Back to leaderboard showing worn badge
    if (t < 35500) {
      setActiveTab('leaderboard');
      setDrawerOpen(false);
      setDrawerPreviewProgress(null);
      setActiveChatFriendId(null);
      setWornBadgeId('first-steps');
      setLbOffset(0);
      return;
    }

    // 35500..36600: Chats list tab
    if (t < 36600) {
      setActiveTab('chats');
      setDrawerOpen(false);
      setActiveChatFriendId(null);
      setWornBadgeId('first-steps');
      return;
    }

    // 36600..37800: Shop tab (hats & earphones drop in)
    if (t < 37800) {
      setActiveTab('shop');
      setDrawerOpen(false);
      setActiveChatFriendId(null);
      setWornBadgeId('first-steps');
      return;
    }

    // 37800+: Back to Map!
    setActiveTab('map');
    setDrawerOpen(false);
    setActiveChatFriendId(null);
    setWornBadgeId('first-steps');
    setMapPopCount(9);
    setShowMapBubbles(true);
  }, []);

  // Expose exact timestamp controller for visual verification & automated frame capture
  useEffect(() => {
    (window as any).__setDemoTime = (ms: number) => {
      setDemoPlaying(false);
      applyTimelineAt(ms);
    };
    (window as any).__setReducedMotion = (val: boolean) => {
      setManualReducedMotion(val);
    };
    return () => {
      delete (window as any).__setDemoTime;
      delete (window as any).__setReducedMotion;
    };
  }, [applyTimelineAt]);

  // Continuous RAF timeline loop when playing
  useEffect(() => {
    if (!demoPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = demoTimeMs;
    const tick = (now: number) => {
      const dt = Math.min(60, now - lastTs);
      lastTs = now;
      elapsed = (elapsed + dt) % 39200;
      applyTimelineAt(elapsed);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [demoPlaying, applyTimelineAt]);

  // Trigger shop drop animation when switching to shop
  useEffect(() => {
    if (activeTab === 'shop') {
      setShopDropKey((k) => k + 1);
    }
  }, [activeTab]);

  // Keep chat scrolled to the newest message / photos
  useEffect(() => {
    if (chatBodyRef.current) {
      chatBodyRef.current.scrollTop = chatBodyRef.current.scrollHeight;
    }
  }, [chatStage, extraChatMsgs.length, activeChatFriendId]);

  // Trigger subtle haptic vibration when a badge locks in
  const triggerHaptic = useCallback(() => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(10);
      } catch {}
    }
  }, []);

  // Loose view repulsion solver (maintains >= 6px separation; touched badge grows to 170%)
  const loosePositions = useMemo(() => {
    const nodes = LOOSE_ANCHORS.map((a, idx) => ({
      x: a.x + (looseOffsets[idx]?.x ?? 0),
      y: a.y + (looseOffsets[idx]?.y ?? 0),
      r: idx === looseTouched ? a.r * 1.7 : a.r,
    }));
    if (reducedMotion) return nodes;
    for (let iter = 0; iter < 8; iter++) {
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const dx = nodes[j].x - nodes[i].x;
          const dy = nodes[j].y - nodes[i].y;
          const dist = Math.hypot(dx, dy) || 0.01;
          const minDist = nodes[i].r + nodes[j].r + 6;
          if (dist < minDist) {
            const push = (minDist - dist) / 2;
            const nx = dx / dist;
            const ny = dy / dist;
            if (i !== looseTouched) {
              nodes[i].x = Math.max(42, Math.min(358, nodes[i].x - nx * push));
              nodes[i].y = Math.max(48, Math.min(410, nodes[i].y - ny * push));
            }
            if (j !== looseTouched) {
              nodes[j].x = Math.max(42, Math.min(358, nodes[j].x + nx * push));
              nodes[j].y = Math.max(48, Math.min(410, nodes[j].y + ny * push));
            }
          }
        }
      }
    }
    return nodes;
  }, [looseTouched, looseOffsets, reducedMotion]);

  // Active badge in drawer
  const activeBadgeIndex = badgeView === 'fan' ? fanIndex : circleIndex;
  const activeBadge = BADGES[activeBadgeIndex] || BADGES[0];

  // Wear / Take off handler
  const handleToggleWear = () => {
    interruptDemo();
    if (!activeBadge.earned) return;
    if (wornBadgeId === activeBadge.id) {
      setWornBadgeId(null);
      return;
    }
    setDrawerOpen(false);
    setWearingFlyBadgeId(activeBadge.id);
    triggerHaptic();
    window.setTimeout(() => {
      setWornBadgeId(activeBadge.id);
      setWearingFlyBadgeId(null);
    }, reducedMotion ? 160 : 820);
  };

  // Send badge to friend handler
  const handleSendBadgeToFriend = (friendId: string) => {
    interruptDemo();
    setShowFriendPicker(false);
    setDrawerOpen(false);
    setChatSharedBadgeId(activeBadge.id);
    setActiveChatFriendId(friendId);
    setChatStage(1);
    setExtraChatMsgs([]);
    setPhotoSpread(0);
    window.setTimeout(() => setChatStage(2), 1100);
  };

  // Send chat message
  const handleSendChatMsg = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    interruptDemo();
    setExtraChatMsgs((prev) => [...prev, { from: 'you', text: clean }]);
    setChatDraft('');
  };

  // Transition helpers honoring prefers-reduced-motion
  const springCol = reducedMotion
    ? { duration: 0.15 }
    : { type: 'spring' as const, stiffness: 200, damping: 17 };
  const springDrawer = reducedMotion
    ? { duration: 0.15 }
    : { type: 'spring' as const, stiffness: 320, damping: 32 };
  const springCircle = reducedMotion
    ? { duration: 0.15 }
    : { type: 'spring' as const, stiffness: 260, damping: 24 };

  const activeChatFriend = FRIENDS.find((f) => f.id === activeChatFriendId) || null;
  const remainingKm = Math.max(
    0,
    youKm - (equippedShopItem ? SHOP_ITEMS.find((s) => s.kind === equippedShopItem)?.cost ?? 0 : 0)
  );

  return (
    <div className="relative h-[100dvh] w-full bg-white overflow-hidden font-['Inter',sans-serif] text-[#111111] select-none">
      {/* Top-right app mode switcher (Money / Health / Connect / Style) */}
      {headerRight && (
        <div className="absolute top-[max(0.75rem,env(safe-area-inset-top))] right-3 z-50 max-w-[calc(100%-1.5rem)]">
          {headerRight}
        </div>
      )}

      <div
        id="phone-screen"
        className="relative h-full w-full bg-white overflow-hidden"
      >
          <LayoutGroup id="walking-app-shared">
            {/* MAIN BACKDROP CONTENT (darkens & blurs in step with drawer) */}
            <motion.div
              className="absolute inset-0"
              style={{
                filter: reducedMotion ? 'none' : backdropFilter,
              }}
            >
              {/* ==================== TAB 1: MAP (ILLUSTRATED MAP + LIVE LOCAL DETAILS) ==================== */}
              {activeTab === 'map' && (
                <div className="relative w-full h-full overflow-hidden">
                  <CityMapBackground
                    areaName={live ? live.name : 'Your area'}
                    weatherText={live ? `${Math.round(live.temp)}° · ${liveWeather}` : undefined}
                    isNight={isNightMap}
                    realMap={realSvgMap}
                    zoom={mapZoom}
                    animateMap={!reducedMotion}
                  />

                  {/* Top-left live local location & weather pill */}
                  <div className="absolute top-[max(0.75rem,env(safe-area-inset-top))] left-3 z-20 flex items-center gap-2">
                    <motion.button
                      whileTap={{ scale: 0.96 }}
                      onClick={() => {
                        interruptDemo();
                        void refreshLive(true);
                      }}
                      className="h-[42px] pl-3.5 pr-4 rounded-full bg-white/95 backdrop-blur-md text-[#111111] font-semibold text-[13.5px] shadow-[0_6px_20px_rgba(15,23,42,0.14)] flex items-center gap-2"
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          live
                            ? 'bg-emerald-500'
                            : liveState.status === 'locating'
                              ? 'bg-amber-400 animate-pulse'
                              : 'bg-gray-400'
                        }`}
                      />
                      <span className="truncate max-w-[140px]">{liveLabel}</span>
                      {live && (
                        <span className="text-[12px] font-medium text-[#6B7280]">
                          {Math.round(live.temp)}°
                        </span>
                      )}
                    </motion.button>
                  </div>

                  {/* Mock nearby friend profiles positioned nicely around the real map */}
                  {FRIENDS.filter((f) => !f.isYou).slice(0, 10).map((friend, idx) => {
                    const spots = [
                      { left: '16%', top: '24%' },
                      { left: '72%', top: '23%' },
                      { left: '20%', top: '63%' },
                      { left: '78%', top: '57%' },
                      { left: '12%', top: '43%' },
                      { left: '86%', top: '39%' },
                      { left: '48%', top: '18%' },
                      { left: '52%', top: '70%' },
                      { left: '34%', top: '33%' },
                      { left: '68%', top: '42%' },
                    ];
                    const pos = spots[idx % spots.length];
                    return (
                      <motion.div
                        key={friend.id}
                        layoutId={reducedMotion ? undefined : `head-${friend.id}`}
                        initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.3, y: 16 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        transition={
                          reducedMotion
                            ? { duration: 0.15 }
                            : { type: 'spring', stiffness: 320, damping: 22, delay: Math.min(idx * 0.05, 0.3) }
                        }
                        style={{ position: 'absolute', left: pos.left, top: pos.top, transform: 'translate(-50%, -50%)', zIndex: 14 }}
                        className="flex flex-col items-center cursor-pointer"
                        onClick={() => {
                          interruptDemo();
                          setActiveChatFriendId(friend.id);
                          setChatStage(2);
                        }}
                      >
                        {friend.bubble && (
                          <div className="mb-1 px-2.5 py-0.5 rounded-full bg-white/95 shadow-md text-[10.5px] font-semibold text-[#111111] whitespace-nowrap">
                            {friend.bubble}
                          </div>
                        )}
                        <HeadSticker
                          friendId={friend.id}
                          size={48}
                          wornBadgeId={null}
                          equippedShopItem={null}
                          reducedMotion={reducedMotion}
                        />
                        <span className="-mt-1 px-2 py-[1.5px] rounded-full bg-white/95 text-[#374151] text-[9.5px] font-bold shadow-sm whitespace-nowrap">
                          {friend.name} · {friend.walkAway}
                        </span>
                      </motion.div>
                    );
                  })}

                  {/* Centered "You" sticker on your illustrated local map */}
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none pb-12">
                    <motion.div
                      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="pointer-events-auto flex flex-col items-center cursor-pointer"
                      onClick={() => {
                        interruptDemo();
                        setActiveTab('leaderboard');
                      }}
                    >
                      {live && (
                        <div className="mb-1.5 px-3 py-1 rounded-full bg-white/95 shadow-md text-[11.5px] font-semibold text-[#111111] whitespace-nowrap">
                          {live.name} · {Math.round(live.temp)}° {liveWeather}
                        </div>
                      )}
                      <div className="relative flex items-center justify-center">
                        {!reducedMotion && (
                          <motion.span
                            className="absolute w-[66px] h-[66px] rounded-full bg-[#B5F34C]/40"
                            animate={{ scale: [1, 1.38, 1], opacity: [0.65, 0, 0.65] }}
                            transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
                          />
                        )}
                        <HeadSticker
                          friendId="you"
                          size={60}
                          wornBadgeId={wornBadgeId}
                          equippedShopItem={equippedShopItem}
                          reducedMotion={reducedMotion}
                        />
                      </div>
                      <span className="-mt-1 px-2.5 py-[2px] rounded-full bg-[#111111] text-white text-[10.5px] font-bold shadow-sm">
                        You
                      </span>
                    </motion.div>
                  </div>

                  {/* Floating Zoom + Refresh GPS controls */}
                  <div className="absolute bottom-[168px] right-3.5 z-20 flex flex-col items-center gap-2">
                    <div className="flex flex-col rounded-full bg-white/95 backdrop-blur-md shadow-[0_6px_20px_rgba(15,23,42,0.16)] overflow-hidden text-[#111111]">
                      <button
                        type="button"
                        aria-label="Zoom in"
                        onClick={() => setMapZoom((z) => Math.min(2.4, Math.round((z + 0.25) * 100) / 100))}
                        className="w-[40px] h-[38px] text-[18px] font-bold hover:bg-black/5 flex items-center justify-center"
                      >
                        +
                      </button>
                      <span className="h-px bg-black/10 mx-2" />
                      <button
                        type="button"
                        aria-label="Zoom out"
                        onClick={() => setMapZoom((z) => Math.max(0.85, Math.round((z - 0.25) * 100) / 100))}
                        className="w-[40px] h-[38px] text-[18px] font-bold hover:bg-black/5 flex items-center justify-center"
                      >
                        −
                      </button>
                    </div>
                    <motion.button
                      whileTap={{ scale: 0.94 }}
                      onClick={() => {
                        interruptDemo();
                        void refreshLive(true);
                      }}
                      aria-label="Refresh my location"
                      title="Refresh my location"
                      className="w-[40px] h-[40px] rounded-full bg-white/95 backdrop-blur-md shadow-[0_6px_20px_rgba(15,23,42,0.16)] flex items-center justify-center text-[#111111]"
                    >
                      <Navigation className="w-4 h-4 fill-[#111111]" />
                    </motion.button>
                  </div>

                  {/* Real local details card above bottom nav */}
                  <div className="absolute bottom-[86px] inset-x-4 z-20 pointer-events-none">
                    <div className="pointer-events-auto rounded-2xl bg-white/95 backdrop-blur-md px-4 py-3 shadow-[0_8px_24px_rgba(15,23,42,0.12)] flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-bold text-[#111111] truncate">
                          {live ? live.name : liveLabel}
                        </div>
                        <div className="text-[12px] text-[#6B7280] truncate">
                          {live
                            ? `${Math.round(live.temp)}° · ${liveWeather} · H ${Math.round(live.high)}° / L ${Math.round(live.low)}°${svgMapStatus === 'ready' ? ' · Real SVG map' : svgMapStatus === 'loading' ? ' · Drawing map…' : ''}`
                            : liveState.status === 'denied'
                              ? 'Enable location for local weather & area'
                              : 'Tap refresh to load your local details'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void refreshLive(true)}
                        className="shrink-0 rounded-full bg-[#B5F34C] px-3 py-1.5 text-[12px] font-bold text-[#111111]"
                      >
                        Refresh
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* ==================== TAB 2: LEADERBOARD ==================== */}
              {activeTab === 'leaderboard' && (
                <div className="relative w-full h-full bg-white flex flex-col pt-[62px]">
                  {/* Header */}
                  <div className="px-6 flex items-start justify-between">
                    <div>
                      <h1 className="text-[30px] font-extrabold tracking-tight leading-tight text-[#111111]">
                        Leaderboard
                      </h1>
                      <p className="text-[13px] font-medium text-[#6B7280] mt-0.5">
                        You&apos;re {youRank}
                        {youRank === 1 ? 'st' : youRank === 2 ? 'nd' : youRank === 3 ? 'rd' : 'th'} ·{' '}
                        {aheadFriend
                          ? `${kmBehind} km behind ${aheadFriend.name}`
                          : 'Leading the pack!'}
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        interruptDemo();
                        setLbOffset(0);
                      }}
                      aria-label="Center on You"
                      className="mt-1.5 w-8 h-8 rounded-full flex items-center justify-center text-[#111111] hover:bg-gray-100"
                    >
                      <BarChart2 className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Week / Month / Year Switcher */}
                  <div className="px-6 mt-3.5">
                    <div className="inline-flex bg-[#F3F4F6] p-1 rounded-full">
                      {(['Week', 'Month', 'Year'] as PeriodId[]).map((p) => {
                        const active = period === p;
                        return (
                          <button
                            key={p}
                            onClick={() => {
                              interruptDemo();
                              setPeriod(p);
                              setColumnBounceTick((c) => c + 1);
                            }}
                            className={`relative px-4 py-1.5 rounded-full text-[13px] font-semibold transition-colors ${
                              active ? 'text-[#111111]' : 'text-[#6B7280]'
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId="period-pill"
                                transition={springCol}
                                className="absolute inset-0 bg-white rounded-full shadow-sm"
                              />
                            )}
                            <span className="relative z-10">{p}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Horizontally Draggable Coloured Columns Stage */}
                  <div className="relative flex-1 overflow-hidden mt-2">
                    <motion.div
                      drag="x"
                      dragConstraints={{ left: -260, right: 440 }}
                      dragElastic={0.14}
                      onDragStart={() => interruptDemo()}
                      onDrag={(_, info) => {
                        setLbOffset((prev) => Math.max(-260, Math.min(440, prev + info.delta.x)));
                        setGazeDir({ x: Math.max(-2.5, Math.min(2.5, info.velocity.x / 180)), y: 0 });
                      }}
                      onDragEnd={() => setGazeDir({ x: 0, y: 0 })}
                      animate={{ x: lbOffset }}
                      transition={
                        reducedMotion
                          ? { duration: 0.15 }
                          : { type: 'spring', stiffness: 220, damping: 28 }
                      }
                      className="absolute bottom-[198px] left-1/2 flex items-end gap-[12px] cursor-grab active:cursor-grabbing"
                      style={{ marginLeft: -(sortedFriends.length - youRank) * 100 - 44 }}
                    >
                      {/* Render in reverse or sorted order matching reference: left=8,7,6,5,4,3,2,1 or 9..1 */}
                      {[...sortedFriends].reverse().map((friend, revIdx) => {
                        const rank = sortedFriends.length - revIdx; // 1..9
                        const kmVal = friend.km[period];
                        const colHeight = 150 + (260 * kmVal) / maxKm;

                        // Compute distance of this column from horizontal center of screen
                        const youRevIdx = sortedFriends.length - youRank;
                        const colCenterX = (revIdx - youRevIdx) * 100 + lbOffset;
                        const distFromCenter = Math.abs(colCenterX);
                        const focusFactor = Math.max(0, 1 - distFromCenter / 230);
                        const colOpacity = 0.55 + 0.45 * focusFactor;
                        const colSat = 0.42 + 0.58 * focusFactor;

                        return (
                          <motion.div
                            key={friend.id}
                            layout={!reducedMotion}
                            transition={springCol}
                            className="relative flex flex-col items-center w-[88px] shrink-0"
                            style={{
                              opacity: colOpacity,
                              filter: `saturate(${colSat})`,
                            }}
                          >
                            {/* Head sticker riding on top of the column */}
                            {!(friend.isYou && drawerOpen) && (
                              <motion.div
                                layoutId={reducedMotion ? undefined : `head-${friend.id}`}
                                key={`bounce-${friend.id}-${columnBounceTick}`}
                                animate={
                                  reducedMotion
                                    ? undefined
                                    : {
                                        scaleY: [1, 0.92, 1.03, 1],
                                        scaleX: [1, 1.06, 0.98, 1],
                                      }
                                }
                                transition={
                                  reducedMotion
                                    ? { duration: 0.15 }
                                    : {
                                        layout: springCol,
                                        duration: 0.42,
                                        delay: 0.18,
                                      }
                                }
                                style={{ originY: 1 }}
                                className="relative z-20 -mb-3"
                              >
                                <HeadSticker
                                  friendId={friend.id}
                                  size={74}
                                  gazeX={gazeDir.x}
                                  gazeY={gazeDir.y}
                                  wornBadgeId={friend.isYou ? wornBadgeId : null}
                                  equippedShopItem={friend.isYou ? equippedShopItem : null}
                                  reducedMotion={reducedMotion}
                                />
                              </motion.div>
                            )}

                            {/* Coloured Gradient Column */}
                            <motion.div
                              initial={reducedMotion ? { opacity: 0 } : { height: 0, opacity: 0.4 }}
                              animate={{ height: colHeight, opacity: 1 }}
                              transition={springCol}
                              className="w-[88px] rounded-t-[26px] flex flex-col items-center pt-3.5 relative overflow-hidden"
                              style={{
                                background: `linear-gradient(180deg, ${friend.colTop} 0%, ${friend.colMid} 42%, rgba(255,255,255,0) 100%)`,
                              }}
                            >
                              {/* Name badge */}
                              <span
                                className={`px-2.5 py-[2px] rounded-full text-[11px] font-bold mb-1 ${
                                  friend.isYou
                                    ? 'bg-[#111111] text-white'
                                    : 'bg-white/60 text-[#111111]'
                                }`}
                              >
                                {friend.name}
                              </span>

                              {/* Large Pale Rank Numeral */}
                              <div style={{ color: friend.colText, opacity: 0.72 }}>
                                <RollingNumber
                                  value={rank}
                                  reducedMotion={reducedMotion}
                                  className="text-[44px] font-black leading-none tracking-tight"
                                />
                              </div>

                              {/* Distance */}
                              <div
                                className="text-[12px] font-bold mt-1"
                                style={{ color: friend.colText }}
                              >
                                <RollingNumber
                                  value={kmVal}
                                  decimals={1}
                                  suffix=" km"
                                  reducedMotion={reducedMotion}
                                />
                              </div>
                            </motion.div>
                          </motion.div>
                        );
                      })}
                    </motion.div>
                  </div>

                  {/* Bottom Badges Peek Tray (Pull up to open Badge Drawer!) */}
                  <motion.div
                    drag="y"
                    dragConstraints={{ top: -180, bottom: 0 }}
                    dragElastic={0.1}
                    onDragStart={() => interruptDemo()}
                    onDrag={(_, info) => {
                      const progress = Math.max(0, Math.min(1, -info.offset.y / 220));
                      drawerY.set(820 * (1 - progress));
                    }}
                    onDragEnd={(_, info) => {
                      if (info.offset.y < -60 || info.velocity.y < -300) {
                        setDrawerOpen(true);
                      } else {
                        drawerY.set(820);
                      }
                    }}
                    onClick={() => {
                      interruptDemo();
                      setDrawerOpen(true);
                    }}
                    className="absolute bottom-[96px] inset-x-4 bg-white/95 rounded-[28px] px-4 pt-3 pb-3.5 shadow-[0_-4px_24px_rgba(0,0,0,0.06)] border border-gray-100 cursor-pointer z-20"
                  >
                    <div className="w-9 h-1 bg-gray-200 rounded-full mx-auto mb-2" />
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[16px] font-bold text-[#111111]">Badges</span>
                      <span className="text-[13px] font-medium text-[#9CA3AF]">4 of 9</span>
                    </div>
                    <div className="flex items-center gap-2 overflow-hidden">
                      {BADGES.slice(0, 6).map((b) => (
                        <motion.div
                          key={b.id}
                          layoutId={reducedMotion || drawerOpen ? undefined : `badge-${b.id}`}
                          className="shrink-0"
                        >
                          <BadgeSticker badge={b} size={50} reducedMotion={reducedMotion} />
                        </motion.div>
                      ))}
                    </div>
                  </motion.div>
                </div>
              )}

              {/* ==================== TAB 3: CHATS LIST ==================== */}
              {activeTab === 'chats' && (
                <div className="relative w-full h-full bg-white pt-[62px] px-5 overflow-y-auto pb-28">
                  <div className="flex items-center justify-between mb-4">
                    <h1 className="text-[30px] font-extrabold tracking-tight text-[#111111]">Chats</h1>
                    <motion.button
                      whileTap={{ scale: 0.96 }}
                      onClick={() => {
                        interruptDemo();
                        setActiveChatFriendId('callum');
                      }}
                      className="w-9 h-9 rounded-full bg-[#B5F34C] flex items-center justify-center text-[#111111] shadow-sm"
                      aria-label="New chat"
                    >
                      <Plus className="w-5 h-5 stroke-[2.6]" />
                    </motion.button>
                  </div>

                  {/* Story-style horizontal avatars */}
                  <div className="flex items-center gap-3.5 overflow-x-auto pb-3 mb-2">
                    {['you', 'joan', 'marcus', 'priya', 'callum'].map((id) => {
                      const f = FRIENDS.find((x) => x.id === id)!;
                      return (
                        <button
                          key={id}
                          onClick={() => {
                            interruptDemo();
                            if (!f.isYou) setActiveChatFriendId(f.id);
                          }}
                          className="flex flex-col items-center gap-1 shrink-0"
                        >
                          <div className="p-[2px] rounded-full ring-2 ring-[#84CC16]">
                            <HeadSticker
                              friendId={f.id}
                              size={50}
                              wornBadgeId={f.isYou ? wornBadgeId : null}
                              equippedShopItem={f.isYou ? equippedShopItem : null}
                              reducedMotion={reducedMotion}
                            />
                          </div>
                          <span className="text-[11px] font-semibold text-[#4B5563]">{f.name}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Recent threads */}
                  <div className="divide-y divide-gray-100">
                    {FRIENDS.filter((f) => f.lastMsg).map((f) => (
                      <button
                        key={f.id}
                        onClick={() => {
                          interruptDemo();
                          setActiveChatFriendId(f.id);
                          setChatStage(4);
                        }}
                        className="w-full py-3 flex items-center gap-3 text-left hover:bg-gray-50 rounded-2xl px-1 transition"
                      >
                        <HeadSticker friendId={f.id} size={46} reducedMotion={reducedMotion} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-[15px] text-[#111111]">{f.name}</span>
                            <span className="text-[11px] text-[#9CA3AF] font-medium">{f.lastTime}</span>
                          </div>
                          <div className="flex items-center justify-between mt-0.5">
                            <p className="text-[13px] text-[#6B7280] truncate pr-2">{f.lastMsg}</p>
                            {f.unread && (
                              <span className="w-5 h-5 rounded-full bg-[#EF4444] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                                {f.unread}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>

                  {/* Free near you */}
                  <h2 className="text-[14px] font-bold text-[#111111] mt-5 mb-2">Free near you</h2>
                  <div className="divide-y divide-gray-100">
                    {FRIENDS.filter((f) => f.freeNearYou).map((f) => (
                      <button
                        key={f.id}
                        onClick={() => {
                          interruptDemo();
                          setActiveChatFriendId(f.id);
                          setChatStage(2);
                        }}
                        className="w-full py-2.5 flex items-center gap-3 text-left hover:bg-gray-50 rounded-2xl px-1 transition"
                      >
                        <HeadSticker friendId={f.id} size={44} reducedMotion={reducedMotion} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-[14px] text-[#111111]">{f.name}</span>
                            <span className="text-[11px] text-[#9CA3AF] font-medium">{f.walkAway}</span>
                          </div>
                          <p className="text-[12px] text-[#6B7280] truncate">{f.statusNote}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* ==================== TAB 4: SHOP ==================== */}
              {activeTab === 'shop' && (
                <div className="relative w-full h-full bg-white pt-[62px] flex flex-col">
                  <div className="px-6 flex items-start justify-between">
                    <div>
                      <h1 className="text-[30px] font-extrabold tracking-tight text-[#111111]">Shop</h1>
                      <p className="text-[13px] font-medium text-[#6B7280]">
                        {remainingKm.toFixed(1)} km to spend
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        interruptDemo();
                        setEquippedShopItem(null);
                      }}
                      className="mt-1.5 w-8 h-8 rounded-full flex items-center justify-center text-[#111111] hover:bg-gray-100"
                      aria-label="Reset equipped items"
                    >
                      <Menu className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Market Stall Stage with Red & White Striped Awning Roof */}
                  <div className="mx-3 mt-4 relative rounded-[28px] overflow-hidden shadow-lg bg-[#2D2568]">
                    {/* Red and white striped pitched awning roof + scalloped valance */}
                    <div className="relative z-20 w-full">
                      <div className="flex w-full h-[34px]">
                        {Array.from({ length: 9 }).map((_, idx) => (
                          <div
                            key={`top-${idx}`}
                            className={`flex-1 h-full ${
                              idx % 2 === 0 ? 'bg-[#EF4444]' : 'bg-white'
                            }`}
                          />
                        ))}
                      </div>
                      <div className="flex w-full h-[18px] -mt-1">
                        {Array.from({ length: 9 }).map((_, idx) => (
                          <div
                            key={`val-${idx}`}
                            className={`flex-1 h-full rounded-b-full shadow-sm ${
                              idx % 2 === 0 ? 'bg-[#DC2626]' : 'bg-[#F3F4F6]'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Dark indigo booth interior with subtle neon display frames */}
                    <div className="relative h-[168px] px-3 pt-4 flex flex-col justify-end">
                      <svg
                        viewBox="0 0 360 150"
                        className="absolute inset-0 w-full h-full opacity-30 pointer-events-none"
                      >
                        <rect x="20" y="18" width="80" height="72" rx="14" fill="none" stroke="#818CF8" strokeWidth="2" />
                        <circle cx="180" cy="54" r="42" fill="none" stroke="#F472B6" strokeWidth="2" />
                        <rect x="260" y="18" width="80" height="72" rx="14" fill="none" stroke="#38BDF8" strokeWidth="2" />
                      </svg>

                      {/* Dropping hats, glasses, and earphones onto the wooden shelf */}
                      <div className="relative z-10 flex items-end justify-between gap-1 px-1 pb-2">
                        {SHOP_ITEMS.map((item, idx) => {
                          const affordable = item.cost <= youKm;
                          const isEquipped = equippedShopItem === item.kind;
                          return (
                            <motion.button
                              key={`${item.id}-${shopDropKey}`}
                              initial={reducedMotion ? { opacity: 0 } : { y: -90, opacity: 0, rotate: -6 }}
                              animate={{ y: 0, opacity: 1, rotate: 0 }}
                              transition={
                                reducedMotion
                                  ? { duration: 0.15 }
                                  : {
                                      type: 'spring',
                                      stiffness: 290,
                                      damping: 18,
                                      delay: 0.02 + idx * 0.04,
                                    }
                              }
                              whileTap={{ scale: 0.94 }}
                              onClick={() => {
                                interruptDemo();
                                if (!affordable) return;
                                setEquippedShopItem((prev) => (prev === item.kind ? null : item.kind));
                                triggerHaptic();
                              }}
                              className={`flex flex-col items-center group ${
                                !affordable ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
                              }`}
                            >
                              <div className={`transition-transform ${isEquipped ? 'scale-110 -translate-y-1' : ''}`}>
                                <ShopItemSVG kind={item.kind} size={52} />
                              </div>
                              <span
                                className={`mt-1.5 px-2 py-[2px] rounded-full text-[11px] font-extrabold shadow ${
                                  isEquipped
                                    ? 'bg-[#B5F34C] text-[#111111]'
                                    : affordable
                                    ? 'bg-white text-[#111111]'
                                    : 'bg-white/80 text-[#6B7280]'
                                }`}
                              >
                                {item.cost} km
                              </span>
                            </motion.button>
                          );
                        })}
                      </div>

                      {/* Warm wooden stall counter */}
                      <div className="h-5 -mx-3 bg-gradient-to-b from-[#F59E0B] to-[#D97706] border-t-2 border-[#FDE68A]/60" />
                    </div>
                  </div>

                  {/* Large Interactive Your Head Preview */}
                  <div className="flex-1 flex flex-col items-center justify-center pb-24">
                    <motion.div
                      animate={
                        equippedShopItem && !reducedMotion
                          ? { scale: [1, 1.07, 1] }
                          : undefined
                      }
                      transition={{ duration: 0.3 }}
                    >
                      <HeadSticker
                        friendId="you"
                        size={200}
                        wornBadgeId={wornBadgeId}
                        equippedShopItem={equippedShopItem}
                        reducedMotion={reducedMotion}
                      />
                    </motion.div>
                    <p className="text-[12px] font-medium text-[#9CA3AF] mt-1">
                      Tap or drag something onto your face
                    </p>
                  </div>
                </div>
              )}
            </motion.div>

            {/* ==================== FLOATING "WEAR IT" FLYING BADGE ==================== */}
            <AnimatePresence>
              {wearingFlyBadgeId && (
                <motion.div
                  key="wearing-fly"
                  initial={
                    reducedMotion
                      ? { opacity: 0 }
                      : { x: 201, y: 390, scale: 2.2, rotateY: 0, opacity: 1 }
                  }
                  animate={
                    reducedMotion
                      ? { opacity: 0 }
                      : {
                          x: [201, 206, 214],
                          y: [390, 285, 348],
                          scale: [2.1, 1.55, 0.36],
                          rotateY: [0, 72, 360],
                          opacity: [1, 1, 0.95],
                        }
                  }
                  exit={{ opacity: 0, scale: 0.2 }}
                  transition={{ duration: reducedMotion ? 0.15 : 0.85, ease: [0.22, 1, 0.36, 1] }}
                  style={{ perspective: 800 }}
                  className="absolute top-0 left-0 -ml-10 -mt-10 z-50 pointer-events-none"
                >
                  <BadgeSticker
                    badge={BADGES.find((b) => b.id === wearingFlyBadgeId) || BADGES[0]}
                    size={84}
                    reducedMotion={reducedMotion}
                  />
                </motion.div>
              )}
            </AnimatePresence>

            {/* ==================== BADGE DRAWER (RADIUS 40) ==================== */}
            <AnimatePresence>
              {(drawerOpen || drawerPreviewProgress !== null) && !activeChatFriendId && (
                <motion.div
                  key="badge-drawer"
                  drag="y"
                  dragConstraints={{ top: 0, bottom: 820 }}
                  dragElastic={0.08}
                  onDragStart={() => interruptDemo()}
                  onDrag={(_, info) => {
                    drawerY.set(Math.max(0, info.offset.y));
                  }}
                  onDragEnd={(_, info) => {
                    if (info.offset.y > 160 || info.velocity.y > 420) {
                      setDrawerOpen(false);
                      setDrawerPreviewProgress(null);
                      setShowFriendPicker(false);
                    } else {
                      drawerY.set(0);
                    }
                  }}
                  initial={{ y: drawerPreviewProgress !== null ? 820 * (1 - drawerPreviewProgress) : 820 }}
                  animate={{ y: drawerPreviewProgress !== null ? 820 * (1 - drawerPreviewProgress) : 0 }}
                  exit={{ y: 820 }}
                  transition={springDrawer}
                  className="absolute left-0 right-0 bottom-0 top-[106px] bg-white rounded-t-[40px] shadow-[0_-18px_50px_rgba(0,0,0,0.22)] z-40 flex flex-col"
                >
                  {/* Drag Handle */}
                  <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto mt-3 shrink-0" />

                  {/* Drawer Header with Your Head Standing Out Over Upper Edge */}
                  <div className="px-5 pt-1 pb-2 flex items-center justify-between relative">
                    <div className="flex items-center gap-3">
                      <motion.div
                        layoutId={reducedMotion ? undefined : 'head-you'}
                        transition={springDrawer}
                        className="-mt-9"
                      >
                        <HeadSticker
                          friendId="you"
                          size={72}
                          wornBadgeId={wornBadgeId}
                          equippedShopItem={equippedShopItem}
                          reducedMotion={reducedMotion}
                        />
                      </motion.div>
                      <div>
                        <h2 className="text-[20px] font-extrabold text-[#111111] leading-tight">
                          Badges
                        </h2>
                        <p className="text-[13px] font-medium text-[#9CA3AF]">4 of 9</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {/* View Switcher Button: Circle -> Loose -> Fan */}
                      <motion.button
                        whileTap={{ scale: 0.96 }}
                        onClick={() => {
                          interruptDemo();
                          setShowFriendPicker(false);
                          setBadgeView((v) =>
                            v === 'circle' ? 'loose' : v === 'loose' ? 'fan' : 'circle'
                          );
                        }}
                        aria-label={`Switch badge view (current: ${badgeView})`}
                        className="w-10 h-10 rounded-full bg-[#F3F4F6] flex items-center justify-center text-[#111111]"
                      >
                        {badgeView === 'circle' ? (
                          <Compass className="w-4 h-4" />
                        ) : badgeView === 'loose' ? (
                          <Grid className="w-4 h-4" />
                        ) : (
                          <Sparkles className="w-4 h-4" />
                        )}
                      </motion.button>
                      <motion.button
                        whileTap={{ scale: 0.96 }}
                        onClick={() => {
                          interruptDemo();
                          setDrawerOpen(false);
                          setDrawerPreviewProgress(null);
                          setShowFriendPicker(false);
                        }}
                        aria-label="Close badges drawer"
                        className="w-10 h-10 rounded-full bg-[#F3F4F6] flex items-center justify-center text-[#111111]"
                      >
                        <ChevronDown className="w-5 h-5" />
                      </motion.button>
                    </div>
                  </div>

                  {/* Screen-reader accessible list of badges */}
                  <ul className="sr-only" aria-label="All badges">
                    {BADGES.map((b) => (
                      <li key={b.id}>
                        {b.name}: {b.earned ? `Earned ${b.date}` : `${b.progress}% complete - ${b.howToEarn}`}
                      </li>
                    ))}
                  </ul>

                  {/* ==================== THREE BADGE VIEWS STAGE ==================== */}
                  {drawerPreviewProgress !== null && drawerPreviewProgress < 0.85 ? (
                    <div className="px-5 pt-4 pb-8 flex items-center justify-center gap-2">
                      {BADGES.slice(0, 5).map((b, i) => (
                        <motion.div
                          key={b.id}
                          animate={{ scale: 0.9 + (i === 2 ? 0.18 : 0), y: i === 2 ? -6 : 0 }}
                          transition={springDrawer}
                        >
                          <BadgeSticker badge={b} size={62} reducedMotion={reducedMotion} />
                        </motion.div>
                      ))}
                    </div>
                  ) : (
                  <div
                    className={`relative w-full overflow-hidden ${
                      badgeView === 'loose' ? 'flex-1' : 'h-[315px]'
                    }`}
                    style={{ perspective: 900 }}
                  >
                    {/* VIEW 1: CIRCLE (Lying Ellipse) */}
                    {badgeView === 'circle' && (
                      <motion.div
                        drag="x"
                        dragConstraints={{ left: 0, right: 0 }}
                        dragElastic={0.15}
                        onDragStart={() => interruptDemo()}
                        onDrag={(_, info) => {
                          setGazeDir({ x: Math.max(-2.5, Math.min(2.5, info.delta.x * 0.4)), y: 0 });
                        }}
                        onDragEnd={(_, info) => {
                          setGazeDir({ x: 0, y: 0 });
                          const steps = Math.round(-info.offset.x / 44);
                          if (steps !== 0) {
                            setCircleIndex((prev) => (prev + steps + BADGES.length * 10) % BADGES.length);
                            triggerHaptic();
                          }
                        }}
                        className="relative w-full h-full flex items-center justify-center cursor-grab active:cursor-grabbing"
                      >
                        {BADGES.map((b, idx) => {
                          const total = BADGES.length;
                          let diff = idx - circleIndex;
                          if (diff > total / 2) diff -= total;
                          if (diff < -total / 2) diff += total;
                          const angle = (diff / total) * Math.PI * 2;
                          const x = reducedMotion ? (diff === 0 ? 0 : diff * 260) : 156 * Math.sin(angle);
                          const y = reducedMotion ? 0 : 18 * Math.cos(angle) - 8;
                          const scale = reducedMotion ? (diff === 0 ? 1 : 0.4) : 0.55 + 0.45 * Math.cos(angle);
                          const rotateY = reducedMotion ? 0 : Math.max(-60, Math.min(60, -60 * Math.sin(angle)));
                          const zIndex = Math.round(50 + 40 * Math.cos(angle));
                          const visible = reducedMotion ? diff === 0 : Math.cos(angle) > -0.35;

                          return (
                            <motion.button
                              key={b.id}
                              layoutId={reducedMotion ? undefined : `badge-${b.id}`}
                              animate={{
                                x,
                                y,
                                scale,
                                rotateY,
                                opacity: visible ? 1 : 0,
                              }}
                              transition={
                                reducedMotion
                                  ? { duration: 0.15 }
                                  : {
                                      ...springCircle,
                                      layout: { duration: 0.4, delay: idx * 0.02 },
                                    }
                              }
                              onClick={() => {
                                interruptDemo();
                                setCircleIndex(idx);
                                triggerHaptic();
                              }}
                              style={{ position: 'absolute', zIndex }}
                              aria-label={b.name}
                            >
                              <BadgeSticker
                                badge={b}
                                size={220}
                                gazeX={gazeDir.x}
                                gazeY={gazeDir.y}
                                reducedMotion={reducedMotion}
                              />
                            </motion.button>
                          );
                        })}

                        {/* Accessible Prev / Next buttons for Circle */}
                        <button
                          onClick={() => {
                            interruptDemo();
                            setCircleIndex((p) => (p - 1 + BADGES.length) % BADGES.length);
                            triggerHaptic();
                          }}
                          aria-label="Previous badge"
                          className="absolute left-3 top-1/2 -translate-y-1/2 z-[95] w-8 h-8 rounded-full bg-white/80 hover:bg-white shadow flex items-center justify-center text-[#111111]"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => {
                            interruptDemo();
                            setCircleIndex((p) => (p + 1) % BADGES.length);
                            triggerHaptic();
                          }}
                          aria-label="Next badge"
                          className="absolute right-3 top-1/2 -translate-y-1/2 z-[95] w-8 h-8 rounded-full bg-white/80 hover:bg-white shadow flex items-center justify-center text-[#111111]"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </motion.div>
                    )}

                    {/* VIEW 2: LOOSE (Interactive circles with springs & 6px repulsion) */}
                    {badgeView === 'loose' && (
                      <div className="relative w-full h-full">
                        {BADGES.map((b, idx) => {
                          const node = loosePositions[idx];
                          const isTouched = looseTouched === idx;
                          const baseDiameter = LOOSE_ANCHORS[idx].r * 2;
                          return (
                            <motion.div
                              key={b.id}
                              layoutId={reducedMotion ? undefined : `badge-${b.id}`}
                              drag={!reducedMotion}
                              dragMomentum={false}
                              onDragStart={() => {
                                interruptDemo();
                                setLooseTouched(idx);
                              }}
                              onDrag={(_, info) => {
                                setLooseOffsets((prev) =>
                                  prev.map((o, i) =>
                                    i === idx ? { x: o.x + info.delta.x, y: o.y + info.delta.y } : o
                                  )
                                );
                              }}
                              onDragEnd={() => {
                                setLooseTouched(null);
                              }}
                              onPointerDown={() => {
                                interruptDemo();
                                setLooseTouched((prev) => (prev === idx ? null : idx));
                              }}
                              animate={{
                                x: node.x - baseDiameter / 2,
                                y: node.y - baseDiameter / 2,
                                scale: isTouched && !reducedMotion ? 1.7 : 1,
                              }}
                              transition={
                                reducedMotion
                                  ? { duration: 0.15 }
                                  : {
                                      type: 'spring',
                                      stiffness: 260,
                                      damping: 22,
                                      layout: { duration: 0.4, delay: idx * 0.02 },
                                    }
                              }
                              style={{
                                position: 'absolute',
                                top: 0,
                                left: 0,
                                zIndex: isTouched ? 60 : 20 + idx,
                              }}
                              className="cursor-grab active:cursor-grabbing"
                            >
                              <BadgeSticker badge={b} size={baseDiameter} reducedMotion={reducedMotion} />
                            </motion.div>
                          );
                        })}
                      </div>
                    )}

                    {/* VIEW 3: FAN (Large wheel centered below screen, neighbors at ±45° half size) */}
                    {badgeView === 'fan' && (
                      <motion.div
                        drag="x"
                        dragConstraints={{ left: 0, right: 0 }}
                        dragElastic={0.15}
                        onDragStart={() => interruptDemo()}
                        onDragEnd={(_, info) => {
                          const steps = Math.round(-info.offset.x / 48);
                          if (steps !== 0) {
                            setFanIndex((prev) => (prev + steps + BADGES.length * 10) % BADGES.length);
                            triggerHaptic();
                          }
                        }}
                        className="relative w-full h-full flex items-center justify-center cursor-grab active:cursor-grabbing"
                      >
                        {BADGES.map((b, idx) => {
                          const total = BADGES.length;
                          let diff = idx - fanIndex;
                          if (diff > total / 2) diff -= total;
                          if (diff < -total / 2) diff += total;

                          const deg = diff * 45;
                          const rad = (deg * Math.PI) / 180;
                          const radius = 215;
                          const x = reducedMotion ? 0 : Math.sin(rad) * radius;
                          const y = reducedMotion ? 0 : (1 - Math.cos(rad)) * radius - 14;
                          const scale = diff === 0 ? 1 : Math.abs(diff) === 1 ? 0.52 : 0.36;
                          const visible = reducedMotion ? diff === 0 : Math.abs(diff) <= 2;

                          return (
                            <motion.button
                              key={b.id}
                              layoutId={reducedMotion ? undefined : `badge-${b.id}`}
                              animate={{
                                x,
                                y,
                                scale,
                                rotate: reducedMotion ? 0 : deg * 0.35,
                                opacity: visible ? 1 : 0,
                              }}
                              transition={
                                reducedMotion
                                  ? { duration: 0.15 }
                                  : {
                                      type: 'spring',
                                      stiffness: 260,
                                      damping: 24,
                                      layout: { duration: 0.4, delay: idx * 0.02 },
                                    }
                              }
                              onClick={() => {
                                interruptDemo();
                                setFanIndex(idx);
                                triggerHaptic();
                              }}
                              style={{ position: 'absolute', zIndex: diff === 0 ? 60 : 30 - Math.abs(diff) }}
                              aria-label={b.name}
                            >
                              <BadgeSticker
                                badge={b}
                                size={220}
                                gazeX={gazeDir.x}
                                gazeY={gazeDir.y}
                                reducedMotion={reducedMotion}
                              />
                            </motion.button>
                          );
                        })}
                      </motion.div>
                    )}
                  </div>

                  )}

                  {/* Badge Info & Action Buttons (Circle & Fan views) */}
                  {badgeView !== 'loose' && !(drawerPreviewProgress !== null && drawerPreviewProgress < 0.85) && (
                    <div className="px-6 flex-1 flex flex-col justify-between pb-7">
                      <AnimatePresence mode="wait">
                        <motion.div
                          key={activeBadge.id}
                          initial={{ opacity: 0, y: reducedMotion ? 0 : 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: reducedMotion ? 0 : -6 }}
                          transition={{ duration: 0.16 }}
                          className="text-center"
                        >
                          <h3 className="text-[34px] font-extrabold tracking-tight text-[#111111] leading-tight">
                            {activeBadge.name}
                          </h3>
                          <p className="text-[15px] text-[#8E939E] font-medium mt-1">
                            {activeBadge.description}
                          </p>
                          {activeBadge.earned ? (
                            <p className="text-[14px] font-semibold text-[#111111] mt-2.5">
                              {activeBadge.date}
                            </p>
                          ) : (
                            <div className="mt-3 flex flex-col items-center">
                              <div className="w-36 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-[#111111] rounded-full"
                                  style={{ width: `${activeBadge.progress}%` }}
                                />
                              </div>
                              <p className="text-[13px] font-medium text-[#9CA3AF] mt-1.5">
                                Not yet · {activeBadge.progress}%
                              </p>
                            </div>
                          )}
                        </motion.div>
                      </AnimatePresence>

                      {/* Primary + Secondary Buttons */}
                      <div className="space-y-2.5 mt-4">
                        {activeBadge.earned ? (
                          <>
                            <motion.button
                              whileTap={{ scale: 0.96 }}
                              onClick={handleToggleWear}
                              className="w-full h-[52px] rounded-full bg-[#111111] text-white font-bold text-[15px] flex items-center justify-center gap-2 shadow-sm"
                            >
                              <Sparkles className="w-4 h-4" />
                              {wornBadgeId === activeBadge.id ? 'Take it off' : 'Wear it'}
                            </motion.button>

                            <AnimatePresence mode="wait">
                              {!showFriendPicker ? (
                                <motion.button
                                  key="show-friend-btn"
                                  initial={{ opacity: 0 }}
                                  animate={{ opacity: 1 }}
                                  exit={{ opacity: 0 }}
                                  whileTap={{ scale: 0.96 }}
                                  onClick={() => {
                                    interruptDemo();
                                    setShowFriendPicker(true);
                                  }}
                                  className="w-full h-[52px] rounded-full bg-[#F3F4F6] text-[#111111] font-bold text-[15px] flex items-center justify-center gap-2"
                                >
                                  <Users className="w-4 h-4" />
                                  Show a friend
                                </motion.button>
                              ) : (
                                <motion.div
                                  key="friend-picker-row"
                                  initial={{ opacity: 0, scale: 0.95 }}
                                  animate={{ opacity: 1, scale: 1 }}
                                  exit={{ opacity: 0, scale: 0.95 }}
                                  className="w-full h-[56px] rounded-full bg-[#F3F4F6] px-2 flex items-center justify-between"
                                >
                                  {FRIENDS.filter((f) => !f.isYou)
                                    .slice(0, 7)
                                    .map((f) => (
                                      <motion.button
                                        key={f.id}
                                        layoutId={reducedMotion ? undefined : `chat-pick-${f.id}`}
                                        whileHover={{ scale: 1.15 }}
                                        whileTap={{ scale: 0.92 }}
                                        onClick={() => handleSendBadgeToFriend(f.id)}
                                        aria-label={`Send badge to ${f.name}`}
                                        className="shrink-0"
                                      >
                                        <HeadSticker friendId={f.id} size={44} reducedMotion={reducedMotion} />
                                      </motion.button>
                                    ))}
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </>
                        ) : (
                          <>
                            <motion.button
                              whileTap={{ scale: 0.96 }}
                              onClick={() => {
                                interruptDemo();
                                setDrawerOpen(false);
                                setActiveTab('map');
                              }}
                              className="w-full h-[52px] rounded-full bg-[#111111] text-white font-bold text-[15px] flex items-center justify-center gap-2"
                            >
                              <MapPin className="w-4 h-4" />
                              Find someone
                            </motion.button>
                            <motion.button
                              whileTap={{ scale: 0.96 }}
                              onClick={() => interruptDemo()}
                              className="w-full h-[52px] rounded-full bg-[#F3F4F6] text-[#111111] font-bold text-[15px] flex items-center justify-center gap-2"
                            >
                              <Search className="w-4 h-4" />
                              How far
                            </motion.button>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* ==================== CHAT DRAWER WITH FRIEND ==================== */}
            <AnimatePresence>
              {activeChatFriend && (
                <motion.div
                  key="chat-drawer"
                  initial={{ y: 820 }}
                  animate={{ y: 0 }}
                  exit={{ y: 820 }}
                  transition={springDrawer}
                  className="absolute left-0 right-0 bottom-0 top-[106px] bg-white rounded-t-[40px] shadow-[0_-18px_50px_rgba(0,0,0,0.22)] z-40 flex flex-col"
                >
                  <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto mt-3 shrink-0" />

                  {/* Chat Header with Growing Friend Head */}
                  <div className="px-5 pt-1 pb-3 flex items-center justify-between border-b border-gray-100">
                    <div className="flex items-center gap-3">
                      <motion.div
                        layoutId={reducedMotion ? undefined : `chat-pick-${activeChatFriend.id}`}
                        className="-mt-6"
                      >
                        <HeadSticker
                          friendId={activeChatFriend.id}
                          size={66}
                          reducedMotion={reducedMotion}
                        />
                      </motion.div>
                      <div>
                        <h2 className="text-[19px] font-extrabold text-[#111111] leading-tight">
                          {activeChatFriend.name}
                        </h2>
                        <p className="text-[12px] font-medium text-[#9CA3AF]">
                          {activeChatFriend.walkAway} away · free till {activeChatFriend.freeUntil || '14:00'}
                        </p>
                      </div>
                    </div>
                    <motion.button
                      whileTap={{ scale: 0.96 }}
                      onClick={() => {
                        interruptDemo();
                        setActiveChatFriendId(null);
                      }}
                      aria-label="Close chat"
                      className="w-9 h-9 rounded-full bg-[#F3F4F6] flex items-center justify-center text-[#111111]"
                    >
                      <ChevronDown className="w-5 h-5" />
                    </motion.button>
                  </div>

                  {/* Chat Messages Body */}
                  <div ref={chatBodyRef} className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
                    {/* Shared Badge flying in on right */}
                    {chatSharedBadgeId && (
                      <motion.div
                        initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.5, y: 40 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        transition={springCircle}
                        className="flex flex-col items-end"
                      >
                        <BadgeSticker
                          badge={BADGES.find((b) => b.id === chatSharedBadgeId) || BADGES[0]}
                          size={86}
                          reducedMotion={reducedMotion}
                        />
                        <span className="text-[11px] font-semibold text-[#6B7280] mt-1">
                          {BADGES.find((b) => b.id === chatSharedBadgeId)?.name}
                        </span>
                      </motion.div>
                    )}

                    {/* Callum Avatar + Typing Dots or First Reply */}
                    <div className="flex flex-col items-start gap-2">
                      <HeadSticker friendId={activeChatFriend.id} size={52} reducedMotion={reducedMotion} />

                      {chatStage === 1 && (
                        <div className="px-4 py-2.5 rounded-2xl bg-[#F3F4F6] flex items-center gap-1.5">
                          {[0, 1, 2].map((dot) => (
                            <motion.span
                              key={dot}
                              animate={reducedMotion ? undefined : { y: [0, -4, 0] }}
                              transition={{
                                repeat: Infinity,
                                duration: 0.7,
                                delay: dot * 0.14,
                              }}
                              className="w-2 h-2 rounded-full bg-[#9CA3AF]"
                            />
                          ))}
                        </div>
                      )}

                      {chatStage >= 2 && (
                        <motion.div
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="px-4 py-2.5 rounded-2xl rounded-tl-md bg-[#F3F4F6] text-[14px] font-medium text-[#111111] max-w-[260px]"
                        >
                          Get in! That deserves a snack.
                        </motion.div>
                      )}
                    </div>

                    {/* User reply */}
                    {chatStage >= 3 && (
                      <motion.div
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="flex justify-end"
                      >
                        <div className="px-4 py-2.5 rounded-2xl rounded-tr-md bg-[#2563EB] text-white text-[14px] font-medium">
                          Bring the food?
                        </div>
                      </motion.div>
                    )}

                    {/* Callum second reply + Two Overlapping Pushable Photos */}
                    {chatStage >= 4 && (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="flex flex-col items-start gap-2.5"
                      >
                        <div className="px-4 py-2.5 rounded-2xl rounded-tl-md bg-[#F3F4F6] text-[14px] font-medium text-[#111111]">
                          Of course I did.
                        </div>

                        {/* Interactive Pushable Photo Stack */}
                        <div
                          className="relative h-[168px] w-[280px] cursor-grab active:cursor-grabbing"
                          onClick={() => {
                            interruptDemo();
                            setPhotoSpread((s) => (s === 0 ? 1 : 0));
                          }}
                        >
                          <motion.div
                            drag="x"
                            dragConstraints={{ left: -30, right: 60 }}
                            onDragStart={() => interruptDemo()}
                            animate={{
                              x: photoSpread ? 0 : 8,
                              rotate: photoSpread ? -8 : -5,
                            }}
                            transition={springCircle}
                            className="absolute top-1 left-0 w-[132px] h-[152px] rounded-[16px] p-1 bg-white shadow-lg"
                          >
                            <WalkPhotoCard variant={1} />
                          </motion.div>
                          <motion.div
                            drag="x"
                            dragConstraints={{ left: -40, right: 90 }}
                            onDragStart={() => interruptDemo()}
                            animate={{
                              x: photoSpread ? 118 : 66,
                              rotate: photoSpread ? 8 : 5,
                            }}
                            transition={springCircle}
                            className="absolute top-2 left-0 w-[132px] h-[152px] rounded-[16px] p-1 bg-white shadow-xl"
                          >
                            <WalkPhotoCard variant={2} />
                          </motion.div>
                        </div>
                      </motion.div>
                    )}

                    {/* Extra user-typed messages */}
                    {extraChatMsgs.map((m, i) => (
                      <div
                        key={i}
                        className={`flex ${m.from === 'you' ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`px-4 py-2.5 rounded-2xl text-[14px] font-medium ${
                            m.from === 'you'
                              ? 'bg-[#2563EB] text-white'
                              : 'bg-[#F3F4F6] text-[#111111]'
                          }`}
                        >
                          {m.text}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Chat Input + Quick Suggestion Chips */}
                  <div className="px-4 pt-2 pb-6 bg-[#F8F9FB] border-t border-gray-100">
                    <div className="flex items-center gap-2 bg-white rounded-full px-3 py-1.5 border border-gray-200 shadow-sm">
                      <MapPin className="w-4 h-4 text-[#111111] shrink-0" />
                      <input
                        type="text"
                        value={chatDraft}
                        onChange={(e) => {
                          interruptDemo();
                          setChatDraft(e.target.value);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSendChatMsg(chatDraft);
                        }}
                        placeholder={`Message ${activeChatFriend.name}`}
                        className="flex-1 text-[14px] outline-none bg-transparent text-[#111111] placeholder:text-[#9CA3AF]"
                      />
                      <motion.button
                        whileTap={{ scale: 0.94 }}
                        onClick={() => handleSendChatMsg(chatDraft || 'On my way!')}
                        aria-label="Send message"
                        className="w-7 h-7 rounded-full bg-[#2563EB] text-white flex items-center justify-center shrink-0"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </motion.button>
                    </div>
                    <div className="flex items-center justify-around mt-2 text-[13px] font-medium text-[#4B5563]">
                      {['Fancy', 'Morning', "I'm"].map((chip) => (
                        <button
                          key={chip}
                          onClick={() => handleSendChatMsg(chip)}
                          className="px-4 py-1 rounded-full hover:bg-gray-200/70 transition"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                    {/* Compact interactive iOS-style keyboard */}
                    <div className="mt-2 space-y-1.5 select-none">
                      {[
                        ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
                        ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
                        ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
                      ].map((row, rIdx) => (
                        <div key={rIdx} className="flex items-center justify-center gap-1">
                          {row.map((k) => (
                            <button
                              key={k}
                              onClick={() => {
                                interruptDemo();
                                setChatDraft((d) => d + k);
                              }}
                              className="h-[34px] min-w-[30px] flex-1 max-w-[34px] rounded-[7px] bg-white shadow-[0_1px_0_rgba(0,0,0,0.22)] text-[15px] font-medium text-[#111111] active:bg-gray-200"
                            >
                              {k}
                            </button>
                          ))}
                        </div>
                      ))}
                      <div className="flex items-center gap-1.5 pt-0.5">
                        <span className="h-[34px] px-3 rounded-[7px] bg-[#D1D5DB] text-[12px] font-semibold flex items-center justify-center text-[#111111]">
                          123
                        </span>
                        <button
                          onClick={() => {
                            interruptDemo();
                            setChatDraft((d) => d + ' ');
                          }}
                          className="h-[34px] flex-1 rounded-[7px] bg-white shadow-[0_1px_0_rgba(0,0,0,0.22)] text-[12px] text-[#6B7280]"
                        >
                          space
                        </button>
                        <button
                          onClick={() => handleSendChatMsg(chatDraft || 'On my way!')}
                          className="h-[34px] px-4 rounded-[7px] bg-[#D1D5DB] text-[12px] font-semibold text-[#111111]"
                        >
                          return
                        </button>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* ==================== FLOATING WHITE PILL TAB BAR (361 × 64 px) ==================== */}
            {!drawerOpen && !activeChatFriendId && (
              <nav
                aria-label="Main navigation"
                className="absolute bottom-[22px] left-1/2 -translate-x-1/2 w-[361px] h-[64px] bg-white/95 backdrop-blur-md rounded-full shadow-[0_10px_30px_rgba(0,0,0,0.12)] border border-gray-100/90 px-3 flex items-center justify-around z-30"
              >
                {(
                  [
                    { id: 'map', label: 'Map', Icon: MapPin },
                    { id: 'leaderboard', label: 'Leaderboard', Icon: BarChart2 },
                    { id: 'chats', label: 'Chats', Icon: MessageCircle, badge: 3 },
                    { id: 'shop', label: 'Shop', Icon: Store },
                  ] as const
                ).map(({ id, label, Icon, ...rest }) => {
                  const active = activeTab === id;
                  const badgeCount = 'badge' in rest ? rest.badge : undefined;
                  return (
                    <motion.button
                      key={id}
                      whileTap={{ scale: 0.96 }}
                      onClick={() => {
                        interruptDemo();
                        setActiveTab(id);
                      }}
                      className={`relative flex flex-col items-center justify-center w-[78px] h-[48px] rounded-full transition-colors ${
                        active ? 'text-[#111111]' : 'text-[#9CA3AF]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="tab-pill-bg"
                          transition={springCol}
                          className="absolute inset-0 bg-[#F3F4F6] rounded-full"
                        />
                      )}
                      <span className="relative z-10">
                        <Icon className="w-[20px] h-[20px] stroke-[2.2]" />
                        {badgeCount && (
                          <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#EF4444] text-white text-[10px] font-extrabold flex items-center justify-center shadow-sm">
                            {badgeCount}
                          </span>
                        )}
                      </span>
                      <span className="relative z-10 text-[10px] font-bold mt-0.5">{label}</span>
                    </motion.button>
                  );
                })}
              </nav>
            )}
          </LayoutGroup>
      </div>
    </div>
  );
}

export default WalkingApp;
