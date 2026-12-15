import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "@/components/App";
import { testBoard } from "@/test/api";

const mockBackend = () => {
  let signedIn = false;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/login") {
        const { username, password } = JSON.parse(init?.body as string);
        signedIn = username === "user" && password === "password";
        return new Response(null, { status: signedIn ? 200 : 401 });
      }
      if (url === "/api/logout") {
        signedIn = false;
        return new Response(null);
      }
      if (!signedIn) {
        return new Response(null, { status: 401 });
      }
      return url === "/api/board" ? Response.json(testBoard) : Response.json({ username: "user" });
    })
  );
};

const signIn = async (password: string) => {
  await userEvent.type(await screen.findByLabelText("Username"), "user");
  await userEvent.type(screen.getByLabelText("Password"), password);
  await userEvent.click(screen.getByRole("button", { name: /sign in/i }));
};

describe("App", () => {
  beforeEach(mockBackend);
  afterEach(() => vi.unstubAllGlobals());

  it("shows an error for wrong credentials", async () => {
    render(<App />);
    await signIn("wrong");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid username or password"
    );
    expect(screen.queryAllByTestId(/column-/)).toHaveLength(0);
  });

  it("signs in to the board and logs out", async () => {
    render(<App />);
    await signIn("password");
    expect(await screen.findAllByTestId(/column-/)).toHaveLength(testBoard.columns.length);

    await userEvent.click(screen.getByRole("button", { name: /log out/i }));
    expect(await screen.findByLabelText("Username")).toBeInTheDocument();
    expect(screen.queryAllByTestId(/column-/)).toHaveLength(0);
  });

  it("shows sign in and an error when the server cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    render(<App />);
    await signIn("password");
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not reach the server");
  });
});
