import { CircleAlertIcon, MailCheckIcon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { SIGN_IN_MESSAGES, SignInError, useAuth } from '@/features/auth';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { looksLikeEmail, showErrorsAndFocus } from '@/lib/forms';
import { SignInLayout } from './SignInLayout';

export function ResetPasswordPage() {
  useDocumentTitle('Reset password · MedNova');
  const { sendPasswordReset } = useAuth();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!looksLikeEmail(email)) {
      showErrorsAndFocus(event.currentTarget, () => setError('Enter your hospital email address.'));
      return;
    }
    setError(null);
    setFailure(null);
    setPending(true);
    try {
      await sendPasswordReset(email);
      setSentTo(email.trim());
    } catch (caught) {
      setFailure(caught instanceof SignInError ? caught.message : SIGN_IN_MESSAGES.unavailable);
    } finally {
      setPending(false);
    }
  };

  return (
    <SignInLayout
      title="Reset your password"
      description="We will email a link to your hospital address to choose a new one."
    >
      {sentTo ? (
        <Alert>
          <MailCheckIcon aria-hidden="true" />
          {/* The same answer whether or not the account exists, so nobody can test addresses. */}
          <AlertDescription>
            If {sentTo} is a care team account, a link to reset its password is on its way. It can
            take a few minutes, and the link works once.
          </AlertDescription>
        </Alert>
      ) : (
        <form noValidate onSubmit={(event) => void submit(event)}>
          <FieldGroup className="gap-4">
            {failure && (
              <Alert variant="destructive">
                <CircleAlertIcon aria-hidden="true" />
                <AlertDescription>{failure}</AlertDescription>
              </Alert>
            )}
            <Field data-invalid={Boolean(error)}>
              <FieldLabel htmlFor="reset-email">Hospital email</FieldLabel>
              <Input
                id="reset-email"
                type="email"
                autoComplete="username"
                value={email}
                aria-invalid={Boolean(error)}
                aria-describedby="reset-email-hint"
                onChange={(event) => setEmail(event.target.value)}
              />
              <FieldDescription id="reset-email-hint">
                We'll email you a link to choose a new password.
              </FieldDescription>
              <FieldError>{error}</FieldError>
            </Field>
            <Button type="submit" disabled={pending} className="w-full">
              {pending ? 'Sending…' : 'Send reset link'}
            </Button>
          </FieldGroup>
        </form>
      )}
      <Link
        to="/sign-in"
        className="block text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        Back to sign in
      </Link>
    </SignInLayout>
  );
}
