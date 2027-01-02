import { expect, it } from "vitest";
import { fastProgress, hoursText, toLocalInput } from "./fasting";

const fast = { id: "a", started_at: "2027-01-01T20:00:00Z", ended_at: null, goal_hours: 16 };

it("counts up to the goal and past it", () => {
  const half = fastProgress(fast, Date.parse("2027-01-02T04:00:00Z"));
  expect(half).toMatchObject({ share: 0.5, reached: false });
  expect(hoursText(half.elapsed)).toBe("8 h 00 min");
  const over = fastProgress(fast, Date.parse("2027-01-02T13:05:00Z"));
  expect(over).toMatchObject({ share: 1, reached: true });
  expect(hoursText(over.elapsed)).toBe("17 h 05 min");
});

it("gives the input the time on the clock here", () => {
  const d = new Date(2027, 0, 2, 9, 5);
  expect(toLocalInput(d)).toBe("2027-01-02T09:05");
});
