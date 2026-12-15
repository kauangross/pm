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
        <div className="rounded-md border border-line bg-white p-2">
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
          className="w-full rounded-md px-2 py-1.5 text-left text-sm text-muted transition hover:bg-white hover:text-primary"
        >
          + Add a card
        </button>
      )}
    </div>
  );
};
