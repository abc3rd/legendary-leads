import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { base44, supabase, APP_NAME } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

// One page for /login, /register, /forgot-password and /reset-password.
const COPY = {
  login: { title: `Sign in to ${APP_NAME}`, button: 'Sign in', busy: 'Signing in...' },
  link: { title: `Sign in to ${APP_NAME}`, button: 'Email me a sign-in link', busy: 'Sending...' },
  register: { title: 'Create your account', button: 'Create account', busy: 'Creating account...' },
  forgot: { title: 'Reset your password', button: 'Send reset link', busy: 'Sending...' },
  reset: { title: 'Choose a new password', button: 'Save new password', busy: 'Saving...' },
};

function returnTo() {
  const raw = new URLSearchParams(window.location.search).get('returnTo');
  try {
    const url = new URL(raw || '/', window.location.origin);
    const path = url.pathname + url.search;
    if (url.origin !== window.location.origin || path.startsWith('//') || path.includes('\\')) return '/';
    return /^\/(login|register|forgot-password|reset-password)\b/i.test(path) ? '/' : path;
  } catch {
    return '/';
  }
}

export default function SignIn() {
  const { pathname } = useLocation();
  const base = { '/register': 'register', '/forgot-password': 'forgot', '/reset-password': 'reset' }[pathname.toLowerCase()] || 'login';
  const [byLink, setByLink] = useState(false);
  const mode = base === 'login' && byLink ? 'link' : base;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState('');
  const next = returnTo();
  const keepNext = next === '/' ? '' : `?returnTo=${encodeURIComponent(next)}`;

  useEffect(() => {
    setError('');
    setSent('');
    setPassword('');
  }, [mode]);

  // Someone who is already signed in, or who just came back from the email, goes on.
  useEffect(() => {
    if (base === 'reset') return undefined;
    const go = (session) => { if (session) window.location.replace(next); };
    supabase.auth.getSession().then(({ data }) => go(data?.session));
    const { data } = supabase.auth.onAuthStateChange((event, session) => { if (event === 'SIGNED_IN') go(session); });
    return () => data?.subscription?.unsubscribe();
  }, [base, next]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (mode === 'login') {
        await base44.auth.loginViaEmailPassword(email, password);
        window.location.replace(next);
        return;
      }
      if (mode === 'link') {
        await base44.auth.signInWithLink(email, next);
        setSent(`We sent a sign-in link to ${email}. Open it on this device.`);
      } else if (mode === 'register') {
        const { needsConfirmation } = await base44.auth.register({ email, password });
        if (!needsConfirmation) { window.location.replace(next); return; }
        setSent(`We sent a link to ${email}. Open it to confirm your address and finish signing up.`);
      } else if (mode === 'forgot') {
        await base44.auth.resetPasswordRequest(email);
        setSent(`If ${email} has an account, a reset link is on its way.`);
      } else {
        await base44.auth.resetPassword({ newPassword: password });
        window.location.replace('/');
        return;
      }
    } catch (err) {
      setError(err?.message || 'That did not work. Please try again.');
    }
    setBusy(false);
  };

  const copy = COPY[mode];
  const linkClass = 'font-medium text-primary underline underline-offset-4';
  return (
    <main className="min-h-screen flex items-center justify-center bg-background text-foreground px-4 py-10">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-bold text-center">{copy.title}</h1>
        <div className="mt-6 rounded-xl border border-border bg-card text-card-foreground p-6 shadow-sm">
          {sent ? (
            <p role="status" className="text-sm">{sent}</p>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              {mode !== 'reset' && (
                <div className="space-y-1.5">
                  <Label htmlFor="signin-email">Email</Label>
                  <Input id="signin-email" type="email" autoComplete="email" required className="h-11"
                    value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
              )}
              {['login', 'register', 'reset'].includes(mode) && (
                <div className="space-y-1.5">
                  <Label htmlFor="signin-password">{mode === 'login' ? 'Password' : 'New password (8 or more characters)'}</Label>
                  <Input id="signin-password" type="password" required className="h-11" minLength={mode === 'login' ? undefined : 8}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password} onChange={(e) => setPassword(e.target.value)} />
                </div>
              )}
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <Button type="submit" className="w-full h-11" disabled={busy}>{busy ? copy.busy : copy.button}</Button>
              {base === 'login' && (
                <button type="button" onClick={() => setByLink(!byLink)} className={`w-full py-2 text-sm ${linkClass}`}>
                  {byLink ? 'Use my password instead' : 'Email me a sign-in link instead'}
                </button>
              )}
            </form>
          )}
        </div>
        <div className="mt-5 space-y-2 text-center text-sm text-muted-foreground">
          {mode === 'login' && <p><Link to="/forgot-password" className={linkClass}>Forgot your password?</Link></p>}
          {base === 'login'
            ? <p>New here? <Link to={`/register${keepNext}`} className={linkClass}>Create an account</Link></p>
            : <p><Link to={`/login${keepNext}`} className={linkClass}>Back to sign in</Link></p>}
          <p><Link to="/" className={linkClass}>Back to {APP_NAME}</Link></p>
        </div>
      </div>
    </main>
  );
}
