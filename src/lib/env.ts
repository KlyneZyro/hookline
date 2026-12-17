// Validated once at import. The publishable key is safe in the browser;
// RLS is what protects data. No service-role key is used anywhere in the app.
import { z } from "zod";

const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(20),
  HOOKLINE_PROTECTED_DOMAINS: z.string().optional(),
});

const parsed = schema.safeParse({
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  HOOKLINE_PROTECTED_DOMAINS: process.env.HOOKLINE_PROTECTED_DOMAINS,
});

if (!parsed.success) {
  throw new Error(
    "Missing or invalid environment variables. Copy .env.example to .env.local.\n" +
      z.prettifyError(parsed.error),
  );
}

export const env = parsed.data;
