import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import AuthPage from "@/app/auth/page";
import { RESET_SENT_MESSAGE, newPasswordSchema, resetRedirectUrl, resetRequestSchema } from "@/lib/auth-forms";

// FR1: a user who has forgotten the password can ask for a reset link from /auth

const resetPasswordForEmail = jest.fn();
jest.mock("@/lib/supabase-browser", () => ({
  supabase: {
    auth: {
      getSession: () => Promise.resolve({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      resetPasswordForEmail: (...a: unknown[]) => resetPasswordForEmail(...a),
    },
  },
}));
jest.mock("next/navigation", () => ({ useRouter: () => ({ replace: jest.fn() }) }));
// The top bar is not part of this test
jest.mock("@/components/PageShell", () => {
  const Shell = ({ children }: { children: React.ReactNode }) => <main>{children}</main>;
  return Shell;
});

async function openForgotForm() {
  render(<AuthPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Sign in" }));
  fireEvent.click(screen.getByRole("button", { name: "Forgot password?" }));
}

beforeEach(() => resetPasswordForEmail.mockReset());

describe("forgot password on /auth", () => {
  test("the sign-in form has a Forgot password? link, and sign-up does not", async () => {
    render(<AuthPage />);
    await screen.findByRole("button", { name: "Sign in" });
    expect(screen.queryByRole("button", { name: "Forgot password?" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(screen.getByRole("button", { name: "Forgot password?" })).toBeInTheDocument();
  });

  test("asks only for the email and sends a link back to /auth/reset", async () => {
    resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
    await openForgotForm();
    expect(screen.queryByLabelText(/^Password/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Email/), { target: { value: " player@example.com " } });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    await waitFor(() => expect(resetPasswordForEmail).toHaveBeenCalledTimes(1));
    const [email, options] = resetPasswordForEmail.mock.calls[0];
    expect(email).toBe("player@example.com");
    expect(options.redirectTo).toMatch(/\/auth\/reset$/);
    expect(await screen.findByRole("status")).toHaveTextContent(RESET_SENT_MESSAGE);
  });

  test("gives the same answer when the email has no account, so accounts cannot be discovered", async () => {
    resetPasswordForEmail.mockResolvedValue({ data: {}, error: { status: 400, message: "User not found" } });
    await openForgotForm();
    fireEvent.change(screen.getByLabelText(/Email/), { target: { value: "nobody@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    expect(await screen.findByRole("status")).toHaveTextContent(RESET_SENT_MESSAGE);
    expect(screen.queryByText(/User not found/)).not.toBeInTheDocument();
  });

  test("Back to sign in returns to the password form", async () => {
    await openForgotForm();
    fireEvent.click(screen.getByRole("button", { name: "Back to sign in" }));
    expect(screen.getByLabelText(/^Password/)).toBeInTheDocument();
  });
});

describe("reset form checks", () => {
  test("the email must be a real address", () => {
    expect(resetRequestSchema.safeParse({ email: "player@example.com" }).success).toBe(true);
    expect(resetRequestSchema.safeParse({ email: "not-an-email" }).success).toBe(false);
  });

  test("a new password needs 8 to 72 characters and must be typed the same twice", () => {
    expect(newPasswordSchema.safeParse({ password: "longenough", confirm: "longenough" }).success).toBe(true);
    expect(newPasswordSchema.safeParse({ password: "short", confirm: "short" }).success).toBe(false);
    expect(newPasswordSchema.safeParse({ password: "x".repeat(73), confirm: "x".repeat(73) }).success).toBe(false);
    const mismatch = newPasswordSchema.safeParse({ password: "longenough", confirm: "different1" });
    expect(mismatch.success).toBe(false);
    expect(mismatch.error?.issues[0].message).toBe("The two passwords do not match.");
  });

  test("the link goes to the site address when it is set, otherwise to this site", () => {
    expect(resetRedirectUrl("https://basketid.example/", "http://localhost:3000")).toBe("https://basketid.example/auth/reset");
    expect(resetRedirectUrl(undefined, "http://localhost:3000")).toBe("http://localhost:3000/auth/reset");
  });
});
