/** Lies invisibly over its (relative) parent, so that a tap there opens the system's date picker. */
export function DateField({ value, onChange, label }: { value: string; onChange: (date: string) => void; label: string }) {
  return (
    <input
      type="date"
      aria-label={label}
      value={value}
      onChange={(e) => e.target.value && onChange(e.target.value)}
      onClick={(e) => {
        try {
          e.currentTarget.showPicker();
        } catch {
          // The tap itself opens it
        }
      }}
      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
    />
  );
}
