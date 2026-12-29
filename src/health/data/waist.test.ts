// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { myWaist, setMyWaist, validWaist } from './profile';
import { waistHeightRatio } from './vitality';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.removeItem('h2ai.waist.v1');
});

describe('waist measurement', () => {
  it('saves, rounds, and removes the measurement', () => {
    setMyWaist(80.26);
    expect(myWaist()).toBe(80.3);
    setMyWaist(null);
    expect(myWaist()).toBeNull();
  });

  it('rejects invalid measurements and surfaces storage errors', () => {
    expect(validWaist(Number.NaN)).toBe(false);
    expect(() => setMyWaist(29)).toThrow(RangeError);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(() => setMyWaist(80)).toThrow('blocked');
  });

  it('calculates the ratio without rounding away the 0.5 boundary', () => {
    expect(waistHeightRatio(80, 160)).toBe(0.5);
    expect(waistHeightRatio(79.9, 160)).toBeLessThan(0.5);
    expect(waistHeightRatio(null, 160)).toBeNull();
    expect(waistHeightRatio(80, 0)).toBeNull();
  });
});
