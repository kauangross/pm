import { useState, type FormEvent } from "react";
import { inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/styles";
import { PRIORITIES, type CardFields, type Priority } from "@/lib/kanban";

const priorityLabels: Record<Priority, string> = {
  none: "No priority",
  low: "Low",
  medium: "Medium",
  high: "High",
};

const emptyCard: CardFields = { title: "", details: "", priority: "none", dueDate: null };

type CardFormProps = {
  initial?: CardFields;
  submitLabel: string;
  onSubmit: (card: CardFields) => void;
  onCancel: () => void;
};

export const CardForm = ({ initial = emptyCard, submitLabel, onSubmit, onCancel }: CardFormProps) => {
  const [title, setTitle] = useState(initial.title);
  const [details, setDetails] = useState(initial.details);
  const [priority, setPriority] = useState(initial.priority);
  const [dueDate, setDueDate] = useState(initial.dueDate ?? "");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!title.trim()) {
      return;
    }
    onSubmit({ title: title.trim(), details: details.trim(), priority, dueDate: dueDate || null });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      <input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="Card title"
        className={inputClass}
        autoFocus
        required
      />
      <textarea
        value={details}
        onChange={(event) => setDetails(event.target.value)}
        placeholder="Details"
        rows={3}
        className={`${inputClass} resize-none`}
      />
      <div className="grid grid-cols-2 gap-2">
        <select
          value={priority}
          onChange={(event) => setPriority(event.target.value as Priority)}
          aria-label="Priority"
          className={`${inputClass} px-2`}
        >
          {PRIORITIES.map((value) => (
            <option key={value} value={value}>
              {priorityLabels[value]}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={dueDate}
          onChange={(event) => setDueDate(event.target.value)}
          aria-label="Due date"
          className={`${inputClass} px-2`}
        />
      </div>
      <div className="flex items-center gap-1">
        <button type="submit" className={primaryButtonClass}>
          {submitLabel}
        </button>
        <button type="button" onClick={onCancel} className={secondaryButtonClass}>
          Cancel
        </button>
      </div>
    </form>
  );
};
