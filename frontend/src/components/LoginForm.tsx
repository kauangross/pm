import { useState, type FormEvent } from "react";
import { login } from "@/lib/api";
import { BrandMark, inputClass, primaryButtonClass } from "@/components/styles";

type LoginFormProps = {
  onLogin: (username: string) => void;
};

export const LoginForm = ({ onLogin }: LoginFormProps) => {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (await login(username, password)) {
      onLogin(username);
    } else {
      setError("Invalid username or password");
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface px-6">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2.5">
          <BrandMark />
          <span className="text-sm font-semibold tracking-tight">Kanban Studio</span>
        </div>
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-lg border border-line bg-white p-6 shadow-sm"
        >
          <div>
            <h1 className="text-lg font-semibold">Sign in</h1>
            <p className="mt-1 text-sm text-muted">Sign in to see your board.</p>
          </div>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium">Username</span>
            <input
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              className={inputClass}
              required
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium">Password</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              className={inputClass}
              required
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-secondary">
              {error}
            </p>
          )}
          <button type="submit" className={`${primaryButtonClass} w-full py-2 text-sm`}>
            Sign in
          </button>
        </form>
      </div>
    </main>
  );
};
