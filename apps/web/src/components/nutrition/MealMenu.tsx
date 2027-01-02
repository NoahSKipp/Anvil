import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Bookmark, ClipboardPaste, Copy, MoreVertical } from "lucide-react";

const ITEM =
  "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-3 outline-none data-[highlighted]:bg-ink/[0.06] data-[disabled]:cursor-default data-[disabled]:opacity-40";

export function MealMenu({
  slotName,
  empty,
  onCopyHere,
  onCopyAway,
  onSave,
}: {
  slotName: string;
  empty: boolean;
  onCopyHere: () => void;
  onCopyAway: () => void;
  onSave: () => void;
}) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={`${slotName} menu`}
          className="flex h-10 w-8 cursor-pointer items-center justify-center rounded-lg text-ink-muted hover:text-ink"
        >
          <MoreVertical className="h-4 w-4" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" className="z-[80] min-w-[210px] rounded-xl border border-ink/10 bg-raised p-1 text-sm text-ink-soft shadow-2xl">
          <DropdownMenu.Item disabled={empty} onSelect={onSave} className={ITEM}>
            <Bookmark className="h-4 w-4" /> Save as meal
          </DropdownMenu.Item>
          <DropdownMenu.Item onSelect={onCopyHere} className={ITEM}>
            <ClipboardPaste className="h-4 w-4" /> Copy from another day
          </DropdownMenu.Item>
          <DropdownMenu.Item disabled={empty} onSelect={onCopyAway} className={ITEM}>
            <Copy className="h-4 w-4" /> Copy to another day
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
