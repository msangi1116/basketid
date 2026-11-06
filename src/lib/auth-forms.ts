import { z } from "zod";

// Checks for the forgot-password and set-new-password forms

export const resetRequestSchema = z.object({
  email: z.email("Enter a valid email address.").max(254),
});

// Supabase allows passwords up to 72 characters; at least 8, the same as sign-up
export const newPasswordSchema = z
  .object({
    password: z.string().min(8, "Use at least 8 characters.").max(72, "Use 72 characters or fewer."),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "The two passwords do not match.", path: ["confirm"] });

// Where the reset email sends people back to
export function resetRedirectUrl(siteUrl: string | undefined, origin: string) {
  return `${(siteUrl || origin).replace(/\/+$/, "")}/auth/reset`;
}

// The same answer whether or not the email has an account, so the form cannot be used to find out who is registered
export const RESET_SENT_MESSAGE =
  "If an account uses that email, we have sent a link to reset the password. It may take a few minutes to arrive.";
