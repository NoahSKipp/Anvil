import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Info, Pencil, Plus, ScanBarcode, Search, Sparkles, Star, Trash2, Utensils, WifiOff } from "lucide-react";
import { scaleNutrients, sodiumFromSalt, type MealItem, type MealSlot } from "@anvil/shared";
import { apiDelete, apiGet, apiPost, apiPut } from "../../lib/api";
import { useConnection } from "../../lib/offline/connection";
import { forPortion, isMeasured } from "../../lib/portion";
import { amountText, foodCount, fromFood, fromRecipe, itemKey, kcalOf, logItems, withQuantity } from "../../lib/meal-items";
import type { FoodItem, Recipe, SavedMeal, UsualFood } from "../../lib/types";
import { PortionSize } from "./PortionSize";
import { Badge, Button, ConfirmModal, Input, Label, Modal, SelectNative, cn, useToast } from "../ui/primitives";
import { FoodDetailModal } from "./FoodDetailModal";
import { dayNote } from "../../lib/viewed-day";
import { DayPicker } from "./DayPicker";
import { MealSlotChips } from "./MealSlotChips";
import { MealTray } from "./MealTray";
import { RecipeBuilderModal } from "./RecipeBuilderModal";
import { SavedMealModal, type MealDraft } from "./SavedMealModal";

/** What is opened to choose its amount: one serving, and the food behind it if there is one. */
interface Picked {
  item: MealItem;
  food: FoodItem | null;
}

const SOURCE_NAMES: Record<string, string> = { openfoodfacts: "OFF", usda: "USDA", bls: "BLS", swissfood: "Swiss", fatsecret: "FatSecret", community: "Community" };

export function FoodSearchModal({
  open,
  onOpenChange,
  mealSlot: initialSlot,
  loggedDate,
  onDateChange,
  onLogged,
  onOpenFoodDetail,
  onOpenAi,
  onOpenBarcode,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mealSlot: MealSlot;
  loggedDate: string;
  onDateChange: (date: string) => void;
  onLogged: () => void;
  onOpenFoodDetail?: (food: FoodItem) => void;
  onOpenAi?: (slot: MealSlot) => void;
  onOpenBarcode?: (slot: MealSlot) => void;
}) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [mealSlot, setMealSlot] = useState<MealSlot>(initialSlot);
  useEffect(() => {
    if (open) setMealSlot(initialSlot);
  }, [open, initialSlot]);

  const [tab, setTab] = useState<"search" | "meals" | "quick" | "custom">("search");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [source, setSource] = useState<"all" | "custom" | "community" | "openfoodfacts" | "usda" | "bls" | "fatsecret" | "swissfood">("all");
  const [favOnly, setFavOnly] = useState(false);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [tray, setTray] = useState<MealItem[]>([]);
  const [mealDraft, setMealDraft] = useState<MealDraft | null>(null);
  const [builder, setBuilder] = useState<{ open: boolean; recipe: Recipe | null }>({ open: false, recipe: null });
  const [deleting, setDeleting] = useState<Recipe | null>(null);
  const [qty, setQty] = useState("1");
  const [measureMode, setMeasureMode] = useState<"servings" | "grams">("servings");
  const [gramsVal, setGramsVal] = useState("100");

  // Quick add state
  const [qaName, setQaName] = useState("");
  const [qaCal, setQaCal] = useState("");
  const [qaPro, setQaPro] = useState("");
  const [qaCarb, setQaCarb] = useState("");
  const [qaFat, setQaFat] = useState("");

  // Custom food state
  const [cfName, setCfName] = useState("");
  const [cfBrand, setCfBrand] = useState("");
  const [cfSize, setCfSize] = useState("100");
  const [cfUnit, setCfUnit] = useState("g");
  const [cfPortion, setCfPortion] = useState("");
  const [cfCal, setCfCal] = useState("0");
  const [cfPro, setCfPro] = useState("0");
  const [cfCarb, setCfCarb] = useState("0");
  const [cfFat, setCfFat] = useState("0");
  const [cfFiber, setCfFiber] = useState("0");
  const [cfSugar, setCfSugar] = useState("0");
  const [cfSalt, setCfSalt] = useState("0");
  const [cfSaturated, setCfSaturated] = useState("");
  const [cfImageUrl, setCfImageUrl] = useState("");
  const [failedImgs, setFailedImgs] = useState<Record<string, boolean>>({});
  const [localDetailFood, setLocalDetailFood] = useState<FoodItem | null>(null);

  const openFoodDetail = (food: FoodItem) => {
    if (onOpenFoodDetail) {
      onOpenFoodDetail(food);
    } else {
      setLocalDetailFood(food);
    }
  };

  useEffect(() => {
    const id = setTimeout(() => setDebouncedQuery(query.trim()), 350);
    return () => clearTimeout(id);
  }, [query]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setDebouncedQuery("");
      setPicked(null);
      setTray([]);
    }
  }, [open]);

  const offline = useConnection((s) => s.offline);
  const { data: foodsData, isFetching } = useQuery({
    queryKey: ["foods-search", debouncedQuery, source],
    queryFn: () => {
      const remote = debouncedQuery.length >= 2 && source !== "custom";
      return apiGet<{ foods: FoodItem[] }>(
        `/api/v1/foods/search?q=${encodeURIComponent(debouncedQuery)}&source=${source}&remote=${remote}`
      );
    },
    enabled: open && tab === "search",
  });

  const { data: usualData } = useQuery({
    queryKey: ["nutrition", "usual", mealSlot],
    queryFn: () => apiGet<{ items: UsualFood[] }>(`/api/v1/nutrition/usual?slot=${mealSlot}`),
    enabled: open && tab === "search",
  });
  const usual = query.trim() || favOnly || source !== "all" ? [] : usualData?.items ?? [];

  const { data: recipesData } = useQuery({
    queryKey: ["recipes"],
    queryFn: () => apiGet<{ recipes: Recipe[] }>("/api/v1/recipes"),
    enabled: open && tab === "meals",
  });
  const recipes = recipesData?.recipes ?? [];
  const { data: mealsData } = useQuery({
    queryKey: ["saved-meals"],
    queryFn: () => apiGet<{ meals: SavedMeal[] }>("/api/v1/meals"),
    enabled: open && tab === "meals",
  });
  const meals = mealsData?.meals ?? [];

  const pick = (item: MealItem, food: FoodItem | null) => {
    const ticked = tray.find((t) => itemKey(t) === itemKey(item));
    const amount = ticked ?? item;
    const measured = isMeasured(amount.serving_unit);
    setPicked({ item: withQuantity(amount, 1), food });
    setQty(String(amount.quantity));
    setGramsVal(String(Math.round(amount.quantity * amount.serving_size * 10) / 10));
    // An amount like 1.64 servings is easier to read in grams
    setMeasureMode(measured && amount.quantity % 0.5 !== 0 ? "grams" : "servings");
  };
  const isTicked = (item: MealItem) => tray.some((t) => itemKey(t) === itemKey(item));
  const putInTray = (item: MealItem) => setTray((prev) => [...prev.filter((t) => itemKey(t) !== itemKey(item)), item]);
  const removeFromTray = (key: string) => setTray((prev) => prev.filter((t) => itemKey(t) !== key));
  const toggle = (item: MealItem) => (isTicked(item) ? removeFromTray(itemKey(item)) : putInTray(item));

  const logMutation = useMutation({
    mutationFn: (items: MealItem[]) => logItems(items, loggedDate, mealSlot),
    onSuccess: (_, items) => {
      queryClient.invalidateQueries({ queryKey: ["nutrition"] });
      toast(`Logged ${items.length === 1 ? items[0].name : foodCount(items.length)} to ${mealSlot}${dayNote(loggedDate)}`, "success");
      setPicked(null);
      setTray([]);
      setQaName("");
      setQaCal("");
      setQaPro("");
      setQaCarb("");
      setQaFat("");
      onLogged();
      onOpenChange(false);
    },
    onError: (err: Error) => toast(err.message, "error"),
  });
  /** Logs something right away, together with what is ticked. */
  const logNow = (items: MealItem[]) => logMutation.mutate([...tray.filter((t) => !items.some((i) => itemKey(i) === itemKey(t))), ...items]);

  const createCustomFoodMutation = useMutation({
    mutationFn: () => {
      const per = Number(cfSize) > 0 ? Number(cfSize) : 100;
      const portion = Number(cfPortion) > 0 ? Number(cfPortion) : per;
      return apiPost<{ food: FoodItem }>("/api/v1/foods", {
        name: cfName.trim(),
        brand: cfBrand.trim() || null,
        serving_size: portion,
        serving_unit: cfUnit.trim() || "g",
        ...forPortion(
          {
            calories_kcal: Number(cfCal) || 0,
            protein_g: Number(cfPro) || 0,
            carbs_g: Number(cfCarb) || 0,
            fat_g: Number(cfFat) || 0,
            fiber_g: Number(cfFiber) || 0,
            sugar_g: Number(cfSugar) || 0,
            sodium_mg: sodiumFromSalt(Number(cfSalt) || 0),
          },
          per,
          portion
        ),
        nutrients: cfSaturated.trim() ? scaleNutrients({ saturated_fat_g: Number(cfSaturated) || 0 }, portion / per) : null,
        image_url: cfImageUrl.trim() || null,
      });
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["foods-search"] });
      toast(`Created "${res.food.name}"`, "success");
      pick(fromFood(res.food), res.food);
      setTab("search");
      setCfName("");
      setCfBrand("");
      setCfImageUrl("");
      setCfPortion("");
      setCfSaturated("");
    },
    onError: (err: Error) => toast(err.message, "error"),
  });

  const supportsGrams = picked !== null && isMeasured(picked.item.serving_unit);
  const amount = supportsGrams && measureMode === "grams" ? (parseFloat(gramsVal) || 0) / picked.item.serving_size : parseFloat(qty) || 0;
  const chosen = picked && withQuantity(picked.item, Math.max(0.001, amount));

  const displayedFoods = favOnly
    ? (foodsData?.foods ?? []).filter((f) => f.is_favorite)
    : foodsData?.foods ?? [];

  const thumb = (food: FoodItem | null) => (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface">
      {food?.image_url && !failedImgs[food.id] ? (
        <img
          src={food.image_url}
          alt=""
          loading="lazy"
          onError={() => setFailedImgs((p) => ({ ...p, [food.id]: true }))}
          className="h-full w-full object-cover"
        />
      ) : (
        <Utensils className="h-4 w-4 text-ink-faint" />
      )}
    </span>
  );
  const tick = (item: MealItem) => {
    const on = isTicked(item);
    return (
      <button
        type="button"
        role="checkbox"
        aria-checked={on}
        aria-label={`Select ${item.name}`}
        onClick={() => toggle(item)}
        className={cn(
          "flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors",
          on ? "bg-primary text-on-primary" : "bg-raised text-ink-soft hover:text-ink"
        )}
      >
        {on ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
      </button>
    );
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={`Add to ${mealSlot.charAt(0).toUpperCase() + mealSlot.slice(1)}`}
      maxWidth="max-w-xl"
      fullScreenMobile
    >
      <div className="space-y-4 font-nutrition">
        <div className="space-y-1">
          <MealSlotChips value={mealSlot} onChange={setMealSlot} />
          <DayPicker value={loggedDate} onChange={onDateChange} />
        </div>
        {(onOpenAi || onOpenBarcode) && (
          <div className="grid grid-cols-2 gap-2">
            {onOpenAi && (
              <button
                type="button"
                onClick={() => onOpenAi(mealSlot)}
                className="h-11 rounded-xl bg-surface hover:border-ink/[0.16] text-sm font-medium text-ink flex items-center justify-center gap-2 cursor-pointer press"
              >
                <Sparkles className="w-4 h-4 text-ink-soft" /> Describe or photo (AI)
              </button>
            )}
            {onOpenBarcode && (
              <button
                type="button"
                onClick={() => onOpenBarcode(mealSlot)}
                className="h-11 rounded-xl bg-surface hover:border-ink/[0.16] text-sm font-medium text-ink flex items-center justify-center gap-2 cursor-pointer press"
              >
                <ScanBarcode className="w-4 h-4 text-water" /> Scan barcode
              </button>
            )}
          </div>
        )}
        <div className="grid grid-cols-4 gap-1 rounded-xl bg-well p-1 border border-ink/[0.06]">
          {[
            { id: "search", label: "Search" },
            { id: "meals", label: "Meals" },
            { id: "quick", label: "Quick Add" },
            { id: "custom", label: "New Food" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id as typeof tab);
                setPicked(null);
              }}
              className={cn(
                "py-1.5 text-xs font-medium rounded-lg cursor-pointer transition-colors",
                tab === t.id ? "bg-primary text-on-primary" : "text-ink-muted hover:text-ink"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {picked && chosen ? (
          <div className="rounded-xl bg-well border border-ink/40 p-4 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-3">
                {thumb(picked.food)}
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold text-ink">{picked.item.name}</h3>
                  {picked.item.brand && <p className="truncate text-xs text-ink-muted">{picked.item.brand}</p>}
                  {picked.food && (
                    <button
                      type="button"
                      onClick={() => openFoodDetail(picked.food!)}
                      className="mt-0.5 inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-ink-soft hover:underline"
                    >
                      <Info className="h-3 w-3" /> View Food Page
                    </button>
                  )}
                </div>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setPicked(null)}>
                Back
              </Button>
            </div>

            {supportsGrams && (
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-surface p-1">
                <button
                  type="button"
                  onClick={() => setMeasureMode("servings")}
                  className={cn(
                    "py-1 text-xs font-semibold rounded-md cursor-pointer transition-colors",
                    measureMode === "servings" ? "bg-primary text-on-primary" : "text-ink-muted hover:text-ink"
                  )}
                >
                  Servings
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMeasureMode("grams");
                    setGramsVal(String(Math.round(picked.item.serving_size * (parseFloat(qty) || 1))));
                  }}
                  className={cn(
                    "py-1 text-xs font-semibold rounded-md cursor-pointer transition-colors",
                    measureMode === "grams" ? "bg-primary text-on-primary" : "text-ink-muted hover:text-ink"
                  )}
                >
                  Exact {picked.item.serving_unit}
                </button>
              </div>
            )}

            {picked.food && (
              <PortionSize
                food={picked.food}
                onChange={(f) => {
                  setPicked({ item: fromFood(f), food: f });
                  setQty("1");
                  setGramsVal(String(f.serving_size));
                  setMeasureMode("servings");
                }}
              />
            )}

            {supportsGrams && measureMode === "grams" ? (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Amount ({picked.item.serving_unit})</Label>
                  <Input
                    type="number"
                    inputMode="decimal"
                    step="1"
                    min="1"
                    value={gramsVal}
                    onChange={(e) => setGramsVal(e.target.value)}
                    className="font-mono tabular-nums"
                  />
                </div>
                <div className="flex items-end">
                  <div className="grid grid-cols-4 gap-1 w-full">
                    {["50", "100", "150", "200"].map((preset) => (
                      <Button
                        key={preset}
                        size="sm"
                        variant={gramsVal === preset ? "primary" : "secondary"}
                        onClick={() => setGramsVal(preset)}
                        className="px-1 text-xs"
                      >
                        {preset}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Servings</Label>
                  <Input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0.1"
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                    className="font-mono tabular-nums"
                  />
                </div>
                <div className="flex items-end">
                  <div className="grid grid-cols-4 gap-1 w-full">
                    {["0.5", "1", "1.5", "2"].map((preset) => (
                      <Button
                        key={preset}
                        size="sm"
                        variant={qty === preset ? "primary" : "secondary"}
                        onClick={() => setQty(preset)}
                      >
                        {preset}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-4 gap-2 text-center">
              {[
                { label: "Calories", val: Math.round(chosen.calories_kcal), unit: "" },
                { label: "Protein", val: chosen.protein_g.toFixed(1), unit: "g", color: "text-success" },
                { label: "Carbs", val: chosen.carbs_g.toFixed(1), unit: "g", color: "text-warning" },
                { label: "Fat", val: chosen.fat_g.toFixed(1), unit: "g", color: "text-danger" },
              ].map((m) => (
                <div key={m.label} className="rounded-lg bg-surface p-2.5">
                  <div className="text-xs text-ink-faint ">{m.label}</div>
                  <div className={cn("font-mono text-sm font-bold tabular-nums mt-0.5", m.color ?? "text-ink")}>
                    {m.val}
                    {m.unit}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="secondary"
                disabled={!(amount > 0)}
                onClick={() => {
                  putInTray(chosen);
                  setPicked(null);
                }}
              >
                {isTicked(chosen) ? "Change amount" : "Add more"}
              </Button>
              <Button disabled={logMutation.isPending || !(amount > 0)} onClick={() => logNow([chosen])}>
                {tray.length > 0 && !(tray.length === 1 && isTicked(chosen)) ? "Log all" : "Log"}
              </Button>
            </div>
          </div>
        ) : tab === "search" ? (
          <div className="space-y-3">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-ink-faint absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  autoFocus
                  placeholder="Search foods"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Button
                type="button"
                size="icon"
                variant={favOnly ? "secondary" : "outline"}
                title="Favorites only"
                onClick={() => setFavOnly((v) => !v)}
                className={cn("h-10 w-10 shrink-0", favOnly && "border-warning/50 text-warning")}
              >
                <Star className={cn("w-4 h-4", favOnly && "fill-warning text-warning")} />
              </Button>
              <SelectNative
                value={source}
                onChange={(e) => setSource(e.target.value as typeof source)}
                className="w-24 sm:w-28"
              >
                <option value="all">All</option>
                <option value="custom">Mine</option>
                <option value="community">Community</option>
                <option value="openfoodfacts">OFF</option>
                <option value="usda">USDA</option>
                <option value="bls">BLS</option>
                <option value="swissfood">Swiss</option>
                <option value="fatsecret">FatSecret</option>
              </SelectNative>
            </div>

            {offline && (
              <p className="flex items-center gap-1.5 text-xs text-ink-muted">
                <WifiOff className="w-3.5 h-3.5 shrink-0" /> Offline: only foods this device already knows. Quick Add works too.
              </p>
            )}
            {usual.length > 0 && (
              <section>
                <h3 className="mb-1.5 text-sm font-semibold text-ink">Your usual {mealSlot}</h3>
                <div className="divide-y divide-ink/[0.06] rounded-xl bg-well">
                  {usual.map(({ item, food }) => (
                    <div key={itemKey(item)} className="flex items-center gap-2 px-3 py-2">
                      <button type="button" onClick={() => pick(item, food)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left">
                        {thumb(food)}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-ink">{item.name}</span>
                          <span className="block truncate text-xs text-ink-muted tabular-nums">
                            {amountText(item)} · {Math.round(item.calories_kcal)} kcal
                          </span>
                        </span>
                      </button>
                      {tick(item)}
                    </div>
                  ))}
                </div>
                <h3 className="mb-[-0.375rem] mt-4 text-sm font-semibold text-ink">All foods</h3>
              </section>
            )}
            <div className="divide-y divide-ink/[0.06] rounded-xl bg-well">
              {isFetching && displayedFoods.length === 0 ? (
                <div className="p-6 text-center text-xs text-ink-muted">Searching databases...</div>
              ) : displayedFoods.length === 0 ? (
                <div className="p-6 text-center text-xs text-ink-muted">
                  {favOnly
                    ? "No favorite foods match your search."
                    : "No foods found. Try searching another term or create a custom food."}
                </div>
              ) : (
                displayedFoods.map((f) => (
                  <div key={f.id} className="flex items-center gap-1 px-3 py-2">
                    <button type="button" onClick={() => pick(fromFood(f), f)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left">
                      {thumb(f)}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-medium text-ink">{f.name}</span>
                          <Badge tone="neutral">{SOURCE_NAMES[f.source] ?? "Mine"}</Badge>
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-ink-muted tabular-nums">
                          {f.serving_size} {f.serving_unit} · {Math.round(f.calories_kcal)} kcal · P {Math.round(f.protein_g)} · C{" "}
                          {Math.round(f.carbs_g)} · F {Math.round(f.fat_g)}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await apiPut(`/api/v1/foods/${f.id}`, { is_favorite: !f.is_favorite });
                          queryClient.invalidateQueries({ queryKey: ["foods-search"] });
                        } catch (err) {
                          toast(err instanceof Error ? err.message : "Failed to update favorite", "error");
                        }
                      }}
                      className="flex h-10 w-9 shrink-0 cursor-pointer items-center justify-center text-ink-faint hover:text-warning"
                      aria-label={f.is_favorite ? "Remove from favorites" : "Add to favorites"}
                    >
                      <Star className={cn("h-4 w-4", f.is_favorite && "fill-warning text-warning")} />
                    </button>
                    {tick(fromFood(f))}
                  </div>
                ))
              )}
            </div>
          </div>
        ) : tab === "meals" ? (
          <div className="space-y-5">
            <section>
              <h3 className="mb-1.5 text-sm font-semibold text-ink">Saved meals</h3>
              {meals.length === 0 ? (
                <p className="rounded-xl bg-well p-4 text-sm text-ink-muted">
                  Select a few foods and tap the bookmark, or save a meal from its menu on the Nutrition page.
                </p>
              ) : (
                <div className="divide-y divide-ink/[0.06] rounded-xl bg-well">
                  {meals.map((m) => (
                    <div key={m.id} className="flex items-center gap-2 px-3 py-2">
                      <button type="button" onClick={() => setMealDraft(m)} className="flex min-h-10 min-w-0 flex-1 cursor-pointer items-center gap-2 text-left">
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-ink">{m.name}</span>
                          <span className="block text-xs text-ink-muted tabular-nums">
                            {foodCount(m.items.length)} · {kcalOf(m.items)} kcal
                          </span>
                        </span>
                        <Pencil className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-label="Edit" />
                      </button>
                      <Button size="sm" variant="secondary" disabled={logMutation.isPending} onClick={() => logNow(m.items)}>
                        Log
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </section>
            <section>
              <div className="mb-1.5 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-ink">Recipes</h3>
                <Button size="sm" variant="ghost" onClick={() => setBuilder({ open: true, recipe: null })}>
                  <Plus className="h-4 w-4" /> New recipe
                </Button>
              </div>
              {recipes.length > 0 && (
                <div className="divide-y divide-ink/[0.06] rounded-xl bg-well">
                  {recipes.map((r) => {
                    const item = fromRecipe(r);
                    return (
                      <div key={r.id} className="flex items-center gap-1 px-3 py-2">
                        <button type="button" onClick={() => pick(item, null)} className="min-h-10 min-w-0 flex-1 cursor-pointer text-left">
                          <span className="block truncate text-sm font-medium text-ink">{r.name}</span>
                          <span className="block truncate text-xs text-ink-muted tabular-nums">
                            {amountText(item)} · {Math.round(item.calories_kcal)} kcal
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Edit ${r.name}`}
                          onClick={() => setBuilder({ open: true, recipe: r })}
                          className="flex h-10 w-9 shrink-0 cursor-pointer items-center justify-center text-ink-muted hover:text-ink"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${r.name}`}
                          onClick={() => setDeleting(r)}
                          className="flex h-10 w-9 shrink-0 cursor-pointer items-center justify-center text-ink-muted hover:text-danger"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                        {tick(item)}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        ) : tab === "quick" ? (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              logNow([
                {
                  entry_type: "quick_add",
                  name: qaName.trim() || "Quick Add",
                  quantity: 1,
                  serving_size: 1,
                  serving_unit: "serving",
                  calories_kcal: Number(qaCal) || 0,
                  protein_g: Number(qaPro) || 0,
                  carbs_g: Number(qaCarb) || 0,
                  fat_g: Number(qaFat) || 0,
                  fiber_g: 0,
                  sugar_g: 0,
                  sodium_mg: 0,
                },
              ]);
            }}
          >
            <div>
              <Label>Name</Label>
              <Input value={qaName} onChange={(e) => setQaName(e.target.value)} placeholder="e.g. Restaurant Lunch" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Calories (kcal)*</Label>
                <Input type="number" required value={qaCal} onChange={(e) => setQaCal(e.target.value)} placeholder="500" />
              </div>
              <div>
                <Label>Protein (g)</Label>
                <Input type="number" step="any" value={qaPro} onChange={(e) => setQaPro(e.target.value)} placeholder="0" />
              </div>
              <div>
                <Label>Carbs (g)</Label>
                <Input type="number" step="any" value={qaCarb} onChange={(e) => setQaCarb(e.target.value)} placeholder="0" />
              </div>
              <div>
                <Label>Fat (g)</Label>
                <Input type="number" step="any" value={qaFat} onChange={(e) => setQaFat(e.target.value)} placeholder="0" />
              </div>
            </div>
            <Button type="submit" className="w-full" disabled={logMutation.isPending}>
              Quick Add to {mealSlot}
            </Button>
          </form>
        ) : (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!cfName.trim()) return;
              createCustomFoodMutation.mutate();
            }}
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Food Name*</Label>
                <Input required value={cfName} onChange={(e) => setCfName(e.target.value)} placeholder="e.g. Skyr Yogurt" />
              </div>
              <div>
                <Label>Brand</Label>
                <Input value={cfBrand} onChange={(e) => setCfBrand(e.target.value)} placeholder="Optional" />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <Label>Values for</Label>
                <Input type="number" step="any" value={cfSize} onChange={(e) => setCfSize(e.target.value)} />
              </div>
              <div>
                <Label>Unit</Label>
                <Input value={cfUnit} onChange={(e) => setCfUnit(e.target.value)} />
              </div>
              <div>
                <Label>Calories*</Label>
                <Input type="number" step="any" required value={cfCal} onChange={(e) => setCfCal(e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div><Label>Protein (g)</Label><Input type="number" step="any" value={cfPro} onChange={(e) => setCfPro(e.target.value)} /></div>
              <div><Label>Carbs (g)</Label><Input type="number" step="any" value={cfCarb} onChange={(e) => setCfCarb(e.target.value)} /></div>
              <div><Label>Fat (g)</Label><Input type="number" step="any" value={cfFat} onChange={(e) => setCfFat(e.target.value)} /></div>
              <div><Label>Saturated fat (g)</Label><Input type="number" step="any" value={cfSaturated} onChange={(e) => setCfSaturated(e.target.value)} placeholder="0" /></div>
              <div><Label>Fiber (g)</Label><Input type="number" step="any" value={cfFiber} onChange={(e) => setCfFiber(e.target.value)} /></div>
              <div><Label>Sugar (g)</Label><Input type="number" step="any" value={cfSugar} onChange={(e) => setCfSugar(e.target.value)} /></div>
              <div><Label>Salt (g)</Label><Input type="number" step="any" value={cfSalt} onChange={(e) => setCfSalt(e.target.value)} /></div>
            </div>
            <div>
              <Label>One serving is ({cfUnit.trim() || "g"})</Label>
              <Input type="number" step="any" min="0" inputMode="decimal" value={cfPortion} onChange={(e) => setCfPortion(e.target.value)} placeholder={cfSize || "100"} />
            </div>
            <div>
              <Label>Image URL (optional)</Label>
              <Input
                type="url"
                value={cfImageUrl}
                onChange={(e) => setCfImageUrl(e.target.value)}
                placeholder="https://..."
              />
            </div>
            <Button type="submit" className="w-full" disabled={createCustomFoodMutation.isPending}>
              Create Custom Food
            </Button>
          </form>
        )}
        {!picked && (
          <MealTray
            items={tray}
            busy={logMutation.isPending}
            logLabel="Log"
            onRemove={removeFromTray}
            onSave={() => setMealDraft({ name: "", items: tray })}
            onLog={() => logNow([])}
          />
        )}
      </div>

      <SavedMealModal draft={mealDraft} onClose={() => setMealDraft(null)} />
      <RecipeBuilderModal open={builder.open} recipe={builder.recipe} onOpenChange={(o) => setBuilder((b) => ({ ...b, open: o }))} />
      <ConfirmModal
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete recipe?"
        description={`"${deleting?.name ?? ""}" is removed from your recipes. What you already logged stays.`}
        onConfirm={async () => {
          try {
            await apiDelete(`/api/v1/recipes/${deleting!.id}`);
            await queryClient.invalidateQueries({ queryKey: ["recipes"] });
          } catch (err) {
            toast(err instanceof Error ? err.message : "Failed to delete recipe", "error");
          }
        }}
      />

      {!onOpenFoodDetail && (
        <FoodDetailModal
          foodId={localDetailFood?.id ?? null}
          initialFood={localDetailFood}
          mealSlot={mealSlot}
          loggedDate={loggedDate}
          onClose={() => setLocalDetailFood(null)}
          onLogged={() => onOpenChange(false)}
        />
      )}
    </Modal>
  );
}
