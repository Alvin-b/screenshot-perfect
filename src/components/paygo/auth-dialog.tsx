import { useState } from "react";
import type { ReactNode, SyntheticEvent } from "react";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";

import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

type AuthDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function AuthDialog({ open, onOpenChange }: AuthDialogProps): ReactNode {
  const [mode, setMode] = useState<"sign_in" | "sign_up">("sign_in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submitEmail(event: SyntheticEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setBusy(true);
    setMessage("");

    if (mode === "sign_up") {
      const result = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: window.location.origin },
      });
      if (result.error === null) {
        if (result.data.session === null) {
          setMessage("Check your inbox to confirm your email before signing in.");
        } else {
          onOpenChange(false);
        }
      } else {
        setMessage("Account setup could not be completed. Check your email and try again.");
      }
    } else {
      const result = await supabase.auth.signInWithPassword({ email, password });
      if (result.error === null) {
        onOpenChange(false);
      } else {
        setMessage("That email and password could not be verified.");
      }
    }

    setBusy(false);
  }

  async function signInWith(provider: "google" | "lovable"): Promise<void> {
    setBusy(true);
    setMessage("");
    const options = { redirect_uri: window.location.origin };
    const result =
      provider === "google"
        ? await lovable.auth.signInWithOAuth(provider, {
            ...options,
            extraParams: { prompt: "select_account" },
          })
        : await lovable.auth.signInWithOAuth(provider, options);

    if (result.error === null) {
      const redirected = result.redirected ?? false;
      if (redirected) {
        return;
      }
      onOpenChange(false);
    } else {
      setMessage("Sign-in could not be completed. Please try again.");
      setBusy(false);
      return;
    }
    setBusy(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="auth-dialog">
        <DialogHeader>
          <DialogTitle>Open your KoraPay workspace</DialogTitle>
        </DialogHeader>
        <p className="quiet-copy">Sign in with a staff account to access private financing records.</p>
        <div className="auth-provider-list">
          <Button
            type="button"
            variant="outline"
            className="provider-button google-provider"
            disabled={busy}
            onClick={() => { void signInWith("google"); }}
          >
            <GoogleMark />
            Continue with Google
          </Button>
          <Button
            type="button"
            variant="outline"
            className="provider-button"
            disabled={busy}
            onClick={() => { void signInWith("lovable"); }}
          >
            <LovableMark />
            Continue with Lovable
          </Button>
        </div>
        <div className="auth-divider"><span>or use email</span></div>
        <form className="auth-form" onSubmit={(event) => { void submitEmail(event); }}>
          <label className="field-label" htmlFor="staff-email">Email</label>
          <Input
            id="staff-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => { setEmail(event.target.value); }}
            required
          />
          <label className="field-label" htmlFor="staff-password">Password</label>
          <Input
            id="staff-password"
            type="password"
            autoComplete={mode === "sign_up" ? "new-password" : "current-password"}
            minLength={8}
            value={password}
            onChange={(event) => { setPassword(event.target.value); }}
            required
          />
          {message.length > 0 && <p className="auth-message" role="status">{message}</p>}
          <Button type="submit" disabled={busy} className="auth-submit">
            {busy ? "Please wait…" : mode === "sign_up" ? "Create staff account" : "Sign in"}
          </Button>
        </form>
        <Button
          type="button"
          variant="link"
          className="auth-switch"
          disabled={busy}
          onClick={() => {
            setMessage("");
            setMode(mode === "sign_in" ? "sign_up" : "sign_in");
          }}
        >
          {mode === "sign_in" ? "Create a staff account" : "Already have an account? Sign in"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="google-mark">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98 3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  );
}