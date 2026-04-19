"use client";

import { useEffect, useState } from "react";

import { Spinner } from "@/components/spinner";
import {
  getSupabaseBrowserClient,
  isSupabaseAuthEnabled,
  isSupabaseConfigured,
} from "@/lib/supabase";

export function AuthGate({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [message, setMessage] = useState<string | null>(null);
  const [accountEmail, setAccountEmail] = useState<string | null>(null);

  useEffect(() => {
    const client = getSupabaseBrowserClient();
    if (!client) {
      setLoading(false);
      return;
    }

    void client.auth.getSession().then(({ data }) => {
      setIsSignedIn(Boolean(data.session));
      setAccountEmail(data.session?.user.email ?? null);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, session) => {
      setIsSignedIn(Boolean(session));
      setAccountEmail(session?.user.email ?? null);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  async function handleSubmit() {
    const client = getSupabaseBrowserClient();
    if (!client) {
      return;
    }
    setLoading(true);
    setMessage(null);
    const response =
      mode === "signin"
        ? await client.auth.signInWithPassword({ email, password })
        : await client.auth.signUp({ email, password });
    if (response.error) {
      setMessage(response.error.message);
    } else {
      setMessage(mode === "signup" ? "Account created. Check your inbox if email confirmation is enabled." : "Signed in.");
    }
    setLoading(false);
  }

  async function handleSignOut() {
    const client = getSupabaseBrowserClient();
    if (!client) {
      return;
    }
    await client.auth.signOut();
  }

  if (loading) {
    return (
      <div className="app-loading-shell flex min-h-screen items-center justify-center">
        <Spinner className="h-10 w-10" />
      </div>
    );
  }

  if (!isSupabaseConfigured()) {
    return (
      <>
        <div className="mx-auto mt-4 max-w-7xl rounded-2xl border border-black/10 bg-white/75 px-5 py-3 text-sm text-ink/70">
          Development auth mode is active. Set `NEXT_PUBLIC_ENABLE_SUPABASE_AUTH=true` with your Supabase browser keys only when you want real sign-in.
        </div>
        {children}
      </>
    );
  }

  if (!isSignedIn) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md items-center px-6 py-16">
        <div className="w-full rounded-[2rem] border border-black/10 bg-white/80 p-8 shadow-card backdrop-blur">
          <div className="text-xs uppercase tracking-[0.22em] text-ink/55">Proteus CV</div>
          <h1 className="mt-3 font-display text-4xl text-ink">Sign in to your workspace</h1>
          <p className="mt-3 text-sm leading-7 text-ink/70">
            Use Supabase email auth for a real authenticated session.
          </p>
          <div className="mt-6 grid gap-4">
            <input
              className="rounded-2xl border border-black/10 bg-paper/80 px-4 py-3"
              placeholder="Email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
            <input
              type="password"
              className="rounded-2xl border border-black/10 bg-paper/80 px-4 py-3"
              placeholder="Password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <button
              type="button"
              disabled={loading || !email || !password}
              onClick={() => void handleSubmit()}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-moss px-5 py-3 font-medium text-white disabled:opacity-50"
            >
              {loading ? <Spinner /> : null}
              {mode === "signin" ? "Sign in" : "Create account"}
            </button>
            <button
              type="button"
              onClick={() => setMode((current) => (current === "signin" ? "signup" : "signin"))}
              className="text-sm text-ink/70 underline underline-offset-4"
            >
              {mode === "signin" ? "Need an account? Sign up" : "Already have an account? Sign in"}
            </button>
            {message ? <p className="text-sm text-ink/70">{message}</p> : null}
          </div>
        </div>
      </main>
    );
  }

  return (
    <>
      <div className="mx-auto mt-4 flex max-w-7xl justify-end px-5 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3 rounded-full border border-black/10 bg-white/80 px-4 py-2 text-sm text-ink/70">
          <span>{accountEmail}</span>
          <button type="button" onClick={() => void handleSignOut()} className="font-medium text-moss">
            Sign out
          </button>
        </div>
      </div>
      {children}
    </>
  );
}
