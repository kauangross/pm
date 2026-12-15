"use client";

import { useEffect, useState } from "react";
import { LoginForm } from "@/components/LoginForm";
import { Workspace } from "@/components/Workspace";
import { getMe, logout } from "@/lib/api";

export const App = () => {
  const [username, setUsername] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    getMe().then(setUsername, () => setUsername(null));
  }, []);

  if (username === undefined) {
    return null;
  }

  if (username === null) {
    return <LoginForm onLogin={setUsername} />;
  }

  return (
    <Workspace
      username={username}
      onLogout={async () => {
        await logout();
        setUsername(null);
      }}
    />
  );
};
