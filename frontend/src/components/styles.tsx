import clsx from "clsx";

export const fieldClass =
  "w-full border border-transparent bg-black/[0.04] px-3.5 py-2.5 text-sm text-ink placeholder:text-muted outline-none transition duration-200 focus:border-primary/50 focus:bg-white focus:ring-4 focus:ring-primary/15";

export const inputClass = `${fieldClass} rounded-xl`;

const buttonClass =
  "rounded-full font-medium transition duration-200 active:scale-[0.97] disabled:opacity-40";

export const solidButtonClass = `${buttonClass} bg-primary text-white hover:bg-primary-hover`;

export const primaryButtonClass = `${solidButtonClass} px-4 py-1.5 text-xs`;

export const secondaryButtonClass = `${buttonClass} px-3.5 py-1.5 text-xs text-muted hover:bg-black/5 hover:text-ink`;

export const icons = {
  pencil: "M17 3a2.8 2.8 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5Z",
  trash: "M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6",
  plus: "M12 5v14M5 12h14",
  arrowUp: "M12 19V5M5 12l7-7 7 7",
  check: "M5 12.5l4.5 4.5L19 7",
  focus: "M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8",
};

export const Icon = ({ path, className = "h-3.5 w-3.5" }: { path: string; className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={path} />
  </svg>
);

export const BrandMark = ({ className = "h-6 w-6" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <rect width="24" height="24" rx="6.5" className="fill-ink" />
    <rect x="5.5" y="6" width="3" height="12" rx="1.5" fill="white" />
    <rect x="10.5" y="6" width="3" height="7" rx="1.5" fill="white" />
    <rect x="15.5" y="6" width="3" height="9.5" rx="1.5" fill="white" />
  </svg>
);

export const AssistantOrb = ({
  className = "h-2.5 w-2.5",
  spinning = false,
}: {
  className?: string;
  spinning?: boolean;
}) => (
  <span
    aria-hidden="true"
    className={clsx(
      "inline-block shrink-0 rounded-full bg-[conic-gradient(from_180deg,#0071e3,#a259ff,#ff6b8b,#ffb340,#0071e3)]",
      spinning && "animate-orbit",
      className
    )}
  />
);
