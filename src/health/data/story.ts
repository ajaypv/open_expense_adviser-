/**
 * The body's story for today, in a sentence or two: what is affecting it and how, in the person's own figures. It is the words for the
 * glows on the body: each figure in the sentence is one of them, so tapping the figure and tapping the glow are the same thing.
 *
 * Plain reads, no more: "well rested" is a sleep of at least 85% of 7h 30m, and so on (see `drivers.ts`). Not medical advice.
 */
import { REGION } from './nutrients';
import { DRIVER_ORDER, pinnedDrivers } from './drivers';
import type { Driver, DriverId } from './drivers';

/** A stretch of the story: plain words, or a figure that is one of the drivers (and so lights up a part of the body). */
export type StoryPart = { text: string; driver?: undefined } | { text: string; driver: DriverId; tone: 'watch' | 'good'; region: Driver['region'] };

/** How many sentences the story has: more than this is a list, not a story. */
const MAX_SENTENCES = 3;

const part = (x: Driver, text: string): StoryPart => ({ text, driver: x.id, tone: x.tone, region: x.region });
const body = (x: Driver) => REGION[x.region].label.toLowerCase();

/** One sentence for a driver, as parts. The figure is the driver's value; the words around it say what it means for its part. */
function sentence(x: Driver): StoryPart[] {
  const w = x.tone === 'watch';
  switch (x.id) {
    case 'sleep':
      return w
        ? [{ text: 'You slept ' }, part(x, x.value), { text: `, which leaves your ${body(x)} short on rest.` }]
        : [{ text: 'You slept ' }, part(x, x.value), { text: `, so your ${body(x)} is rested.` }];
    case 'walking':
      return w
        ? [{ text: 'You walk ' }, part(x, x.value), { text: `, which is light for your ${body(x)}.` }]
        : [{ text: 'You walk ' }, part(x, x.value), { text: `, which keeps your ${body(x)} working.` }];
    case 'activity':
      return w
        ? [part(x, x.value[0].toUpperCase() + x.value.slice(1)), { text: `, so there is little use for your ${body(x)}.` }]
        : [part(x, x.value[0].toUpperCase() + x.value.slice(1)), { text: `, giving your ${body(x)} a good workout.` }];
    case 'food':
      return w
        ? [{ text: 'Your meals are ' }, part(x, x.value), { text: `, which may hold your ${body(x)} back.` }]
        : [{ text: 'Your meals are ' }, part(x, x.value), { text: `, supporting your ${body(x)}.` }];
    case 'heart':
      return w
        ? [{ text: 'Your resting heart rate is ' }, part(x, x.value), { text: ', higher than your usual.' }]
        : [{ text: 'Your resting heart rate is ' }, part(x, x.value), { text: ', and steady.' }];
    case 'stress':
      return w
        ? [{ text: 'Stress looks ' }, part(x, x.value), { text: `, which can wear on your ${body(x)}.` }]
        : [{ text: 'Stress looks ' }, part(x, x.value), { text: '.' }];
    case 'oxygen':
      return w
        ? [{ text: 'Your blood oxygen is ' }, part(x, x.value), { text: ', a little low.' }]
        : [{ text: 'Your blood oxygen is ' }, part(x, x.value), { text: ', steady.' }];
    case 'water':
      return w
        ? [{ text: 'You are drinking ' }, part(x, x.value), { text: ', which is low for your ' + body(x) + '.' }]
        : [{ text: 'You are drinking ' }, part(x, x.value), { text: ', so your ' + body(x) + ' are well looked after.' }];
  }
}

/**
 * The story: the sentences for what is worth a look first (worst first), then what is going well in the usual order, a few of them, joined
 * with a space. Empty when there is nothing to say yet.
 */
export function story(drivers: Driver[]): StoryPart[] {
  const picked = pinnedDrivers(drivers, MAX_SENTENCES);
  // Worth a look is said first, then the good news: the order the person needs it in, not the order of the list.
  const ordered = [...picked].sort((a, b) => Number(b.tone === 'watch') - Number(a.tone === 'watch') || DRIVER_ORDER.indexOf(a.id) - DRIVER_ORDER.indexOf(b.id));
  return ordered.flatMap((x, i): StoryPart[] => [...(i ? [{ text: ' ' }] : []), ...sentence(x)]);
}
