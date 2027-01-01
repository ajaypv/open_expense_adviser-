/**
 * Everything the coach is told, in one place: the day and what the watch and the logs say (the summary text), the app's own figures for the
 * last weeks (the digest, worked out in code), and what the coach remembers about the person. Each part follows the same switches.
 */
import { coachDigest } from './coachDigest';
import { memoryLines } from './coachMemory';
import type { AppData } from './health';
import { screenTimeDigestLines } from './screenTimeContext';
import { summaryContext } from './summary';

export function coachContext(d: AppData): string {
  // What the coach remembers and the app's own figures come first: they are short and matter most, so a long export after them is what gets cut.
  return [...memoryLines(), ...coachDigest(d), ...screenTimeDigestLines(), summaryContext(d)].join('\n');
}
