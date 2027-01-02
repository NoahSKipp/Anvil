import { NUTRIENTS, type Nutrients } from "@anvil/shared";

const show = (n: number) => (n >= 100 ? Math.round(n) : n >= 10 ? Math.round(n * 10) / 10 : Math.round(n * 100) / 100).toLocaleString();

/** Vitamins and minerals, as far as they are known, next to what an adult needs in a day. */
export function NutrientList({ nutrients }: { nutrients: Nutrients | null | undefined }) {
  const known = NUTRIENTS.filter((n) => typeof nutrients?.[n.key] === "number");
  if (known.length === 0) return null;
  return (
    <ul className="divide-y divide-ink/[0.06]">
      {known.map((n) => {
        const value = nutrients![n.key]!;
        return (
          <li key={n.key} className="flex items-baseline gap-3 py-2 text-sm tabular-nums">
            <span className="min-w-0 flex-1 text-ink-soft">{n.label}</span>
            <span className="text-ink">
              {show(value)} {n.unit}
            </span>
            <span className="w-12 text-right text-ink-muted">{Math.round((value / n.daily) * 100)} %</span>
          </li>
        );
      })}
    </ul>
  );
}
