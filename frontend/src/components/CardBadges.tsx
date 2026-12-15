import clsx from "clsx";
import { dueStatus, toISODate, type Card } from "@/lib/kanban";

const priorityStyles = {
  low: "bg-primary/10 text-primary",
  medium: "bg-warning/10 text-warning",
  high: "bg-danger/10 text-danger",
};

const dueStyles = {
  overdue: "bg-danger/10 text-danger",
  today: "bg-warning/10 text-warning",
  upcoming: "bg-black/[0.05] text-muted",
};

const formatDay = (isoDate: string) =>
  new Date(`${isoDate}T00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

const dueLabel = (dueDate: string) => {
  const status = dueStatus(dueDate, toISODate(new Date()));
  const label = {
    overdue: `Overdue, ${formatDay(dueDate)}`,
    today: "Due today",
    upcoming: `Due ${formatDay(dueDate)}`,
  }[status];
  return { status, label };
};

const badgeClass = "rounded-full px-2 py-0.5 text-[11px] font-medium";

export const CardBadges = ({ card }: { card: Card }) => {
  if (card.priority === "none" && !card.dueDate) {
    return null;
  }
  const due = card.dueDate ? dueLabel(card.dueDate) : null;
  return (
    <div className="mt-2.5 flex flex-wrap gap-1.5">
      {card.priority !== "none" && (
        <span className={clsx(badgeClass, "capitalize", priorityStyles[card.priority])}>
          {card.priority}
        </span>
      )}
      {due && <span className={clsx(badgeClass, dueStyles[due.status])}>{due.label}</span>}
    </div>
  );
};
