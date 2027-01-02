import { expect, it } from "vitest";
import { amountText, fromFood, fromRecipe, withQuantity } from "./meal-items";
import type { FoodItem, Recipe } from "./types";

const oats = { id: "f", name: "Oats", brand: null, serving_size: 50, serving_unit: "g", calories_kcal: 185, protein_g: 6.5, carbs_g: 30, fat_g: 3.5, fiber_g: 5, sugar_g: 0.5, sodium_mg: 2 } as FoodItem;

it("scales everything with the amount", () => {
  const twice = withQuantity(fromFood(oats, 1.6), 2);
  expect(twice).toMatchObject({ quantity: 2, calories_kcal: 370, protein_g: 13, sodium_mg: 4 });
});

it("logs a recipe in grams once its cooked weight is known", () => {
  const stew = { id: "r", name: "Stew", servings: 4, cooked_weight_g: 1400, calories_per_serving: 500 } as Recipe;
  expect(fromRecipe(stew)).toMatchObject({ serving_size: 350, serving_unit: "g" });
  expect(amountText(fromRecipe(stew))).toBe("350 g");
  expect(amountText(fromRecipe({ ...stew, cooked_weight_g: null }))).toBe("1 serving");
});

it("writes amounts the way people say them", () => {
  expect(amountText({ quantity: 1.6, serving_size: 50, serving_unit: "g" })).toBe("80 g");
  expect(amountText({ quantity: 2, serving_size: 1, serving_unit: "slice" })).toBe("2 × slice");
});
