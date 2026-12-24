import { expect, test } from "vitest";
import { bestTimesToJoin, bestTimesToPost, steadyRates } from "./best-time";
import { hourLabel, toLocal, utcOffset } from "./time";

const slots = (start: number, filled: number, resolved: number) =>
  [0, 1, 2].map((i) => ({ slot: (start + i) % 168, filled, resolved }));

test("18 of 21 filled does not beat 240 of 300", () => {
  const [best] = bestTimesToPost([...slots(10, 6, 7), ...slots(50, 80, 100)]);
  expect(best).toMatchObject({ start: 50, filled: 240, resolved: 300 });
});

test("no suggestion from too few parties", () => {
  expect(bestTimesToPost(slots(10, 3, 3))).toEqual([]);
  expect(bestTimesToJoin([])).toEqual([]);
});

test("a window can run from Sunday night into Monday", () => {
  expect(bestTimesToPost(slots(167, 20, 20))[0].start).toBe(167);
  expect(bestTimesToJoin([{ slot: 167, open: 9 }, { slot: 0, open: 9 }, { slot: 1, open: 9 }])[0]).toEqual({ start: 167, score: 9 });
});

test("suggested windows never overlap", () => {
  const rows = Array.from({ length: 168 }, (_, slot) => ({ slot, open: slot >= 40 && slot < 46 ? 50 : 1 }));
  expect(bestTimesToJoin(rows).map((w) => w.start).slice(0, 2)).toEqual([40, 43]);
});

test("one filled party out of one stays close to the average", () => {
  const [lucky] = steadyRates([{ slot: 0, filled: 1, resolved: 1 }, { slot: 1, filled: 40, resolved: 100 }]);
  expect(lucky.rate).toBeLessThan(0.5);
});

test("UTC hours move to the viewer's day", () => {
  const winter = new Date("2026-12-22T12:00:00Z");
  expect(utcOffset("America/Toronto", winter)).toBe(-5);
  expect(utcOffset("Asia/Tokyo", winter)).toBe(9);
  expect(toLocal([{ slot: 0 }], -5)[0].slot).toBe(163); // Monday 00:00 UTC is Sunday 7 PM
  expect(hourLabel(24)).toBe("12 AM");
  expect(hourLabel(12)).toBe("12 PM");
});
