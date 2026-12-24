import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/cloud';
import { configureStorage, currentSync } from '@/lib/storage';
import { AccountContext } from '@/hooks/use-account';
import { Brand } from './brand';
import WorkoutApp from './workout-app';
type Identity = { id: string; email: string | null };
function savedIdentity(): Identity | null {
  try {
    const value = JSON.parse(localStorage.getItem('setlog-last-account') ?? 'null');
    return value && typeof value.id === 'string' ? value : null;
  } catch {
    return null;
  }
}
export default function CloudApp({ configurationError }: { configurationError: string }) {
  const [offlineAccount, setOfflineAccount] = useState<Identity | null>(() =>
    !navigator.onLine ? savedIdentity() : null,
  );
  const [session, setSession] = useState<Session | null>(null),
    [ready, setReady] = useState(!supabase),
    [deviceOnly, setDeviceOnly] = useState(!supabase),
    [screen, setScreen] = useState(false),
    [recovery, setRecovery] = useState(false);
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const remember = (next: Session | null) => {
      if (!next) return;
      const identity = { id: next.user.id, email: next.user.email ?? null };
      setOfflineAccount(identity);
      try {
        localStorage.setItem('setlog-last-account', JSON.stringify(identity));
      } catch {}
    };
    if (!navigator.onLine && savedIdentity()) setReady(true);
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active) return;
        setSession(data.session);
        remember(data.session);
        if (error && !data.session) setOfflineAccount(savedIdentity());
        setReady(true);
      })
      .catch(() => {
        if (active) {
          setOfflineAccount(savedIdentity());
          setReady(true);
        }
      });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, next) => {
      if (!active) return;
      if (event === 'SIGNED_OUT') {
        setOfflineAccount(null);
        setDeviceOnly(false);
        try {
          localStorage.removeItem('setlog-last-account');
        } catch {}
      }
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      setSession(next);
      remember(next);
      setReady(true);
      if (next) {
        setDeviceOnly(false);
        setScreen(false);
      }
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);
  const userId = session?.user.id ?? offlineAccount?.id ?? null;
  const [scope, setScope] = useState<string | null>(null);
  useEffect(() => {
    if (!ready) return;
    configureStorage(userId);
    setScope(userId ?? 'device');
    const sync = () => void currentSync()?.sync();
    window.addEventListener('online', sync);
    const focus = () => {
      if (document.visibilityState === 'visible') sync();
    };
    document.addEventListener('visibilitychange', focus);
    const interval = setInterval(sync, 60000);
    return () => {
      window.removeEventListener('online', sync);
      document.removeEventListener('visibilitychange', focus);
      clearInterval(interval);
      currentSync()?.stop();
    };
  }, [ready, userId]);
  if (!ready || scope !== (userId ?? 'device'))
    return (
      <div className="app">
        <p className="empty hint">Opening Setlog…</p>
      </div>
    );
  if (recovery) return <Recovery onDone={() => setRecovery(false)} />;
  if ((!userId && !deviceOnly && supabase) || screen)
    return (
      <SignIn
        onBack={() => {
          setDeviceOnly(true);
          setScreen(false);
        }}
      />
    );
  return (
    <AccountContext.Provider
      value={{ email: session?.user.email ?? offlineAccount?.email ?? null, userId, onAccount: () => setScreen(true) }}
    >
      {configurationError && (
        <p role="alert" className="notice m-3">
          {configurationError}
        </p>
      )}
      <WorkoutApp key={scope} />
    </AccountContext.Provider>
  );
}
function SignIn({ onBack }: { onBack: () => void }) {
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [mode, setMode] = useState<'signin' | 'signup'>('signin'),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setMessage('');
    try {
      const { error } =
        mode === 'signup'
          ? await supabase.auth.signUp({
              email,
              password,
              options: { emailRedirectTo: location.origin + import.meta.env.BASE_URL },
            })
          : await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (mode === 'signup') setMessage('Check your email to confirm your account, then sign in here.');
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const reset = async () => {
    if (!email.trim()) {
      setMessage('Enter your email first.');
      return;
    }
    setBusy(true);
    const { error } = await supabase!.auth.resetPasswordForEmail(email, {
      redirectTo: location.origin + import.meta.env.BASE_URL,
    });
    setMessage(error ? error.message : 'Check your email for a password reset link.');
    setBusy(false);
  };
  return (
    <main className="max-w-[420px] mx-auto px-5 pt-[max(48px,env(safe-area-inset-top))] pb-10">
      <Brand />
      <h1 className="text-[28px] font-bold tracking-tight mt-9">
        {mode === 'signin' ? 'Sign in' : 'Create an account'}
      </h1>
      <p className="text-muted-foreground mt-1 mb-6">
        Your workouts sync across devices, and you can still log offline.
      </p>
      <form onSubmit={submit} className="grid gap-4">
        <label>
          <span className="label">Email</span>
          <input
            required
            autoComplete="email"
            type="email"
            className="field on-page"
            value={email}
            onChange={e => setEmail(e.target.value)}
          />
        </label>
        <label>
          <span className="label">Password</span>
          <input
            required
            minLength={8}
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            type="password"
            className="field on-page"
            value={password}
            onChange={e => setPassword(e.target.value)}
          />
        </label>
        {message && (
          <p role="status" className="text-[15px]">
            {message}
          </p>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}
        </Button>
      </form>
      <div className="grid gap-1 mt-3">
        <Button
          variant="ghost"
          onClick={() => {
            setMode(mode === 'signin' ? 'signup' : 'signin');
            setMessage('');
          }}
        >
          {mode === 'signin' ? 'Create an account' : 'I already have an account'}
        </Button>
        {mode === 'signin' && (
          <Button variant="ghost" disabled={busy} onClick={reset}>
            Forgot password?
          </Button>
        )}
      </div>
      <div className="border-t border-border mt-5 pt-5">
        <Button variant="outline" className="w-full" onClick={onBack}>
          Use without an account
        </Button>
        <p className="hint mt-3">
          This keeps a separate notebook on this device only. You can move it later with a backup file.
        </p>
      </div>
    </main>
  );
}

function Recovery({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState(''),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false);
  return (
    <main className="max-w-[420px] mx-auto px-5 pt-12">
      <Brand />
      <form
        className="grid gap-4 mt-9"
        onSubmit={async e => {
          e.preventDefault();
          setBusy(true);
          const { error } = await supabase!.auth.updateUser({ password });
          setBusy(false);
          if (error) setMessage(error.message);
          else onDone();
        }}
      >
        <h1 className="text-[28px] font-bold tracking-tight">Set a new password</h1>
        <label>
          <span className="label">New password</span>
          <input
            type="password"
            minLength={8}
            required
            autoComplete="new-password"
            className="field on-page"
            value={password}
            onChange={e => setPassword(e.target.value)}
          />
        </label>
        {message && (
          <p role="alert" className="text-[15px] text-destructive">
            {message}
          </p>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save password'}
        </Button>
      </form>
    </main>
  );
}
