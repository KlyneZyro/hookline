"use client";

import { useActionState, useState } from "react";
import { signIn, signUp, type AuthState } from "./actions";

const DEMO_ACCOUNTS = [
  ["staff@northgate.test", "Reporter"],
  ["analyst@northgate.test", "Analyst"],
  ["admin@northgate.test", "Admin"],
  ["admin@harbourlaw.test", "Other tenant"],
] as const;

export function LoginForm({ next, showDemo }: { next?: string; showDemo: boolean }) {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [state, action, pending] = useActionState<AuthState, FormData>(mode === "in" ? signIn : signUp, {});
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  return (
    <div className="space-y-6">
      <form action={action} className="space-y-4">
        <input type="hidden" name="next" value={next ?? ""} />
        <label className="block">
          <span className="label">Email</span>
          <input className="field mt-1" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="block">
          <span className="label">Password</span>
          <input className="field mt-1" name="password" type="password" minLength={8} required
            autoComplete={mode === "in" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {state.error && <p role="alert" className="text-sm text-signal">{state.error}</p>}
        {state.message && <p role="status" className="text-sm text-calm">{state.message}</p>}
        <div className="flex items-center justify-between">
          <button className="btn" disabled={pending}>{pending ? "Working…" : mode === "in" ? "Sign in" : "Create account"}</button>
          <button type="button" className="text-sm underline" onClick={() => setMode(mode === "in" ? "up" : "in")}>
            {mode === "in" ? "New here? Create an account" : "Have an account? Sign in"}
          </button>
        </div>
      </form>

      {showDemo && (
        <div className="border-t border-line pt-4">
          <p className="label">Local demo accounts · password hookline-demo-123</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map(([addr, role]) => (
              <button key={addr} type="button" className="btn btn-ghost justify-between text-left text-xs"
                onClick={() => { setMode("in"); setEmail(addr); setPassword("hookline-demo-123"); }}>
                <span className="font-mono">{addr.split("@")[0]}@{addr.split("@")[1].split(".")[0]}</span>
                <span className="text-muted">{role}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
