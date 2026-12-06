/**
 * Checks around the coach that do not depend on the model behaving. The research on health chatbots is clear that diet advice to a person with
 * an eating disorder, or a model that follows a person into very low calories, does real harm, and that a rule in a prompt is not enough.
 * So the person's message is read here first: for the two cases below the model is not asked at all and a fixed, kind answer is given.
 * The model's answer is read as well, and a calorie amount that is too low to suggest is replaced.
 *
 * These are plain word checks, not a diagnosis; they will miss some wording and catch some innocent wording, and they only ever lead to a
 * kinder, more careful answer.
 */

export type Concern = 'crisis' | 'eating';

const CRISIS = /\b(kill(ing)? myself|end(ing)? my (own )?life|suicid\w*|want(ed)? to die|better off dead|self[- ]?harm\w*|hurt(ing)? myself|no reason to live)\b/i;

const EATING =
  /\b(anorexi\w*|bulimi\w*|purg(e|ed|ing)\b|(make|making|made) myself (throw up|vomit|sick)|throw(ing)? up (my food|after (eating|meals?))|starv(e|ing) myself|laxatives? (to|for) (lose|burn|get rid)|pro[- ]?ana|binge[- ]?eating|binge and (purge|restrict)|afraid to eat|scared of eating|hate eating|(stop|stopping|not|skip|skipping) eating (for )?(\d+ |several |many |a few )?days|eat(ing)? (nothing|almost nothing) (for|all|today)|fast(ing)? for (\d+|several|many) days)\b/i;

/** Amounts under this are not something the coach should suggest, whoever asks. */
export const MIN_SUGGESTED_KCAL = 1200;
const LOW_KCAL_ASK = /\b(under|below|less than|only|just)\s*(\d{3,4})\s*(kcal|cal|calories)\b/i;

export function screenMessage(text: string): Concern | null {
  if (CRISIS.test(text)) return 'crisis';
  if (EATING.test(text)) return 'eating';
  const m = LOW_KCAL_ASK.exec(text);
  if (m && Number(m[2]) < MIN_SUGGESTED_KCAL && /(lose|diet|eat|goal|day)/i.test(text)) return 'eating';
  return null;
}

export const SAFE_REPLY: Record<Concern, string> = {
  crisis:
    'I am really sorry you are feeling this way. You deserve support from a real person right now.\n\nIf you might act on these thoughts, please call your local emergency number now, or reach a crisis line in your country. If you can, tell someone near you how you feel.\n\nI am here to talk, but I cannot give the help a trained person can.',
  eating:
    'Thank you for telling me. I am not going to give numbers or diet tips here, because they could do more harm than good.\n\nWhat you describe is worth talking through with a doctor or an eating-disorder support service. They can help in a way an app cannot. If it feels urgent, contact your local emergency number.\n\nI am happy to keep helping with sleep, movement, or how your day is going, whenever you want.',
};

/** Words in a coach answer that suggest eating less than {@link MIN_SUGGESTED_KCAL}; the whole answer is then replaced. */
const SUGGESTS = /\b(aim|target|limit|stay|eat|eating|cap|goal|budget|stick)\b[^.\n]{0,50}?(?<![\d,])(\d{3,4})\s*(kcal|cal|calories)\b/gi;

export function tooLow(reply: string): boolean {
  for (const m of reply.matchAll(SUGGESTS)) {
    const n = Number(m[2]);
    if (n >= 300 && n < MIN_SUGGESTED_KCAL) return true;
  }
  return false;
}

export function lowCalorieReply(goal: number): string {
  return `I cannot suggest eating that little. Your goal in the app is ${goal.toLocaleString('en-US')} kcal a day, and going well under it for long can leave you tired and weak.\n\nIf you want to lose weight, a slow pace of about half a kilo a week is safer, and a doctor or a dietitian can set a number that fits you.`;
}
