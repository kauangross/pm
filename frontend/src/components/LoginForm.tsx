import { useState, type FormEvent } from "react";
import { login } from "@/lib/api";
import { BrandMark, inputClass, solidButtonClass } from "@/components/styles";

type LoginFormProps = {
  onLogin: (username: string) => void;
};

export const LoginForm = ({ onLogin }: LoginFormProps) => {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      if (await login(username, password)) {
        onLogin(username);
      } else {
        setError("Invalid username or password");
      }
    } catch {
      setError("Could not reach the server");
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <div className="mb-10 flex animate-rise flex-col items-center text-center">
          <BrandMark className="h-14 w-14" />
          <p className="mt-5 text-sm font-medium text-muted">Kanban Studio</p>
          <h1 className="mt-1 text-4xl font-semibold tracking-tight">Sign in</h1>
          <p className="mt-3 text-base text-muted">Sign in to see your board.</p>
        </div>
        <form
          onSubmit={handleSubmit}
          className="animate-rise space-y-4 rounded-3xl bg-white p-7 shadow-[0_2px_6px_rgba(0,0,0,0.03),0_16px_48px_rgba(0,0,0,0.06)] [animation-delay:120ms]"
        >
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-muted">Username</span>
            <input
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              className={inputClass}
              required
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-muted">Password</span>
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
            <p role="alert" className="animate-pop text-sm text-danger">
              {error}
            </p>
          )}
          <button
            type="submit"
            className={`${solidButtonClass} mt-6 w-full py-3 text-[15px]`}
          >
            Sign in
          </button>
        </form>
      </div>
    </main>
  );
};
