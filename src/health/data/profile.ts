import { DEMO, EMPTY } from '../core/util';

/**
 * The one thing the app has to ask about the person: how old they are (in years). It is used for the body-age estimate and kept on this phone
 * like the food and weight logs. It goes to the AI only with the questions you ask it, and only while "Body measurements" is on in the AI page.
 */
const KEY = 'h2ai.age.v1';
let age: number | null = null;
let ready = false;

export const validAge = (n: number) => Number.isFinite(n) && n >= 14 && n <= 100;

function ensure() {
  if (ready) return;
  ready = true;
  if (DEMO) {
    // The demo keeps nothing on disk.
    age = EMPTY ? null : 38;
    return;
  }
  try {
    const n = Number(localStorage.getItem(KEY));
    age = validAge(n) ? Math.round(n) : null;
  } catch {
    age = null;
  }
}

/** The age the person gave, or null when they have not. */
export const myAge = (): number | null => {
  ensure();
  return age;
};

export function setMyAge(years: number | null) {
  ensure();
  age = years !== null && validAge(years) ? Math.round(years) : null;
  if (DEMO) return;
  try {
    if (age === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, String(age));
  } catch {
    /* storage full or blocked */
  }
}

/** Height in cm, as the person gave it. It takes the place of Health Connect's height, which many phones do not have. */
const HKEY = 'h2ai.height.v1';
let height: number | null = null;
let heightReady = false;
export const validHeight = (n: number) => Number.isFinite(n) && n >= 100 && n <= 250;

export function myHeight(): number | null {
  if (!heightReady) {
    heightReady = true;
    if (DEMO) height = null;
    else {
      try {
        const n = Number(localStorage.getItem(HKEY));
        height = validHeight(n) ? n : null;
      } catch {
        height = null;
      }
    }
  }
  return height;
}

export function setMyHeight(cm: number | null) {
  myHeight();
  height = cm !== null && validHeight(cm) ? Math.round(cm * 10) / 10 : null;
  if (DEMO) return;
  try {
    if (height === null) localStorage.removeItem(HKEY);
    else localStorage.setItem(HKEY, String(height));
  } catch {
    /* storage full or blocked */
  }
}
