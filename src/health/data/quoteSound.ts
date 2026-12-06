/**
 * The sound of each quote, kept on the phone so a quote is turned into speech once for each voice and not again. One small IndexedDB database
 * (Dexie, as the lines of the day have), a row for each quote and voice, and only the newest `KEEP` rows are kept so it cannot grow without
 * end. In the demo (?demo) sounds are kept in memory only.
 */
import Dexie from 'dexie';
import type { Table } from 'dexie';
import { DEMO } from '../core/util';
import type { LineAudio } from './dayLine';
import { speakLine, speechVoice } from './lineAudio';

interface Row { key: string; at: number; audio: LineAudio }

/** How many sounds are kept (about 40 KB each: a few megabytes at most). */
export const KEEP = 80;

class SoundDb extends Dexie {
  sounds!: Table<Row, string>;
  constructor() {
    super('health-quote-sounds');
    this.version(1).stores({ sounds: 'key, at' });
  }
}

let db: SoundDb | null = null;
const open = () => (db ??= new SoundDb());
const memory = new Map<string, Row>();

/** The row key: which quote, and in which voice (a sound made in another voice is another sound). */
export const soundKey = (id: string, voice: string) => `${id}|${voice}`;

export async function loadSound(id: string, voice: string = speechVoice()): Promise<LineAudio | null> {
  const key = soundKey(id, voice);
  try {
    if (DEMO) return memory.get(key)?.audio ?? null;
    return (await open().sounds.get(key))?.audio ?? null;
  } catch { return null; }
}

export async function saveSound(id: string, audio: LineAudio, voice: string = speechVoice()): Promise<void> {
  const row: Row = { key: soundKey(id, voice), at: Date.now(), audio: { ...audio, voice } };
  if (DEMO) {
    memory.set(row.key, row);
    while (memory.size > KEEP) memory.delete(memory.keys().next().value as string);
    return;
  }
  const t = open().sounds;
  await t.put(row);
  const extra = (await t.count()) - KEEP;
  if (extra > 0) await t.orderBy('at').limit(extra).delete();
}

export async function clearSounds(): Promise<void> {
  memory.clear();
  if (!DEMO) await open().sounds.clear();
}

/** The sound of a quote: the kept one if there is one, else made now (needs the AI Gateway key) and kept. */
export async function soundOf(id: string, text: string, voice: string = speechVoice()): Promise<LineAudio> {
  const have = await loadSound(id, voice);
  if (have) return have;
  const made = await speakLine(text, voice);
  await saveSound(id, made, voice).catch(() => { /* played this time, made again another */ });
  return made;
}
