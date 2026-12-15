import { useState } from "react";
import clsx from "clsx";

type EditableTitleProps = {
  value: string;
  label: string;
  onSave: (title: string) => void;
  className?: string;
};

export const EditableTitle = ({ value, label, onSave, className }: EditableTitleProps) => {
  const [draft, setDraft] = useState(value);

  const save = () => {
    const trimmed = draft.trim();
    if (!trimmed) {
      setDraft(value);
    } else if (trimmed !== value) {
      onSave(trimmed);
    }
  };

  return (
    <input
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={save}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.currentTarget.blur();
        }
      }}
      aria-label={label}
      className={clsx(
        "min-w-0 rounded-lg bg-transparent px-2 py-1 tracking-tight text-ink outline-none transition hover:bg-black/[0.04] focus:bg-white focus:ring-4 focus:ring-primary/15",
        className
      )}
    />
  );
};
