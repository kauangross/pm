import { useState, type FormEvent } from "react";
import { login, register } from "@/lib/api";
import { BrandMark, inputClass, solidButtonClass } from "@/components/styles";

type LoginFormProps = {
  onLogin: (username: string) => void;
};

export const LoginForm = ({ onLogin }: LoginFormProps) => {
  const [registering, setRegistering] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      if (registering) {
        const problem = await register(username, password);
        if (problem) {
          setError(problem);
        } else {
          onLogin(username);
        }
      } else if (await login(username, password)) {
        onLogin(username);
      } else {
        setError("Invalid username or password");
      }
    } catch {
      setError("Could not reach the server");
    }
  };

  const switchMode = () => {
    setRegistering(!registering);
    setError("");
  };

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <div className="mb-10 flex animate-rise flex-col items-center text-center">
          <BrandMark className="h-14 w-14" />
          <p className="mt-5 text-sm font-medium text-muted">Kanban Studio</p>
          <h1 className="mt-1 text-4xl font-semibold tracking-tight">
            {registering ? "Create account" : "Sign in"}
          </h1>
          <p className="mt-3 text-base text-muted">
            {registering ? "Your boards, your way." : "Sign in to see your boards."}
          </p>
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
              autoComplete={registering ? "new-password" : "current-password"}
              minLength={registering ? 8 : undefined}
              className={inputClass}
              required
            />
          </label>
          {error && (
            <p role="alert" className="animate-pop text-sm text-danger">
              {error}
            </p>
          )}
          <button type="submit" className={`${solidButtonClass} mt-6 w-full py-3 text-[15px]`}>
            {registering ? "Create account" : "Sign in"}
          </button>
        </form>
        <p className="mt-6 animate-rise text-center text-sm text-muted [animation-delay:200ms]">
          {registering ? "Already have an account? " : "New here? "}
          <button type="button" onClick={switchMode} className="font-medium text-primary hover:underline">
            {registering ? "Use an existing account" : "Create an account"}
          </button>
        </p>
      </div>
    </main>
  );
};
