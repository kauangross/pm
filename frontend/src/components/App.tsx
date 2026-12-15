"use client";

import { useEffect, useState } from "react";
import { KanbanBoard } from "@/components/KanbanBoard";
import { LoginForm } from "@/components/LoginForm";
import { getMe, logout } from "@/lib/api";

export const App = () => {
  // undefined while checking the session, null when signed out
  const [username, setUsername] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    getMe().then(setUsername);
  }, []);

  if (username === undefined) {
    return null;
  }

  if (username === null) {
    return <LoginForm onLogin={setUsername} />;
  }

  return (
    <KanbanBoard
      onLogout={async () => {
        await logout();
        setUsername(null);
      }}
    />
  );
};
