import { useState } from "react";
import { CardForm } from "@/components/CardForm";

type NewCardFormProps = {
  onAdd: (title: string, details: string) => void;
};

export const NewCardForm = ({ onAdd }: NewCardFormProps) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="mt-2">
      {isOpen ? (
        <div className="animate-pop rounded-2xl bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_4px_14px_rgba(0,0,0,0.04)]">
          <CardForm
            submitLabel="Add card"
            onSubmit={(title, details) => {
              onAdd(title, details);
              setIsOpen(false);
            }}
            onCancel={() => setIsOpen(false)}
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="flex w-full items-center gap-1.5 rounded-xl px-2.5 py-2 text-left text-sm text-muted transition hover:bg-white hover:text-primary"
        >
          <span aria-hidden="true" className="text-base leading-none">+</span>
          Add a card
        </button>
      )}
    </div>
  );
};
