const post = (path: string, body?: unknown) =>
  fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export const getMe = async (): Promise<string | null> => {
  const response = await fetch("/api/me");
  return response.ok ? (await response.json()).username : null;
};

export const login = async (username: string, password: string) =>
  (await post("/api/login", { username, password })).ok;

export const logout = async () => {
  await post("/api/logout");
};
