import clsx from "clsx";

export const inputClass =
  "w-full rounded-xl border border-transparent bg-black/[0.04] px-3.5 py-2.5 text-sm text-ink placeholder:text-muted outline-none transition duration-200 focus:border-primary/50 focus:bg-white focus:ring-4 focus:ring-primary/15";

const buttonClass =
  "rounded-full font-medium transition duration-200 active:scale-[0.97] disabled:opacity-40";

export const primaryButtonClass = `${buttonClass} bg-primary px-4 py-1.5 text-xs text-white hover:bg-primary-hover`;

export const secondaryButtonClass = `${buttonClass} px-3.5 py-1.5 text-xs text-muted hover:bg-black/5 hover:text-ink`;

// Three columns of different heights: the app's mark
export const BrandMark = ({ className = "h-6 w-6" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <rect width="24" height="24" rx="6.5" className="fill-ink" />
    <rect x="5.5" y="6" width="3" height="12" rx="1.5" fill="white" />
    <rect x="10.5" y="6" width="3" height="7" rx="1.5" fill="white" />
    <rect x="15.5" y="6" width="3" height="9.5" rx="1.5" fill="white" />
  </svg>
);

// Gradient orb that marks the AI assistant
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
