import type { SupabaseClient } from "@supabase/supabase-js";

// A stand-in for the Supabase client: records every query step and answers with fixed rows
export function fakeSupabase(rows: unknown[]) {
  const calls: unknown[][] = [];
  const builder = {
    select: (...a: unknown[]) => (calls.push(["select", ...a]), builder),
    eq: (...a: unknown[]) => (calls.push(["eq", ...a]), builder),
    order: (...a: unknown[]) => (calls.push(["order", ...a]), builder),
    then: (resolve: (v: { data: unknown[]; error: null }) => unknown) =>
      Promise.resolve({ data: rows, error: null }).then(resolve),
  };
  const client = { from: (table: string) => (calls.push(["from", table]), builder) };
  return { client: client as unknown as SupabaseClient, calls };
}
