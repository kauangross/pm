import { useEffect, useRef, useState, type FormEvent } from "react";
import clsx from "clsx";
import { AssistantOrb, Icon, fieldClass, icons, solidButtonClass } from "@/components/styles";
import * as api from "@/lib/api";
import type { BoardData } from "@/lib/kanban";

type ChatSidebarProps = {
  boardId: string;
  open: boolean;
  onBoardChange: (board: BoardData) => void;
};

export const ChatSidebar = ({ boardId, open, onBoardChange }: ChatSidebarProps) => {
  const [messages, setMessages] = useState<api.ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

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
      const { reply, board } = await api.chat(boardId, message, messages);
      setMessages([
        ...messages,
        { role: "user", content: message },
        { role: "assistant", content: reply },
      ]);
      onBoardChange(board);
    } catch {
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
      className="flex w-80 shrink-0 animate-slide-in flex-col border-l border-black/[0.06] bg-white/80 backdrop-blur-xl"
    >
      <div className="flex h-12 shrink-0 items-center gap-2.5 px-5">
        <AssistantOrb />
        <h2 className="text-sm font-semibold tracking-tight">AI assistant</h2>
      </div>

      <div ref={listRef} className="flex flex-1 flex-col gap-2 overflow-y-auto px-5 py-4">
        {messages.length === 0 && !loading && (
          <div className="m-auto flex max-w-60 animate-rise flex-col items-center text-center">
            <AssistantOrb
              spinning
              className="h-12 w-12 shadow-[0_8px_32px_rgba(162,89,255,0.35)]"
            />
            <h3 className="mt-6 text-xl font-semibold tracking-tight">How can I help?</h3>
            <p className="mt-2 text-sm leading-6 text-muted">
              Ask me to add, move or delete cards, or to set their priorities and due dates.
            </p>
          </div>
        )}
        {messages.map((message, index) => (
          <p
            key={index}
            className={clsx(
              "max-w-[85%] animate-pop whitespace-pre-wrap rounded-[20px] px-4 py-2.5 text-sm leading-relaxed",
              message.role === "user"
                ? "self-end rounded-br-md bg-primary text-white"
                : "self-start rounded-bl-md bg-black/[0.05] text-ink"
            )}
          >
            {message.content}
          </p>
        ))}
        {loading && (
          <p
            role="status"
            className="flex animate-pop items-center gap-2 self-start px-1 text-sm text-muted"
          >
            <AssistantOrb spinning className="h-3.5 w-3.5" />
            <span className="animate-pulse">Thinking...</span>
          </p>
        )}
        {error && (
          <p role="alert" className="animate-pop text-sm text-danger">
            Something went wrong. Please try again.
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex items-center gap-2 p-4">
        <input
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="Ask the assistant"
          aria-label="Message"
          maxLength={api.MAX_MESSAGE_LENGTH}
          className={`${fieldClass} rounded-full`}
        />
        <button
          type="submit"
          disabled={loading}
          aria-label="Send"
          className={`${solidButtonClass} flex h-10 w-10 shrink-0 items-center justify-center`}
        >
          <Icon path={icons.arrowUp} className="h-4 w-4" />
        </button>
      </form>
    </aside>
  );
};
