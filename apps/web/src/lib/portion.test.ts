import { expect, it } from "vitest";
import { forPortion, labelAmount } from "./portion";

it("works out a portion from the values on the label", () => {
  const beer = { calories_kcal: 44, protein_g: 0.4, carbs_g: 3.3, fat_g: 0 };
  expect(forPortion(beer, 100, 500)).toEqual({ calories_kcal: 220, protein_g: 2, carbs_g: 16.5, fat_g: 0 });
  // There and back again leaves no crumbs
  expect(forPortion(forPortion(beer, 100, 330), 330, 100)).toEqual(beer);
});

it("shows values per 100 only for foods that are weighed or measured", () => {
  expect(labelAmount({ serving_size: 500, serving_unit: "ml" })).toBe(100);
  expect(labelAmount({ serving_size: 1, serving_unit: "slice" })).toBe(1);
});
