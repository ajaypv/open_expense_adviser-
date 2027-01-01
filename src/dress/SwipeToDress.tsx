import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  useVelocity,
  animate,
} from 'motion/react';
import { ChevronDown, Droplets, Plus, Shuffle, Sparkles, Trash2 } from 'lucide-react';
import { GARMENT_ASSETS } from './garmentAssets';
import { AddGarmentSheet } from './AddGarmentSheet';
import { TryOnSheet } from './TryOnSheet';
import {
  deleteCustomGarment,
  getWardrobeFlags,
  listCustomGarments,
  saveCustomGarment,
  saveWardrobeFlags,
  type CustomGarment,
} from './wardrobeStore';

export type Category = 'top' | 'bottom' | 'shoe' | 'dress';
export type ViewMode = 'home' | 'closet' | 'chat' | 'rail';

export interface Garment {
  id: string;
  name: string;
  category: Category;
  src: string;
  custom?: boolean;
  weather?: string;
}

export interface OutfitIndices {
  top: number;
  bottom: number;
  shoe: number;
}

export interface SwipeToDressProps {
  /** Override OS prefers-reduced-motion for testing/demo controls */
  forceReducedMotion?: boolean;
  /** Controlled view mode hook for demo / verification harness */
  externalMode?: ViewMode | null;
  onModeChange?: (mode: ViewMode) => void;
  /** Optional imperative handle exposed on window for frame capture scripts */
  exposeTestApi?: boolean;
  /** Optional control rendered on the right side of the header (e.g. app ModeSwitch) */
  headerRight?: React.ReactNode;
}

export const TOPS: Garment[] = [
  { id: 'top-cobalt', name: 'Cobalt Ribbed Sweater', category: 'top', src: GARMENT_ASSETS['top-cobalt'] },
  { id: 'top-moto', name: 'Black Leather Moto Jacket', category: 'top', src: GARMENT_ASSETS['top-moto'] },
  { id: 'top-pink', name: 'Pink Mohair Cardigan', category: 'top', src: GARMENT_ASSETS['top-pink'] },
  { id: 'top-orange', name: 'Burnt Orange Puffer', category: 'top', src: GARMENT_ASSETS['top-orange'] },
  { id: 'top-lavender', name: 'Lavender Crewneck', category: 'top', src: GARMENT_ASSETS['top-lavender'] },
  { id: 'top-yellow', name: 'Yellow Hooded Raincoat', category: 'top', src: GARMENT_ASSETS['top-yellow'] },
];

export const BOTTOMS: Garment[] = [
  { id: 'bottom-black', name: 'Black Pleated Trousers', category: 'bottom', src: GARMENT_ASSETS['bottom-black'] },
  { id: 'bottom-cream', name: 'Cream Wide Trousers', category: 'bottom', src: GARMENT_ASSETS['bottom-cream'] },
  { id: 'bottom-burgundy', name: 'Burgundy Wide Trousers', category: 'bottom', src: GARMENT_ASSETS['bottom-burgundy'] },
  { id: 'bottom-camel', name: 'Camel Tailored Trousers', category: 'bottom', src: GARMENT_ASSETS['bottom-camel'] },
  { id: 'bottom-charcoal', name: 'Charcoal Pinstripe Trousers', category: 'bottom', src: GARMENT_ASSETS['bottom-charcoal'] },
  { id: 'bottom-jeans', name: 'Light-Wash Denim Jeans', category: 'bottom', src: GARMENT_ASSETS['bottom-jeans'] },
];

export const SHOES: Garment[] = [
  { id: 'shoe-white', name: 'White Leather Sneakers', category: 'shoe', src: GARMENT_ASSETS['shoe-white'] },
  { id: 'shoe-chelsea', name: 'Black Chelsea Boots', category: 'shoe', src: GARMENT_ASSETS['shoe-chelsea'] },
  { id: 'shoe-loafers', name: 'Beige Suede Loafers', category: 'shoe', src: GARMENT_ASSETS['shoe-loafers'] },
  { id: 'shoe-runners', name: 'Grey Retro Runners', category: 'shoe', src: GARMENT_ASSETS['shoe-runners'] },
  { id: 'shoe-burgundy', name: 'Burgundy Canvas Sneakers', category: 'shoe', src: GARMENT_ASSETS['shoe-burgundy'] },
  { id: 'shoe-red', name: 'Red Rain Boots', category: 'shoe', src: GARMENT_ASSETS['shoe-red'] },
];

const wrapIndex = (index: number, length: number) => ((index % length) + length) % length;

const LAYOUT_SPRING = {
  type: 'spring' as const,
  stiffness: 330,
  damping: 30,
  mass: 0.9,
};

const SNAP_SPRING = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 30,
  mass: 0.85,
};

/** 2x2 dot grid icon matching reference header button */
const GridDotsIcon: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <rect x="2.5" y="2.5" width="4" height="4" rx="1.2" fill="#181818" />
    <rect x="9.5" y="2.5" width="4" height="4" rx="1.2" fill="#181818" />
    <rect x="2.5" y="9.5" width="4" height="4" rx="1.2" fill="#181818" />
    <rect x="9.5" y="9.5" width="4" height="4" rx="1.2" fill="#181818" />
  </svg>
);

/** Minimalist wire hanger SVG matching reference rail screen */
const WireHanger: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    width="76"
    height="34"
    viewBox="0 0 76 34"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M38 11.5C38 7.6 42.2 6.6 42.2 4C42.2 2.2 40.3 1 38.2 1C36.1 1 34.6 2.3 34.6 4"
      stroke="#232220"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    <path
      d="M38 11.5L7 29.5C5.4 30.4 6 32.5 7.8 32.5H68.2C70 32.5 70.6 30.4 69 29.5L38 11.5Z"
      stroke="#232220"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  </svg>
);

interface CarouselRowProps {
  items: Garment[];
  activeIndex: number;
  onChangeIndex: (nextIndex: number) => void;
  rowHeightClass: string;
  imgClass: string;
  neighborOffset: number;
  zIndexClass: string;
  reducedMotion: boolean;
  isSpinning: boolean;
  spinDirection: number;
  enableLayoutId: boolean;
  ariaLabel: string;
}

const GarmentCarouselRow: React.FC<CarouselRowProps> = ({
  items,
  activeIndex,
  onChangeIndex,
  rowHeightClass,
  imgClass,
  neighborOffset,
  zIndexClass,
  reducedMotion,
  isSpinning,
  spinDirection,
  enableLayoutId,
  ariaLabel,
}) => {
  const dragX = useMotionValue(0);
  const dragVelocity = useVelocity(dragX);
  const rawSkew = useTransform(dragVelocity, [-1400, 0, 1400], [11, 0, -11]);
  const clothSkew = useSpring(rawSkew, { stiffness: 260, damping: 22, mass: 0.65 });

  const isDraggingRef = useRef(false);
  const startXRef = useRef(0);
  const lastXRef = useRef(0);
  const lastTimeRef = useRef(0);
  const velocityRef = useRef(0);
  const animRef = useRef<ReturnType<typeof animate> | null>(null);

  const prevIdx = wrapIndex(activeIndex - 1, items.length);
  const nextIdx = wrapIndex(activeIndex + 1, items.length);

  const prevItem = items[prevIdx];
  const currentItem = items[activeIndex];
  const nextItem = items[nextIdx];

  const stepTo = useCallback(
    (delta: number) => {
      if (animRef.current) {
        animRef.current.stop();
      }
      const targetIdx = wrapIndex(activeIndex + delta, items.length);
      onChangeIndex(targetIdx);
      if (reducedMotion) {
        dragX.set(0);
        return;
      }
      const startOffset =
        delta > 0 ? Math.min(neighborOffset * 0.5, 118) : -Math.min(neighborOffset * 0.5, 118);
      dragX.set(startOffset);
      animRef.current = animate(dragX, 0, SNAP_SPRING);
    },
    [activeIndex, dragX, items.length, neighborOffset, onChangeIndex, reducedMotion]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isSpinning) return;
    if (animRef.current) animRef.current.stop();
    isDraggingRef.current = true;
    startXRef.current = e.clientX;
    lastXRef.current = e.clientX;
    lastTimeRef.current = performance.now();
    velocityRef.current = 0;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    const now = performance.now();
    const dx = e.clientX - startXRef.current;
    const dt = Math.max(now - lastTimeRef.current, 1);
    velocityRef.current = ((e.clientX - lastXRef.current) / dt) * 1000;
    lastXRef.current = e.clientX;
    lastTimeRef.current = now;
    if (!reducedMotion) {
      dragX.set(dx);
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
    const dx = e.clientX - startXRef.current;
    const vx = velocityRef.current;

    const shouldNext = dx < -46 || vx < -280;
    const shouldPrev = dx > 46 || vx > 280;

    if (shouldNext) {
      const targetIdx = wrapIndex(activeIndex + 1, items.length);
      onChangeIndex(targetIdx);
      if (reducedMotion) {
        dragX.set(0);
      } else {
        dragX.set(dx + neighborOffset);
        animRef.current = animate(dragX, 0, SNAP_SPRING);
      }
    } else if (shouldPrev) {
      const targetIdx = wrapIndex(activeIndex - 1, items.length);
      onChangeIndex(targetIdx);
      if (reducedMotion) {
        dragX.set(0);
      } else {
        dragX.set(dx - neighborOffset);
        animRef.current = animate(dragX, 0, SNAP_SPRING);
      }
    } else {
      if (reducedMotion) {
        dragX.set(0);
      } else {
        animRef.current = animate(dragX, 0, SNAP_SPRING);
      }
    }
  };

  // Opacity & scale transforms driven purely by dragX (GPU only)
  const centerOpacity = useTransform(dragX, [-neighborOffset, 0, neighborOffset], [0.35, 1, 0.35]);
  const centerScale = useTransform(dragX, [-neighborOffset, 0, neighborOffset], [0.88, 1, 0.88]);
  const leftOpacity = useTransform(dragX, [0, neighborOffset], [0.35, 1]);
  const leftScale = useTransform(dragX, [0, neighborOffset], [0.88, 1]);
  const rightOpacity = useTransform(dragX, [-neighborOffset, 0], [1, 0.35]);
  const rightScale = useTransform(dragX, [-neighborOffset, 0], [1, 0.88]);

  const leftX = useTransform(dragX, (v) => v - neighborOffset);
  const rightX = useTransform(dragX, (v) => v + neighborOffset);

  const spinSkew = !reducedMotion && isSpinning ? spinDirection * -7.5 : 0;

  return (
    <div
      role="region"
      aria-label={ariaLabel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      className={`relative w-full ${rowHeightClass} flex items-center justify-center select-none touch-pan-y cursor-grab active:cursor-grabbing ${zIndexClass}`}
    >
      {/* Left neighbour (faded ~35%) */}
      <motion.button
        type="button"
        aria-label={`Previous ${prevItem.name}`}
        onClick={(e) => {
          e.stopPropagation();
          stepTo(-1);
        }}
        style={{
          x: reducedMotion ? -neighborOffset : leftX,
          opacity: reducedMotion ? 0.35 : leftOpacity,
          scale: reducedMotion ? 0.88 : leftScale,
          skewX: reducedMotion ? 0 : clothSkew,
        }}
        className="absolute flex items-center justify-center focus:outline-none pointer-events-auto"
      >
        <motion.img
          layoutId={enableLayoutId ? `garment-${prevItem.id}` : undefined}
          transition={reducedMotion ? { duration: 0.16 } : LAYOUT_SPRING}
          src={prevItem.src}
          alt={prevItem.name}
          draggable={false}
          className={`${imgClass} object-contain garment-shadow-soft pointer-events-none`}
        />
      </motion.button>

      {/* Active centre garment */}
      <motion.div
        style={{
          x: reducedMotion ? 0 : dragX,
          opacity: reducedMotion ? 1 : centerOpacity,
          scale: reducedMotion ? 1 : centerScale,
          skewX: reducedMotion ? 0 : isSpinning ? spinSkew : clothSkew,
        }}
        animate={
          isSpinning && !reducedMotion
            ? {
                x: [spinDirection * 24, 0],
                transition: { duration: 0.11, ease: 'easeOut' },
              }
            : undefined
        }
        className="relative flex items-center justify-center"
      >
        <motion.img
          key={reducedMotion ? currentItem.id : undefined}
          layoutId={enableLayoutId ? `garment-${currentItem.id}` : undefined}
          initial={reducedMotion ? { opacity: 0 } : false}
          animate={reducedMotion ? { opacity: 1 } : undefined}
          transition={reducedMotion ? { duration: 0.18 } : LAYOUT_SPRING}
          src={currentItem.src}
          alt={currentItem.name}
          draggable={false}
          className={`${imgClass} object-contain garment-shadow pointer-events-none`}
        />
      </motion.div>

      {/* Right neighbour (faded ~35%) */}
      <motion.button
        type="button"
        aria-label={`Next ${nextItem.name}`}
        onClick={(e) => {
          e.stopPropagation();
          stepTo(1);
        }}
        style={{
          x: reducedMotion ? neighborOffset : rightX,
          opacity: reducedMotion ? 0.35 : rightOpacity,
          scale: reducedMotion ? 0.88 : rightScale,
          skewX: reducedMotion ? 0 : clothSkew,
        }}
        className="absolute flex items-center justify-center focus:outline-none pointer-events-auto"
      >
        <motion.img
          layoutId={enableLayoutId ? `garment-${nextItem.id}` : undefined}
          transition={reducedMotion ? { duration: 0.16 } : LAYOUT_SPRING}
          src={nextItem.src}
          alt={nextItem.name}
          draggable={false}
          className={`${imgClass} object-contain garment-shadow-soft pointer-events-none`}
        />
      </motion.button>
    </div>
  );
};

export const SwipeToDress: React.FC<SwipeToDressProps> = ({
  forceReducedMotion = false,
  externalMode = null,
  onModeChange,
  exposeTestApi = false,
  headerRight,
}) => {
  const osReducedMotion = useReducedMotion();
  const reducedMotion = forceReducedMotion || Boolean(osReducedMotion);

  const [mode, setModeInternal] = useState<ViewMode>('home');
  const [outfit, setOutfit] = useState<OutfitIndices>({ top: 0, bottom: 0, shoe: 0 });
  const [dayLabel, setDayLabel] = useState<{ day: string; weather: string }>({
    day: 'Tuesday',
    weather: '9°, rain from four',
  });
  const [customItems, setCustomItems] = useState<CustomGarment[]>([]);
  const [laundryIds, setLaundryIds] = useState<string[]>([]);
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);
  const [closetView, setClosetView] = useState<'clean' | 'laundry'>('clean');
  const [manageMode, setManageMode] = useState(false);
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [tryOnOpen, setTryOnOpen] = useState(false);

  // Load user-added garments & wardrobe flags from IndexedDB
  useEffect(() => {
    void Promise.all([listCustomGarments(), getWardrobeFlags()])
      .then(([items, flags]) => {
        setCustomItems(items);
        setLaundryIds(flags.laundryIds);
        setHiddenIds(flags.hiddenIds);
      })
      .catch(() => {});
  }, []);

  const laundrySet = useMemo(() => new Set(laundryIds), [laundryIds]);
  const hiddenSet = useMemo(() => new Set(hiddenIds), [hiddenIds]);

  const allTopsRaw = useMemo<Garment[]>(
    () => [
      ...customItems
        .filter((i) => i.category === 'top' || i.category === 'dress')
        .map((i) => ({ id: i.id, name: i.name, category: i.category, src: i.src, custom: true, weather: i.weather })),
      ...TOPS,
    ].filter((g) => !hiddenSet.has(g.id)),
    [customItems, hiddenSet]
  );
  const allBottomsRaw = useMemo<Garment[]>(
    () => [
      ...customItems
        .filter((i) => i.category === 'bottom')
        .map((i) => ({ id: i.id, name: i.name, category: i.category, src: i.src, custom: true, weather: i.weather })),
      ...BOTTOMS,
    ].filter((g) => !hiddenSet.has(g.id)),
    [customItems, hiddenSet]
  );
  const allShoesRaw = useMemo<Garment[]>(
    () => [
      ...customItems
        .filter((i) => i.category === 'shoe')
        .map((i) => ({ id: i.id, name: i.name, category: i.category, src: i.src, custom: true, weather: i.weather })),
      ...SHOES,
    ].filter((g) => !hiddenSet.has(g.id)),
    [customItems, hiddenSet]
  );

  // Active carousels exclude laundry items (falling back to all if every item in a row is in laundry)
  const allTops = useMemo<Garment[]>(() => {
    const clean = allTopsRaw.filter((g) => !laundrySet.has(g.id));
    return clean.length > 0 ? clean : allTopsRaw.length > 0 ? allTopsRaw : TOPS;
  }, [allTopsRaw, laundrySet]);
  const allBottoms = useMemo<Garment[]>(() => {
    const clean = allBottomsRaw.filter((g) => !laundrySet.has(g.id));
    return clean.length > 0 ? clean : allBottomsRaw.length > 0 ? allBottomsRaw : BOTTOMS;
  }, [allBottomsRaw, laundrySet]);
  const allShoes = useMemo<Garment[]>(() => {
    const clean = allShoesRaw.filter((g) => !laundrySet.has(g.id));
    return clean.length > 0 ? clean : allShoesRaw.length > 0 ? allShoesRaw : SHOES;
  }, [allShoesRaw, laundrySet]);

  const laundryItems = useMemo<Array<{ item: Garment; slot: 'top' | 'bottom' | 'shoe' }>>(
    () => [
      ...allTopsRaw.filter((g) => laundrySet.has(g.id)).map((item) => ({ item, slot: 'top' as const })),
      ...allBottomsRaw.filter((g) => laundrySet.has(g.id)).map((item) => ({ item, slot: 'bottom' as const })),
      ...allShoesRaw.filter((g) => laundrySet.has(g.id)).map((item) => ({ item, slot: 'shoe' as const })),
    ],
    [allTopsRaw, allBottomsRaw, allShoesRaw, laundrySet]
  );

  // Shuffle spin states per row (different speeds, staggered stops)
  const [spinningRows, setSpinningRows] = useState<{ top: boolean; bottom: boolean; shoe: boolean }>({
    top: false,
    bottom: false,
    shoe: false,
  });
  const shuffleTimersRef = useRef<number[]>([]);

  // Closet recently-tapped piece (for curved arc lift & z-index priority)
  const [flyingGarmentId, setFlyingGarmentId] = useState<string | null>(null);

  // Chat state — snapshot Maya's suggestion when the sheet opens so it stays stable after swap!
  const [chatStage, setChatStage] = useState<'typing' | 'replied' | 'swapped'>('typing');
  const [chatSuggestion, setChatSuggestion] = useState<{ shoeIdx: number; text: string }>({
    shoeIdx: 5,
    text: 'Love the coat. Red boots though!',
  });
  const [userDraft, setUserDraft] = useState('');
  const [extraMessages, setExtraMessages] = useState<Array<{ from: 'me' | 'maya'; text: string }>>([]);
  const chatTimerRef = useRef<number | null>(null);
  const outfitRef = useRef(outfit);
  outfitRef.current = outfit;

  // Rail scroll focus ('today' centers Today · Tue 22, matching 21133 ms)
  const [railFocus, setRailFocus] = useState<'mon' | 'today'>('today');

  const setMode = useCallback(
    (next: ViewMode) => {
      shuffleTimersRef.current.forEach((id) => window.clearTimeout(id));
      shuffleTimersRef.current = [];
      setSpinningRows({ top: false, bottom: false, shoe: false });
      setModeInternal(next);
      onModeChange?.(next);
    },
    [onModeChange]
  );

  useEffect(() => {
    if (externalMode && externalMode !== mode) {
      setMode(externalMode);
    }
  }, [externalMode, mode, setMode]);

  // Trigger typing dots -> Maya's suggestion when opening chat
  useEffect(() => {
    if (chatTimerRef.current) {
      window.clearTimeout(chatTimerRef.current);
      chatTimerRef.current = null;
    }
    if (mode === 'chat') {
      const redIdx = SHOES.findIndex((s) => s.id === 'shoe-red');
      const chelseaIdx = SHOES.findIndex((s) => s.id === 'shoe-chelsea');
      const alreadyRed = outfitRef.current.shoe === redIdx;
      setChatSuggestion({
        shoeIdx: alreadyRed ? chelseaIdx : redIdx,
        text: alreadyRed
          ? 'Love it. Try the Chelsea boots though!'
          : 'Love the coat. Red boots though!',
      });
      setChatStage('typing');
      setExtraMessages([]);
      chatTimerRef.current = window.setTimeout(
        () => {
          setChatStage('replied');
        },
        reducedMotion ? 160 : 880
      );
    }
    return () => {
      if (chatTimerRef.current) {
        window.clearTimeout(chatTimerRef.current);
      }
    };
  }, [mode, reducedMotion]);

  // Cleanup all timers on unmount
  useEffect(() => {
    return () => {
      shuffleTimersRef.current.forEach((id) => window.clearTimeout(id));
      if (chatTimerRef.current) window.clearTimeout(chatTimerRef.current);
    };
  }, []);

  const currentTop = allTops[outfit.top % allTops.length] ?? allTops[0];
  const currentBottom = allBottoms[outfit.bottom % allBottoms.length] ?? allBottoms[0];
  const currentShoe = allShoes[outfit.shoe % allShoes.length] ?? allShoes[0];
  const isDressActive = currentTop?.category === 'dress';
  const suggestedShoe = allShoes[chatSuggestion.shoeIdx % allShoes.length] ?? SHOES[0];

  // Slot-machine staggered shuffle (interruptible on rapid taps)
  const handleShuffle = useCallback(() => {
    shuffleTimersRef.current.forEach((id) => window.clearTimeout(id));
    shuffleTimersRef.current = [];

    const pickOther = (curr: number, len: number) => {
      if (len <= 1) return 0;
      const offset = 1 + Math.floor(Math.random() * (len - 1));
      return (curr + offset) % len;
    };

    const targetTop = pickOther(outfit.top, allTops.length);
    const targetBottom = pickOther(outfit.bottom, allBottoms.length);
    const targetShoe = pickOther(outfit.shoe, allShoes.length);

    if (reducedMotion) {
      setOutfit({ top: targetTop, bottom: targetBottom, shoe: targetShoe });
      return;
    }

    setSpinningRows({ top: true, bottom: true, shoe: true });

    const scheduleRowSpin = (
      key: 'top' | 'bottom' | 'shoe',
      steps: number,
      intervalMs: number,
      finalIndex: number
    ) => {
      for (let i = 1; i <= steps; i++) {
        const isLast = i === steps;
        const t = window.setTimeout(() => {
          setOutfit((prev) => ({
            ...prev,
            [key]: isLast
              ? finalIndex
              : wrapIndex(
                  prev[key] + 1,
                  key === 'top' ? allTops.length : key === 'bottom' ? allBottoms.length : allShoes.length
                ),
          }));
          if (isLast) {
            setSpinningRows((prev) => ({ ...prev, [key]: false }));
          }
        }, i * intervalMs);
        shuffleTimersRef.current.push(t);
      }
    };

    scheduleRowSpin('top', 7, 90, targetTop);
    scheduleRowSpin('bottom', 9, 115, targetBottom);
    scheduleRowSpin('shoe', 10, 142, targetShoe);
  }, [allBottoms.length, allShoes.length, allTops.length, outfit.bottom, outfit.shoe, outfit.top, reducedMotion]);

  // Swap garment from Closet grid with curved arc lift
  const handleClosetSelect = useCallback((category: Category, index: number, id: string) => {
    const slot: 'top' | 'bottom' | 'shoe' = category === 'dress' ? 'top' : category;
    setFlyingGarmentId(id);
    setOutfit((prev) => ({ ...prev, [slot]: index }));
    window.setTimeout(() => {
      setFlyingGarmentId((curr) => (curr === id ? null : curr));
    }, 520);
  }, []);

  const handleAddGarment = useCallback(async (item: CustomGarment) => {
    await saveCustomGarment(item);
    setCustomItems((prev) => [item, ...prev.filter((p) => p.id !== item.id)]);
    if (item.category === 'top' || item.category === 'dress') {
      setOutfit((prev) => ({ ...prev, top: 0 }));
    } else if (item.category === 'bottom') {
      setOutfit((prev) => ({ ...prev, bottom: 0 }));
    } else {
      setOutfit((prev) => ({ ...prev, shoe: 0 }));
    }
  }, []);

  const handleDeleteGarment = useCallback(
    async (item: Garment, slot: 'top' | 'bottom' | 'shoe') => {
      if (item.custom) {
        await deleteCustomGarment(item.id);
        setCustomItems((prev) => prev.filter((p) => p.id !== item.id));
      }
      const nextHidden = item.custom ? hiddenIds : Array.from(new Set([...hiddenIds, item.id]));
      const nextLaundry = laundryIds.filter((id) => id !== item.id);
      setHiddenIds(nextHidden);
      setLaundryIds(nextLaundry);
      await saveWardrobeFlags({ laundryIds: nextLaundry, hiddenIds: nextHidden });
      setOutfit((prev) => ({ ...prev, [slot]: 0 }));
    },
    [hiddenIds, laundryIds]
  );

  const handleToggleLaundry = useCallback(
    async (id: string, slot: 'top' | 'bottom' | 'shoe') => {
      const inLaundry = laundryIds.includes(id);
      const nextLaundry = inLaundry
        ? laundryIds.filter((x) => x !== id)
        : [...laundryIds, id];
      setLaundryIds(nextLaundry);
      await saveWardrobeFlags({ laundryIds: nextLaundry, hiddenIds });
      if (!inLaundry) {
        setOutfit((prev) => ({ ...prev, [slot]: 0 }));
      }
    },
    [hiddenIds, laundryIds]
  );

  // Apply Maya's shoe suggestion live inside the chat message
  const handleApplySuggestion = useCallback(() => {
    setOutfit((prev) => ({ ...prev, shoe: chatSuggestion.shoeIdx }));
    setChatStage('swapped');
  }, [chatSuggestion.shoeIdx]);

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = userDraft.trim();
    if (!trimmed) return;
    setUserDraft('');
    setExtraMessages((prev) => [...prev, { from: 'me', text: trimmed }]);
    window.setTimeout(
      () => {
        setExtraMessages((prev) => [
          ...prev,
          { from: 'maya', text: '10/10 — definitely wear it.' },
        ]);
      },
      reducedMotion ? 120 : 500
    );
  };

  // Expose deterministic test API for side-by-side frame capture verification
  useEffect(() => {
    if (!exposeTestApi) return;
    (window as unknown as Record<string, unknown>).__SWIPE_TO_DRESS__ = {
      setMode,
      setOutfit,
      setChatStage,
      setRailFocus,
      handleShuffle,
      handleApplySuggestion,
    };
    return () => {
      delete (window as unknown as Record<string, unknown>).__SWIPE_TO_DRESS__;
    };
  }, [exposeTestApi, handleApplySuggestion, handleShuffle, setMode]);

  const closetTops = useMemo(
    () => allTops.map((item, idx) => ({ item, idx })).filter(({ idx }) => idx !== outfit.top % allTops.length),
    [allTops, outfit.top]
  );
  const closetBottoms = useMemo(
    () => allBottoms.map((item, idx) => ({ item, idx })).filter(({ idx }) => idx !== outfit.bottom % allBottoms.length),
    [allBottoms, outfit.bottom]
  );
  const closetShoes = useMemo(
    () => allShoes.map((item, idx) => ({ item, idx })).filter(({ idx }) => idx !== outfit.shoe % allShoes.length),
    [allShoes, outfit.shoe]
  );

  const headerCopy = useMemo(() => {
    if (mode === 'closet') {
      return { title: 'Closet', subtitle: 'Tap to try it on' };
    }
    if (mode === 'rail') {
      return { title: 'On the rail', subtitle: '4 days, no repeats' };
    }
    return { title: dayLabel.day, subtitle: dayLabel.weather };
  }, [dayLabel, mode]);

  const fadeTransition = { duration: reducedMotion ? 0.14 : 0.24, ease: [0.22, 1, 0.36, 1] as const };

  return (
    <LayoutGroup id="outfit-picker-shared">
      <div className="relative w-full h-full bg-[#F5F3EF] text-[#161616] overflow-hidden flex flex-col font-sans select-none">
        {/* App Header */}
        <motion.header
          animate={{ opacity: mode === 'chat' ? 0.6 : 1 }}
          transition={fadeTransition}
          className="relative z-30 flex w-full max-w-3xl mx-auto items-center justify-between gap-3 px-5 sm:px-6 pt-[max(0.875rem,env(safe-area-inset-top))] pb-2 shrink-0"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${headerCopy.title}-${headerCopy.subtitle}`}
              initial={{ opacity: 0, y: reducedMotion ? 0 : 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: reducedMotion ? 0 : -4 }}
              transition={fadeTransition}
              className="min-w-0"
            >
              <h1 className="text-[24px] sm:text-[26px] leading-[1.12] font-semibold tracking-[-0.025em] text-[#161616] truncate">
                {headerCopy.title}
              </h1>
              <p className="text-[12.5px] leading-[1.35] text-[#7A7772] mt-[2px] truncate">
                {headerCopy.subtitle}
              </p>
            </motion.div>
          </AnimatePresence>

          <div className="flex items-center gap-2 shrink-0">
            {/* + Add garment pill (visible in Closet) */}
            <AnimatePresence>
              {mode === 'closet' && (
                <motion.button
                  type="button"
                  aria-label="Add garment"
                  onClick={() => setAddSheetOpen(true)}
                  initial={{ opacity: 0, scale: reducedMotion ? 1 : 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: reducedMotion ? 1 : 0.85 }}
                  whileTap={reducedMotion ? undefined : { scale: 0.92 }}
                  transition={fadeTransition}
                  className="inline-flex h-[40px] items-center gap-1 rounded-full bg-[#161616] px-3.5 text-[13px] font-medium text-white shadow-[0_2px_10px_rgba(0,0,0,0.14)] hover:bg-neutral-800 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Add
                </motion.button>
              )}
            </AnimatePresence>
            {/* Grid / Closet button (visible on Home) */}
            <AnimatePresence>
              {mode === 'home' && (
                <motion.button
                  type="button"
                  aria-label="Open closet grid"
                  onClick={() => setMode('closet')}
                  initial={{ opacity: 0, scale: reducedMotion ? 1 : 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: reducedMotion ? 1 : 0.85 }}
                  whileTap={reducedMotion ? undefined : { scale: 0.92 }}
                  transition={fadeTransition}
                  className="w-[40px] h-[40px] rounded-full bg-white shadow-[0_2px_10px_rgba(0,0,0,0.06)] flex items-center justify-center hover:bg-neutral-50 transition-colors"
                >
                  <GridDotsIcon />
                </motion.button>
              )}
            </AnimatePresence>
            {headerRight}
          </div>
        </motion.header>

        {/* Main Interactive Stage */}
        <div className="relative flex-1 w-full max-w-3xl mx-auto overflow-hidden">
          {/* === HOME VIEW (also rendered dimmed behind Chat sheet) === */}
          {(mode === 'home' || mode === 'chat') && (
            <motion.div
              animate={{
                opacity: mode === 'chat' ? 0.25 : 1,
                scale: mode === 'chat' && !reducedMotion ? 0.96 : 1,
              }}
              transition={fadeTransition}
              className="absolute inset-0 flex flex-col items-center justify-center pb-1"
            >
              <GarmentCarouselRow
                items={allTops}
                activeIndex={outfit.top % allTops.length}
                onChangeIndex={(idx) => setOutfit((p) => ({ ...p, top: idx }))}
                rowHeightClass={isDressActive ? 'h-[470px]' : 'h-[214px]'}
                imgClass={isDressActive ? 'h-[458px] w-[268px]' : 'h-[210px] w-[232px]'}
                neighborOffset={226}
                zIndexClass="z-30"
                reducedMotion={reducedMotion}
                isSpinning={spinningRows.top}
                spinDirection={1}
                enableLayoutId={mode === 'home'}
                ariaLabel="Tops and dresses carousel"
              />
              <motion.div
                animate={{
                  opacity: isDressActive ? 0 : 1,
                  scale: isDressActive ? 0.9 : 1,
                  height: isDressActive ? 0 : 270,
                }}
                transition={{ duration: reducedMotion ? 0.14 : 0.28, ease: [0.22, 1, 0.36, 1] }}
                className={`w-full overflow-hidden flex items-center justify-center ${isDressActive ? 'pointer-events-none' : ''}`}
              >
                <GarmentCarouselRow
                  items={allBottoms}
                  activeIndex={outfit.bottom % allBottoms.length}
                  onChangeIndex={(idx) => setOutfit((p) => ({ ...p, bottom: idx }))}
                  rowHeightClass="h-[286px] -mt-[16px]"
                  imgClass="h-[282px] w-[202px]"
                  neighborOffset={222}
                  zIndexClass="z-20"
                  reducedMotion={reducedMotion}
                  isSpinning={spinningRows.bottom}
                  spinDirection={-1}
                  enableLayoutId={mode === 'home'}
                  ariaLabel="Trousers carousel"
                />
              </motion.div>
              <GarmentCarouselRow
                items={allShoes}
                activeIndex={outfit.shoe % allShoes.length}
                onChangeIndex={(idx) => setOutfit((p) => ({ ...p, shoe: idx }))}
                rowHeightClass="h-[96px] -mt-[12px]"
                imgClass="h-[92px] w-[148px]"
                neighborOffset={202}
                zIndexClass="z-10"
                reducedMotion={reducedMotion}
                isSpinning={spinningRows.shoe}
                spinDirection={1}
                enableLayoutId={mode === 'home'}
                ariaLabel="Shoes carousel"
              />
            </motion.div>
          )}

          {/* === CLOSET VIEW === */}
          {mode === 'closet' && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={fadeTransition}
              className="absolute inset-0 flex px-4 pt-1 pb-2 gap-1"
            >
              {/* Left column: Current outfit stack */}
              <div className="w-[46%] h-full flex flex-col items-center justify-center pr-1">
                <div className="relative z-30 flex items-center justify-center h-[176px]">
                  <motion.img
                    layoutId={`garment-${currentTop.id}`}
                    transition={reducedMotion ? { duration: 0.16 } : LAYOUT_SPRING}
                    animate={
                      flyingGarmentId === currentTop.id && !reducedMotion
                        ? { y: [0, -18, 0], scale: [1, 1.07, 1], transition: { duration: 0.42 } }
                        : undefined
                    }
                    src={currentTop.src}
                    alt={currentTop.name}
                    draggable={false}
                    className="h-[172px] w-[170px] object-contain garment-shadow"
                  />
                </div>
                <div className="relative z-20 flex items-center justify-center h-[234px] -mt-3.5">
                  <motion.img
                    layoutId={`garment-${currentBottom.id}`}
                    transition={reducedMotion ? { duration: 0.16 } : LAYOUT_SPRING}
                    animate={
                      flyingGarmentId === currentBottom.id && !reducedMotion
                        ? { y: [0, -18, 0], scale: [1, 1.06, 1], transition: { duration: 0.42 } }
                        : undefined
                    }
                    src={currentBottom.src}
                    alt={currentBottom.name}
                    draggable={false}
                    className="h-[230px] w-[158px] object-contain garment-shadow"
                  />
                </div>
                <div className="relative z-10 flex items-center justify-center h-[76px] -mt-2.5">
                  <motion.img
                    layoutId={`garment-${currentShoe.id}`}
                    transition={reducedMotion ? { duration: 0.16 } : LAYOUT_SPRING}
                    animate={
                      flyingGarmentId === currentShoe.id && !reducedMotion
                        ? { y: [0, -16, 0], scale: [1, 1.08, 1], transition: { duration: 0.42 } }
                        : undefined
                    }
                    src={currentShoe.src}
                    alt={currentShoe.name}
                    draggable={false}
                    className="h-[72px] w-[114px] object-contain garment-shadow"
                  />
                </div>
              </div>

              {/* Right column: 2-column scrollable garment closet */}
              <div className="w-[54%] h-full overflow-y-auto no-scrollbar py-1 pr-1 flex flex-col gap-2">
                {/* Clean / Laundry toggle + Edit pill */}
                <div className="sticky top-0 z-20 flex items-center justify-between gap-1.5 bg-[#F5F3EF]/95 pb-1.5 backdrop-blur-sm">
                  <div className="inline-flex rounded-full bg-black/[0.06] p-0.5 text-[11px] font-medium">
                    <button
                      type="button"
                      onClick={() => setClosetView('clean')}
                      className={`px-2.5 py-1 rounded-full transition-colors ${
                        closetView === 'clean' ? 'bg-white text-[#161616] shadow-sm' : 'text-[#6A6761]'
                      }`}
                    >
                      Clean
                    </button>
                    <button
                      type="button"
                      onClick={() => setClosetView('laundry')}
                      className={`px-2.5 py-1 rounded-full transition-colors ${
                        closetView === 'laundry' ? 'bg-white text-[#161616] shadow-sm' : 'text-[#6A6761]'
                      }`}
                    >
                      Laundry{laundryItems.length > 0 ? ` (${laundryItems.length})` : ''}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setManageMode((v) => !v)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors ${
                      manageMode
                        ? 'bg-[#161616] text-white'
                        : 'bg-white text-[#55534E] shadow-sm'
                    }`}
                  >
                    {manageMode ? 'Done' : 'Edit'}
                  </button>
                </div>

                {closetView === 'laundry' ? (
                  laundryItems.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center px-3 py-10 text-[#7A7772]">
                      <Droplets className="w-6 h-6 mb-2 opacity-60" />
                      <p className="text-[12.5px] font-medium text-[#55534E]">Laundry is empty</p>
                      <p className="text-[11px] mt-1">Tap Edit on Clean items to move pieces to the wash.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 pb-2">
                      {laundryItems.map(({ item, slot }) => (
                        <div key={item.id} className="relative rounded-2xl bg-white/75 p-2 flex flex-col items-center gap-1.5 shadow-sm">
                          <img
                            src={item.src}
                            alt={item.name}
                            draggable={false}
                            className="h-[68px] w-[72px] object-contain opacity-75 garment-shadow-soft"
                          />
                          <div className="w-full flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleToggleLaundry(item.id, slot)}
                              className="flex-1 rounded-full bg-emerald-600 text-white py-1 text-[10px] font-medium"
                            >
                              Clean
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${item.name}`}
                              onClick={() => void handleDeleteGarment(item, slot)}
                              className="w-6 h-6 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                ) : (
                  <>
                {/* Tops & Dresses 2-col */}
                <div className="grid grid-cols-2 gap-y-2 gap-x-1.5">
                  {closetTops.map(({ item, idx }) => (
                    <div key={item.id} className="relative">
                      <motion.button
                        type="button"
                        onClick={() => handleClosetSelect(item.category, idx, item.id)}
                        whileHover={reducedMotion ? undefined : { scale: 1.06 }}
                        whileTap={reducedMotion ? undefined : { scale: 0.94 }}
                        className="w-full h-[68px] flex items-center justify-center rounded-2xl focus:outline-none"
                        aria-label={`Try on ${item.name}`}
                      >
                        <motion.img
                          layoutId={`garment-${item.id}`}
                          transition={reducedMotion ? { duration: 0.16 } : LAYOUT_SPRING}
                          src={item.src}
                          alt={item.name}
                          draggable={false}
                          className="h-[64px] w-[76px] object-contain garment-shadow-soft"
                        />
                      </motion.button>
                      {manageMode && (
                        <div className="absolute right-0.5 top-0.5 flex items-center gap-0.5">
                          <button
                            type="button"
                            aria-label={`Move ${item.name} to laundry`}
                            onClick={() => void handleToggleLaundry(item.id, 'top')}
                            className="w-5 h-5 rounded-full bg-sky-50 text-sky-700 shadow-sm flex items-center justify-center"
                          >
                            <Droplets className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${item.name}`}
                            onClick={() => void handleDeleteGarment(item, 'top')}
                            className="w-5 h-5 rounded-full bg-white/95 text-rose-600 shadow-sm flex items-center justify-center"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Trousers 2-col */}
                <div className="grid grid-cols-2 gap-y-2 gap-x-1.5">
                  {closetBottoms.map(({ item, idx }) => (
                    <div key={item.id} className="relative">
                      <motion.button
                        type="button"
                        onClick={() => handleClosetSelect('bottom', idx, item.id)}
                        whileHover={reducedMotion ? undefined : { scale: 1.06 }}
                        whileTap={reducedMotion ? undefined : { scale: 0.94 }}
                        className="w-full h-[84px] flex items-center justify-center rounded-2xl focus:outline-none"
                        aria-label={`Try on ${item.name}`}
                      >
                        <motion.img
                          layoutId={`garment-${item.id}`}
                          transition={reducedMotion ? { duration: 0.16 } : LAYOUT_SPRING}
                          src={item.src}
                          alt={item.name}
                          draggable={false}
                          className="h-[80px] w-[66px] object-contain garment-shadow-soft"
                        />
                      </motion.button>
                      {manageMode && (
                        <div className="absolute right-0.5 top-0.5 flex items-center gap-0.5">
                          <button
                            type="button"
                            aria-label={`Move ${item.name} to laundry`}
                            onClick={() => void handleToggleLaundry(item.id, 'bottom')}
                            className="w-5 h-5 rounded-full bg-sky-50 text-sky-700 shadow-sm flex items-center justify-center"
                          >
                            <Droplets className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${item.name}`}
                            onClick={() => void handleDeleteGarment(item, 'bottom')}
                            className="w-5 h-5 rounded-full bg-white/95 text-rose-600 shadow-sm flex items-center justify-center"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Shoes 2-col */}
                <div className="grid grid-cols-2 gap-y-2 gap-x-1.5 pb-2">
                  {closetShoes.map(({ item, idx }) => (
                    <div key={item.id} className="relative">
                      <motion.button
                        type="button"
                        onClick={() => handleClosetSelect('shoe', idx, item.id)}
                        whileHover={reducedMotion ? undefined : { scale: 1.06 }}
                        whileTap={reducedMotion ? undefined : { scale: 0.94 }}
                        className="w-full h-[52px] flex items-center justify-center rounded-2xl focus:outline-none"
                        aria-label={`Try on ${item.name}`}
                      >
                        <motion.img
                          layoutId={`garment-${item.id}`}
                          transition={reducedMotion ? { duration: 0.16 } : LAYOUT_SPRING}
                          src={item.src}
                          alt={item.name}
                          draggable={false}
                          className="h-[46px] w-[68px] object-contain garment-shadow-soft"
                        />
                      </motion.button>
                      {manageMode && (
                        <div className="absolute right-0.5 top-0.5 flex items-center gap-0.5">
                          <button
                            type="button"
                            aria-label={`Move ${item.name} to laundry`}
                            onClick={() => void handleToggleLaundry(item.id, 'shoe')}
                            className="w-5 h-5 rounded-full bg-sky-50 text-sky-700 shadow-sm flex items-center justify-center"
                          >
                            <Droplets className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${item.name}`}
                            onClick={() => void handleDeleteGarment(item, 'shoe')}
                            className="w-5 h-5 rounded-full bg-white/95 text-rose-600 shadow-sm flex items-center justify-center"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                  </>
                )}
              </div>
            </motion.div>
          )}

          {/* === ON THE RAIL VIEW === */}
          {mode === 'rail' && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={fadeTransition}
              className="absolute inset-0 flex flex-col justify-start pt-6 overflow-hidden"
            >
              {/* Horizontal metal rail */}
              <motion.div
                initial={{ scaleX: reducedMotion ? 1 : 0.4, opacity: 0 }}
                animate={{ scaleX: 1, opacity: 1 }}
                transition={{ duration: reducedMotion ? 0.16 : 0.38, ease: [0.22, 1, 0.36, 1] }}
                className="w-full h-[1.5px] bg-[#575551] shrink-0"
              />

              {/* Horizontally pannable rail of planned days — Today centered by default! */}
              <motion.div
                drag={reducedMotion ? false : 'x'}
                dragConstraints={{ left: -310, right: 20 }}
                dragElastic={0.14}
                animate={{ x: railFocus === 'mon' ? -64 : -246 }}
                transition={
                  reducedMotion
                    ? { duration: 0.16 }
                    : { type: 'spring', stiffness: 260, damping: 28 }
                }
                className="flex items-start gap-7 px-6 -mt-[3px] cursor-grab active:cursor-grabbing"
              >
                {/* Sun 20 Dec */}
                <button
                  type="button"
                  onClick={() => setRailFocus('mon')}
                  className="flex flex-col items-center shrink-0 w-[148px] focus:outline-none opacity-95"
                >
                  <WireHanger className="-mb-2.5" />
                  <div className="flex flex-col items-center">
                    <img
                      src={GARMENT_ASSETS['top-orange']}
                      alt="Sunday top"
                      draggable={false}
                      className="h-[140px] w-[146px] object-contain garment-shadow-soft relative z-30"
                    />
                    <img
                      src={GARMENT_ASSETS['bottom-camel']}
                      alt="Sunday trousers"
                      draggable={false}
                      className="h-[188px] w-[124px] object-contain garment-shadow-soft -mt-3 relative z-20"
                    />
                    <img
                      src={GARMENT_ASSETS['shoe-loafers']}
                      alt="Sunday shoes"
                      draggable={false}
                      className="h-[60px] w-[90px] object-contain garment-shadow-soft -mt-2 relative z-10"
                    />
                  </div>
                  <div className="mt-4 text-center">
                    <div className="text-[12.5px] font-semibold text-[#181818]">Sun</div>
                    <div className="text-[10.5px] text-[#8B8883]">20 Dec</div>
                  </div>
                </button>

                {/* Mon 21 Dec */}
                <button
                  type="button"
                  onClick={() => setRailFocus(railFocus === 'mon' ? 'today' : 'mon')}
                  className="flex flex-col items-center shrink-0 w-[154px] focus:outline-none"
                >
                  <WireHanger className="-mb-2.5" />
                  <div className="flex flex-col items-center">
                    <img
                      src={GARMENT_ASSETS['top-pink']}
                      alt="Monday top"
                      draggable={false}
                      className="h-[142px] w-[150px] object-contain garment-shadow-soft relative z-30"
                    />
                    <img
                      src={GARMENT_ASSETS['bottom-charcoal']}
                      alt="Monday trousers"
                      draggable={false}
                      className="h-[192px] w-[128px] object-contain garment-shadow-soft -mt-3 relative z-20"
                    />
                    <img
                      src={GARMENT_ASSETS['shoe-runners']}
                      alt="Monday shoes"
                      draggable={false}
                      className="h-[62px] w-[94px] object-contain garment-shadow-soft -mt-2 relative z-10"
                    />
                  </div>
                  <div className="mt-4 text-center">
                    <div className="text-[12.5px] font-semibold text-[#181818]">Mon</div>
                    <div className="text-[10.5px] text-[#8B8883]">21 Dec</div>
                  </div>
                </button>

                {/* Today · Tue 22 (Active outfit on SWINGING hanger — centered!) */}
                <motion.div
                  onClick={() => setRailFocus('today')}
                  style={{ transformOrigin: '50% 0%' }}
                  initial={reducedMotion ? { opacity: 0 } : { rotate: 0 }}
                  animate={
                    reducedMotion
                      ? { opacity: 1 }
                      : {
                          rotate: [0, -6.5, 4.8, -2.6, 1.2, 0],
                          transition: {
                            duration: 1.55,
                            times: [0, 0.22, 0.45, 0.67, 0.85, 1],
                            ease: 'easeInOut',
                          },
                        }
                  }
                  className="flex flex-col items-center shrink-0 w-[160px]"
                >
                  <WireHanger className="-mb-2.5" />
                  <div className="flex flex-col items-center">
                    <motion.img
                      layoutId={`garment-${currentTop.id}`}
                      transition={reducedMotion ? { duration: 0.16 } : LAYOUT_SPRING}
                      src={currentTop.src}
                      alt={currentTop.name}
                      draggable={false}
                      className="h-[146px] w-[156px] object-contain garment-shadow relative z-30"
                    />
                    <motion.img
                      layoutId={`garment-${currentBottom.id}`}
                      transition={reducedMotion ? { duration: 0.16 } : LAYOUT_SPRING}
                      src={currentBottom.src}
                      alt={currentBottom.name}
                      draggable={false}
                      className="h-[196px] w-[132px] object-contain garment-shadow -mt-3 relative z-20"
                    />
                    <motion.img
                      layoutId={`garment-${currentShoe.id}`}
                      transition={reducedMotion ? { duration: 0.16 } : LAYOUT_SPRING}
                      src={currentShoe.src}
                      alt={currentShoe.name}
                      draggable={false}
                      className="h-[64px] w-[96px] object-contain garment-shadow -mt-2 relative z-10"
                    />
                  </div>
                  <div className="mt-4 text-center">
                    <div className="text-[12.5px] font-semibold text-[#181818]">Today</div>
                    <div className="text-[10.5px] text-[#8B8883]">Tue 22</div>
                  </div>
                </motion.div>

                {/* Wed 23 Dec (Empty hanger slot peeking on right) */}
                <button
                  type="button"
                  onClick={() => {
                    setDayLabel({ day: 'Wednesday', weather: '11°, sunny spells' });
                    setMode('home');
                  }}
                  className="flex flex-col items-center shrink-0 w-[140px] focus:outline-none group"
                >
                  <WireHanger className="opacity-80 group-hover:opacity-100 transition-opacity" />
                  <div className="h-[378px] flex items-center justify-center">
                    <span className="text-[11px] text-[#A29F99] group-hover:text-[#181818] transition-colors">
                      + Plan look
                    </span>
                  </div>
                  <div className="mt-2 text-center">
                    <div className="text-[12.5px] font-semibold text-[#8B8883]">Wed</div>
                    <div className="text-[10.5px] text-[#A6A39D]">23 Dec</div>
                  </div>
                </button>
              </motion.div>
            </motion.div>
          )}
        </div>

        {/* === MAYA CHAT BOTTOM SHEET === */}
        <AnimatePresence>
          {mode === 'chat' && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                onClick={() => setMode('home')}
                className="absolute inset-0 z-40 bg-black/12"
              />
              <motion.section
                aria-label="Chat with Maya"
                initial={reducedMotion ? { opacity: 0 } : { y: '100%' }}
                animate={reducedMotion ? { opacity: 1 } : { y: 0 }}
                exit={reducedMotion ? { opacity: 0 } : { y: '100%' }}
                transition={
                  reducedMotion
                    ? { duration: 0.18 }
                    : { type: 'spring', stiffness: 320, damping: 32, mass: 0.9 }
                }
                className="absolute inset-x-0 bottom-0 z-50 h-[89%] bg-white rounded-t-[28px] shadow-[0_-10px_40px_rgba(0,0,0,0.14)] flex flex-col overflow-hidden"
              >
                {/* Chat Sheet Header */}
                <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-neutral-100 shrink-0">
                  <div className="flex items-center gap-3">
                    <img
                      src={GARMENT_ASSETS['avatar-maya']}
                      alt="Maya"
                      className="w-9 h-9 rounded-full object-cover ring-1 ring-black/5"
                    />
                    <div>
                      <div className="text-[14px] font-semibold text-[#161616] leading-tight">
                        Maya
                      </div>
                      <div className="text-[11px] text-[#84817C] leading-tight mt-0.5">
                        Always has an opinion
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Close chat"
                    onClick={() => setMode('home')}
                    className="w-8 h-8 rounded-full bg-[#F4F3F0] flex items-center justify-center text-[#5A5854] hover:bg-neutral-200 transition-colors"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                </div>

                {/* Chat Messages */}
                <div className="flex-1 overflow-y-auto no-scrollbar px-5 py-3.5 flex flex-col gap-3">
                  {/* Right-aligned attached outfit stack + user message */}
                  <div className="self-end flex flex-col items-end">
                    <div className="flex flex-col items-center mr-5 mb-2">
                      <motion.img
                        layoutId={`garment-${currentTop.id}`}
                        transition={reducedMotion ? { duration: 0.16 } : LAYOUT_SPRING}
                        src={currentTop.src}
                        alt={currentTop.name}
                        draggable={false}
                        className="h-[104px] w-[112px] object-contain garment-shadow-soft relative z-30"
                      />
                      <motion.img
                        layoutId={`garment-${currentBottom.id}`}
                        transition={reducedMotion ? { duration: 0.16 } : LAYOUT_SPRING}
                        src={currentBottom.src}
                        alt={currentBottom.name}
                        draggable={false}
                        className="h-[140px] w-[96px] object-contain garment-shadow-soft -mt-2 relative z-20"
                      />
                      <motion.img
                        layoutId={`garment-${currentShoe.id}`}
                        transition={reducedMotion ? { duration: 0.16 } : LAYOUT_SPRING}
                        src={currentShoe.src}
                        alt={currentShoe.name}
                        draggable={false}
                        className="h-[46px] w-[72px] object-contain garment-shadow-soft -mt-1.5 relative z-10"
                      />
                    </div>
                    <div className="bg-[#161616] text-white text-[12px] px-3.5 py-2 rounded-2xl rounded-tr-md">
                      Rain at four. Does this work?
                    </div>
                  </div>

                  {/* Typing dots OR Maya's reply */}
                  <AnimatePresence mode="wait">
                    {chatStage === 'typing' ? (
                      <motion.div
                        key="typing"
                        initial={{ opacity: 0, y: reducedMotion ? 0 : 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: reducedMotion ? 0 : -4 }}
                        transition={{ duration: 0.18 }}
                        className="self-start bg-[#F2F1EE] px-4 py-3 rounded-2xl rounded-tl-md flex items-center gap-1.5"
                      >
                        {[0, 1, 2].map((dot) => (
                          <motion.span
                            key={dot}
                            animate={
                              reducedMotion
                                ? { opacity: [0.35, 1, 0.35] }
                                : { y: [0, -4, 0], opacity: [0.4, 1, 0.4] }
                            }
                            transition={{
                              duration: 0.7,
                              repeat: Infinity,
                              delay: dot * 0.14,
                              ease: 'easeInOut',
                            }}
                            className="w-1.5 h-1.5 rounded-full bg-[#8A8782]"
                          />
                        ))}
                      </motion.div>
                    ) : (
                      <motion.div
                        key="reply"
                        initial={{ opacity: 0, y: reducedMotion ? 0 : 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.24 }}
                        className="self-start flex flex-col items-start gap-3"
                      >
                        <div className="bg-[#F2F1EE] text-[#1A1A1A] text-[12px] px-3.5 py-2 rounded-2xl rounded-tl-md">
                          {chatSuggestion.text}
                        </div>

                        {/* Live shoe swap suggestion card */}
                        <AnimatePresence>
                          {chatStage === 'replied' && (
                            <motion.div
                              initial={{ opacity: 0, y: reducedMotion ? 0 : 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, scale: reducedMotion ? 1 : 0.92 }}
                              transition={{ duration: 0.22 }}
                              className="flex items-center gap-4 pl-2 pt-1"
                            >
                              <motion.img
                                layoutId={`garment-${suggestedShoe.id}`}
                                transition={reducedMotion ? { duration: 0.16 } : LAYOUT_SPRING}
                                src={suggestedShoe.src}
                                alt={suggestedShoe.name}
                                draggable={false}
                                className="h-[94px] w-[94px] object-contain garment-shadow"
                              />
                              <motion.button
                                type="button"
                                whileTap={reducedMotion ? undefined : { scale: 0.94 }}
                                onClick={handleApplySuggestion}
                                className="px-4 py-2.5 rounded-full bg-[#161616] text-white text-[12.5px] font-medium shadow-sm hover:bg-neutral-800 transition-colors"
                              >
                                Put them on
                              </motion.button>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Extra user messages if they type */}
                  {extraMessages.map((msg, i) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, y: reducedMotion ? 0 : 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={
                        msg.from === 'me'
                          ? 'self-end bg-[#161616] text-white text-[12px] px-3.5 py-2 rounded-2xl rounded-tr-md'
                          : 'self-start bg-[#F2F1EE] text-[#1A1A1A] text-[12px] px-3.5 py-2 rounded-2xl rounded-tl-md'
                      }
                    >
                      {msg.text}
                    </motion.div>
                  ))}
                </div>

                {/* Chat Input Bar */}
                <form
                  onSubmit={handleSendChat}
                  className="px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] bg-white shrink-0"
                >
                  <input
                    type="text"
                    value={userDraft}
                    onChange={(e) => setUserDraft(e.target.value)}
                    placeholder="Message Maya"
                    className="w-full h-10 px-4 rounded-full bg-[#F7F6F3] border border-neutral-200/80 text-[12.5px] text-[#161616] placeholder:text-[#9A9791] focus:outline-none focus:border-neutral-400 transition-colors"
                  />
                </form>
              </motion.section>
            </>
          )}
        </AnimatePresence>

        {/* === BOTTOM ACTION BAR === */}
        <div className="relative z-30 w-full max-w-3xl mx-auto px-5 sm:px-6 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] shrink-0">
          {mode === 'home' && (
            <div className="flex items-center gap-3">
              {/* Shuffle Button */}
              <motion.button
                type="button"
                aria-label="Shuffle outfit"
                onClick={handleShuffle}
                whileTap={reducedMotion ? undefined : { scale: 0.9 }}
                className="w-[46px] h-[46px] rounded-full bg-white shadow-[0_2px_10px_rgba(0,0,0,0.06)] flex items-center justify-center text-[#161616] hover:bg-neutral-50 transition-colors shrink-0"
              >
                <Shuffle className="w-[18px] h-[18px]" strokeWidth={2.1} />
              </motion.button>

              {/* Wear it Primary CTA */}
              <motion.button
                type="button"
                onClick={() => {
                  setRailFocus('today');
                  setMode('rail');
                }}
                whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                className="flex-1 h-[46px] rounded-full bg-[#161616] text-white text-[14px] font-medium tracking-[-0.01em] shadow-[0_4px_14px_rgba(0,0,0,0.14)] hover:bg-neutral-800 transition-colors"
              >
                Wear it
              </motion.button>

              {/* Try on me Button */}
              <motion.button
                type="button"
                aria-label="Try on me"
                title="Try on me"
                onClick={() => setTryOnOpen(true)}
                whileTap={reducedMotion ? undefined : { scale: 0.92 }}
                className="w-[46px] h-[46px] rounded-full bg-white shadow-[0_2px_10px_rgba(0,0,0,0.06)] flex items-center justify-center text-[#161616] hover:bg-neutral-50 transition-colors shrink-0"
              >
                <Sparkles className="w-[18px] h-[18px]" strokeWidth={2} />
              </motion.button>

              {/* Friend Avatar Button (Maya) with '?' badge */}
              <motion.button
                type="button"
                aria-label="Ask Maya about this outfit"
                onClick={() => setMode('chat')}
                whileTap={reducedMotion ? undefined : { scale: 0.92 }}
                className="relative w-[46px] h-[46px] rounded-full bg-white p-[2.5px] shadow-[0_2px_10px_rgba(0,0,0,0.08)] shrink-0"
              >
                <img
                  src={GARMENT_ASSETS['avatar-maya']}
                  alt="Maya"
                  draggable={false}
                  className="w-full h-full rounded-full object-cover"
                />
                <span className="absolute -top-0.5 -right-0.5 w-[18px] h-[18px] rounded-full bg-white text-[#161616] text-[10px] font-bold flex items-center justify-center shadow-sm">
                  ?
                </span>
              </motion.button>
            </div>
          )}

          {mode === 'closet' && (
            <motion.button
              type="button"
              onClick={() => setMode('home')}
              whileTap={reducedMotion ? undefined : { scale: 0.98 }}
              className="w-full h-[46px] rounded-full bg-[#161616] text-white text-[14px] font-medium tracking-[-0.01em] shadow-[0_4px_14px_rgba(0,0,0,0.14)] hover:bg-neutral-800 transition-colors"
            >
              Put it on
            </motion.button>
          )}

          {mode === 'rail' && (
            <motion.button
              type="button"
              onClick={() => {
                setDayLabel((prev) =>
                  prev.day === 'Tuesday'
                    ? { day: 'Wednesday', weather: '11°, sunny spells' }
                    : { day: 'Tuesday', weather: '9°, rain from four' }
                );
                setMode('home');
              }}
              whileTap={reducedMotion ? undefined : { scale: 0.98 }}
              className="w-full h-[46px] rounded-full bg-[#161616] text-white text-[14px] font-medium tracking-[-0.01em] shadow-[0_4px_14px_rgba(0,0,0,0.14)] hover:bg-neutral-800 transition-colors"
            >
              Plan Wednesday
            </motion.button>
          )}
        </div>

        <AddGarmentSheet
          open={addSheetOpen}
          onClose={() => setAddSheetOpen(false)}
          onSave={handleAddGarment}
        />

        <TryOnSheet
          open={tryOnOpen}
          onClose={() => setTryOnOpen(false)}
          top={currentTop}
          bottom={currentBottom}
          shoe={currentShoe}
          isDress={isDressActive}
        />
      </div>
    </LayoutGroup>
  );
};

export default SwipeToDress;
