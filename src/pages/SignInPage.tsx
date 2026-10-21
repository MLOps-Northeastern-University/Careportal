import { CircleAlertIcon, InfoIcon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  homePath,
  SIGN_IN_MESSAGES,
  SignInError,
  useAuth,
  type SignInRedirect,
  type SignOutReason,
} from '@/features/auth';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { looksLikeEmail, showErrorsAndFocus } from '@/lib/forms';
import { SignInLayout } from './SignInLayout';

const ENDED_MESSAGES: Partial<Record<SignOutReason, string>> = {
  idle: 'You were signed out after a while without activity, to keep patient data private.',
  session_expired: 'Your session ended. Please sign in again.',
};

type FieldErrors = Partial<Record<'email' | 'password', string>>;

export function SignInPage() {
  useDocumentTitle('Sign in · MedNova');
  const auth = useAuth();
  const location = useLocation();
  const from = (location.state as SignInRedirect | null)?.from;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  // Already signed in, or just did: go where they were heading.
  if (auth.user) return <Navigate to={from ?? homePath(auth.user)} replace />;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const found: FieldErrors = {};
    if (!looksLikeEmail(email)) found.email = 'Enter your hospital email address.';
    if (!password) found.password = 'Enter your password.';
    if (Object.keys(found).length > 0) {
      showErrorsAndFocus(event.currentTarget, () => setErrors(found));
      return;
    }

    setErrors({});
    setFailure(null);
    setPending(true);
    try {
      // Signed in: this page re-renders and the redirect above takes over.
      await auth.signIn(email, password);
    } catch (error) {
      setFailure(error instanceof SignInError ? error.message : SIGN_IN_MESSAGES.unavailable);
      setPending(false);
    }
  };

  const ended = auth.endedBecause ? ENDED_MESSAGES[auth.endedBecause] : undefined;

  return (
    <SignInLayout
      title="Sign in"
      description="With your hospital account. MedNova is for its care teams only."
    >
      {ended && !failure && (
        <Alert>
          <InfoIcon aria-hidden="true" />
          <AlertDescription>{ended}</AlertDescription>
        </Alert>
      )}
      {failure && (
        <Alert variant="destructive">
          <CircleAlertIcon aria-hidden="true" />
          <AlertDescription>{failure}</AlertDescription>
        </Alert>
      )}

      <form noValidate onSubmit={(event) => void submit(event)}>
        <FieldGroup className="gap-4">
          <Field data-invalid={Boolean(errors.email)}>
            <FieldLabel htmlFor="sign-in-email">Hospital email</FieldLabel>
            <Input
              id="sign-in-email"
              type="email"
              className="h-10"
              autoComplete="username"
              value={email}
              aria-invalid={Boolean(errors.email)}
              onChange={(event) => setEmail(event.target.value)}
            />
            <FieldError>{errors.email}</FieldError>
          </Field>
          <Field data-invalid={Boolean(errors.password)}>
            <div className="flex items-center justify-between gap-2">
              <FieldLabel htmlFor="sign-in-password">Password</FieldLabel>
              <Link
                to="/sign-in/reset"
                className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <Input
              id="sign-in-password"
              type="password"
              className="h-10"
              autoComplete="current-password"
              value={password}
              aria-invalid={Boolean(errors.password)}
              onChange={(event) => setPassword(event.target.value)}
            />
            <FieldError>{errors.password}</FieldError>
          </Field>
          <Button
            type="submit"
            size="lg"
            disabled={pending}
            className="h-10 w-full transition-all hover:shadow-lg hover:shadow-primary/25 active:translate-y-px"
          >
            {pending ? 'Signing in…' : 'Sign in'}
          </Button>
        </FieldGroup>
      </form>

      {auth.demoAccounts && (
        <section
          aria-labelledby="demo-accounts"
          className="space-y-3 rounded-xl border border-dashed p-4 text-sm"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="demo-accounts" className="font-medium">
              Demo accounts
            </h2>
            <span className="text-xs text-muted-foreground">Development only</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Sign-in is faked. Choose one to fill the form; every password is{' '}
            <code className="rounded bg-muted px-1">{auth.demoAccounts[0]?.password}</code>.
          </p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {auth.demoAccounts.map((account) => (
              <li key={account.email}>
                <Button
                  type="button"
                  variant="outline"
                  className="h-auto w-full flex-col items-start gap-0.5 px-3 py-2 text-left font-normal transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:bg-primary-wash hover:shadow-md active:translate-y-0"
                  onClick={() => {
                    setEmail(account.email);
                    setPassword(account.password);
                  }}
                >
                  <span className="font-medium">{account.description}</span>
                  <span className="w-full truncate text-xs text-muted-foreground">
                    {account.email}
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </SignInLayout>
  );
}
