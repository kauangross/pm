import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "@/components/App";
import { testBoard } from "@/test/api";

const mockBackend = () => {
  const accounts: Record<string, string> = { user: "password" };
  let signedIn: string | null = null;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(init.body as string) : {};
      if (url === "/api/login") {
        signedIn = accounts[body.username] === body.password ? body.username : null;
        return new Response(null, { status: signedIn ? 200 : 401 });
      }
      if (url === "/api/register") {
        if (body.username in accounts) {
          return new Response(null, { status: 409 });
        }
        accounts[body.username] = body.password;
        signedIn = body.username;
        return new Response(null, { status: 201 });
      }
      if (url === "/api/logout") {
        signedIn = null;
        return new Response(null);
      }
      if (!signedIn) {
        return new Response(null, { status: 401 });
      }
      if (url === "/api/boards") {
        return Response.json([{ id: testBoard.id, title: testBoard.title }]);
      }
      return url === `/api/boards/${testBoard.id}`
        ? Response.json(testBoard)
        : Response.json({ username: signedIn });
    })
  );
};

const fillIn = async (username: string, password: string) => {
  await userEvent.type(await screen.findByLabelText("Username"), username);
  await userEvent.type(screen.getByLabelText("Password"), password);
};

const signIn = async (password: string) => {
  await fillIn("user", password);
  await userEvent.click(screen.getByRole("button", { name: /sign in/i }));
};

const register = async (username: string) => {
  await userEvent.click(await screen.findByRole("button", { name: "Create an account" }));
  await fillIn(username, "long-secret");
  await userEvent.click(screen.getByRole("button", { name: "Create account" }));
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
    expect(screen.getByText("user")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /log out/i }));
    expect(await screen.findByLabelText("Username")).toBeInTheDocument();
    expect(screen.queryAllByTestId(/column-/)).toHaveLength(0);
  });

  it("creates an account and opens its workspace", async () => {
    render(<App />);
    await register("ana");
    expect(await screen.findAllByTestId(/column-/)).toHaveLength(testBoard.columns.length);
    expect(screen.getByText("ana")).toBeInTheDocument();
  });

  it("shows why an account cannot be created", async () => {
    render(<App />);
    await register("user");
    expect(await screen.findByRole("alert")).toHaveTextContent("That username is taken");

    await userEvent.click(screen.getByRole("button", { name: "Use an existing account" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
  });

  it("shows sign in and an error when the server cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    render(<App />);
    await signIn("password");
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not reach the server");
  });
});
