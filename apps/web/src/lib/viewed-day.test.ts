import { expect, it } from "vitest";
import { addDaysIsoDate, todayIsoDate } from "@anvil/shared";
import { dayName, dayNote, setViewedDay, useViewedDay } from "./viewed-day";

it("names the days around today", () => {
  expect(dayName("2026-12-28", "2026-12-28")).toBe("Today");
  expect(dayName("2026-12-27", "2026-12-28")).toBe("Yesterday");
  expect(dayName("2027-01-01", "2026-12-31")).toBe("Tomorrow");
  expect(dayName("2025-12-28", "2026-12-28")).toContain("2025");
  expect(dayNote(todayIsoDate())).toBe("");
  expect(dayNote(addDaysIsoDate(todayIsoDate(), -1))).toBe(" (Yesterday)");
});

it("keeps today open-ended, so it moves on at midnight", () => {
  setViewedDay("2020-01-01");
  expect(useViewedDay.getState().day).toBe("2020-01-01");
  setViewedDay(todayIsoDate());
  expect(useViewedDay.getState().day).toBeNull();
});
