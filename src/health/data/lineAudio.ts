/**
 * The day's line, read aloud: the text goes to the Vercel AI Gateway's speech model (Fish Audio) and the sound that comes back is kept with the
 * line (see `dayLine.ts`), so it is made once and played from the phone afterwards. It needs the Gateway key (a Gemini key cannot make speech).
 * This is the same call `experimental_generateSpeech` from the `ai` package makes with `gateway.speechModel(...)`, made with `fetch` so the
 * whole SDK is not added to the app: a JSON POST to the gateway's speech route that answers with the audio as base64.
 */
import { gatewayKey } from './gemini';
import type { LineAudio } from './dayLine';

export const SPEECH_URL = 'https://ai-gateway.vercel.sh/v4/ai/speech-model';
export const SPEECH_MODEL = 'fish-audio/s3-pro-free';
/** The voices to choose from, male and female: each is a Fish Audio voice (from fish.audio/app/discovery, "Copy Model Id"). The first is used until another is chosen. */
export const VOICES = [
  { id: 'default', name: 'Default', gender: 'male', voice: '90e65eaaf50e4470b8e6d43ee6afd7d5' },
  { id: 'pedro', name: 'Pedro', gender: 'male', voice: 'd13f84b987ad4f22b56d2b47f4eb838e' },
  { id: 'adrian', name: 'Adrian', gender: 'male', voice: 'bf322df2096a46f18c579d0baa36f41d' },
  { id: 'female1', name: 'Voice 1', gender: 'female', voice: '5233336f5f44460ea0902b0802375451' },
  { id: 'female2', name: 'Voice 2', gender: 'female', voice: 'fb43143e46f44cc6ad7d06230215bab6' },
  { id: 'female3', name: 'Voice 3', gender: 'female', voice: '94d3a78f493e4a8b9076fc83cf9eb646' },
  { id: 'female4', name: 'Voice 4', gender: 'female', voice: '8aa3034182ba4d33b1efe7f3d2e01662' },
] as const;
export type VoiceId = (typeof VOICES)[number]['id'];
export type VoiceGender = (typeof VOICES)[number]['gender'];
export const SPEECH_VOICE: string = VOICES[0].voice;

const VOICE_KEY = 'h2ai.line.voice';

/** The voice chosen in Settings (the first one until then), as the id the speech service wants. */
export function speechVoice(): string {
  try {
    return (VOICES.find((v) => v.id === localStorage.getItem(VOICE_KEY)) ?? VOICES[0]).voice;
  } catch {
    return SPEECH_VOICE;
  }
}
export const chosenVoice = (): VoiceId => {
  const v = speechVoice();
  return (VOICES.find((x) => x.voice === v) ?? VOICES[0]).id;
};
export function setChosenVoice(id: VoiceId): void {
  try {
    localStorage.setItem(VOICE_KEY, id);
  } catch { /* blocked */ }
}

/** How long the gateway is given to answer before it is given up on. */
const WAIT_MS = 45_000;

export function base64ToBuffer(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

/** What kind of sound the bytes are, from how they start (the gateway does not say): MP3 unless they are plainly something else. */
export function audioType(data: ArrayBuffer): string {
  const b = new Uint8Array(data.slice(0, 12));
  const text = (from: number, to: number) => String.fromCharCode(...b.slice(from, to));
  if (text(0, 4) === 'RIFF' && text(8, 12) === 'WAVE') return 'audio/wav';
  if (text(0, 4) === 'OggS') return 'audio/ogg';
  if (text(4, 8) === 'ftyp') return 'audio/mp4';
  if (text(0, 4) === 'fLaC') return 'audio/flac';
  return 'audio/mpeg';
}

export function encodeSpeech(audio: LineAudio): { audio: string; ext: string } {
  const type = audio.type || audioType(audio.data)
  const ext = type === 'audio/wav' ? 'wav' : type === 'audio/ogg' ? 'ogg' : type === 'audio/mp4' ? 'm4a' : type === 'audio/flac' ? 'flac' : 'mp3'
  const bytes = new Uint8Array(audio.data)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return { audio: btoa(binary), ext }
}

/** Says `text` aloud, in the chosen voice unless `voice` is given, and returns the sound. Throws when there is no Gateway key, or the gateway refuses or does not answer. */
export async function speakLine(text: string, voice: string = speechVoice()): Promise<LineAudio> {
  const key = gatewayKey.get();
  if (!key) throw new Error('Reading the line aloud needs your Vercel AI Gateway key.');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), WAIT_MS);
  try {
    const res = await fetch(SPEECH_URL, {
      method: 'POST',
      signal: ctl.signal,
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        'ai-gateway-protocol-version': '0.0.1',
        'ai-gateway-auth-method': 'api-key',
        // Not the SDK's `ai-speech-model-specification-version`: the gateway does not list it among the headers a web page may send, so
        // the browser stops the request before it leaves ("Failed to fetch"); the route answers without it.
        'ai-model-id': SPEECH_MODEL,
      },
      body: JSON.stringify({ text, voice }),
    });
    if (!res.ok) throw new Error(`The speech service answered ${res.status}.`);
    const body = (await res.json()) as { audio?: unknown };
    if (typeof body.audio !== 'string' || !body.audio) throw new Error('The speech service sent no sound.');
    const data = base64ToBuffer(body.audio);
    return { type: audioType(data), data, voice };
  } finally {
    clearTimeout(timer);
  }
}

/** The most that is read aloud from one answer: a long answer is read as far as its last whole sentence within this. */
export const MAX_SPOKEN = 1500;

/**
 * An answer written in markdown (headings, lists, bold, links, emojis) as plain sentences to be read aloud: the marks are dropped, each line
 * ends with a stop so a list is read with pauses, and a long answer is cut at the end of a sentence.
 */
export function speechText(markdown: string, max = MAX_SPOKEN): string {
  const lines = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/(\*\*|__|~~)/g, '')
    .replace(/\*/g, '')
    .replace(/\p{Extended_Pictographic}|️|‍/gu, '')
    .split('\n')
    .map((l) => l.replace(/^\s{0,3}#{1,6}\s+/, '').replace(/^\s*>\s?/, '').replace(/^\s*([-+]|\d+[.)])\s+/, '').replace(/\|/g, ' ').replace(/^\s*[-=]{3,}\s*$/, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .map((l) => (/[.!?:;]$/.test(l) ? l : `${l}.`));
  const text = lines.join(' ');
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  return end > max / 2 ? cut.slice(0, end + 1) : cut.trimEnd();
}
