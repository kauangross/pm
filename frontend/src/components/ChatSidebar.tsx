import { useEffect, useRef, useState, type FormEvent } from "react";
import clsx from "clsx";
import { inputClass, primaryButtonClass } from "@/components/styles";
import * as api from "@/lib/api";
import type { BoardData } from "@/lib/kanban";

type ChatSidebarProps = {
  // Hidden rather than unmounted when closed, so the conversation is kept
  open: boolean;
  onBoardChange: (board: BoardData) => void;
};

export const ChatSidebar = ({ open, onBoardChange }: ChatSidebarProps) => {
  const [messages, setMessages] = useState<api.ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  // Keep the newest message in view
  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const message = input.trim();
    if (!message || loading) {
      return;
    }
    setMessages([...messages, { role: "user", content: message }]);
    setInput("");
    setError(false);
    setLoading(true);
    try {
      const { reply, board } = await api.chat(message, messages);
      setMessages([
        ...messages,
        { role: "user", content: message },
        { role: "assistant", content: reply },
      ]);
      onBoardChange(board);
    } catch {
      // Drop the unanswered message and give it back to the input to retry
      setMessages(messages);
      setInput(message);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <aside
      aria-label="AI chat"
      hidden={!open}
      className="flex w-80 shrink-0 flex-col border-l border-line bg-white"
    >
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line px-4">
        <span className="h-1.5 w-1.5 rounded-full bg-accent" />
        <h2 className="text-sm font-semibold">AI assistant</h2>
      </div>

      <div ref={listRef} className="flex flex-1 flex-col gap-2 overflow-y-auto p-4">
        {messages.length === 0 && !loading && (
          <p className="text-sm text-muted">
            Ask me to add, edit, move or delete cards on your board.
          </p>
        )}
        {messages.map((message, index) => (
          <p
            key={index}
            className={clsx(
              "whitespace-pre-wrap rounded-lg px-3 py-2 text-sm",
              message.role === "user"
                ? "ml-8 self-end bg-primary/10 text-navy"
                : "mr-8 self-start bg-surface text-navy"
            )}
          >
            {message.content}
          </p>
        ))}
        {loading && (
          <p role="status" className="self-start px-1 text-sm text-muted">
            Thinking...
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-secondary">
            Something went wrong. Please try again.
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2 border-t border-line p-3">
        <input
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="Ask the assistant"
          aria-label="Message"
          className={inputClass}
        />
        <button type="submit" disabled={loading} className={`${primaryButtonClass} disabled:opacity-50`}>
          Send
        </button>
      </form>
    </aside>
  );
};
