'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { googleOnboardingSchema, type AuthSessionResponse } from '@pokeshop/shared';
import { apiClient } from '@/lib/api-client';
import {
  clearPendingGoogleOnboarding,
  getPendingGoogleOnboarding,
  saveAuthSession,
  type PendingGoogleOnboarding,
} from '@/features/auth/use-auth';
import { Button, Card, Input, buttonVariants } from '@/components/ui';
import { SiteHeader } from '@/components/layout/site-header';
import { SiteFooter } from '@/components/layout/site-footer';

export default function GoogleOnboardingPage() {
  const router = useRouter();
  const [pending, setPending] = useState<PendingGoogleOnboarding | null>(null);
  const [birthDate, setBirthDate] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setPending(getPendingGoogleOnboarding());
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pending) return;

    setFieldErrors({});
    setServerError(null);

    const parsed = googleOnboardingSchema.safeParse({
      onboardingToken: pending.onboardingToken,
      birthDate,
      termsAccepted,
    });

    if (!parsed.success) {
      const errors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!errors[key]) errors[key] = issue.message;
      }

      if (errors.birthDate && birthDate) {
        clearPendingGoogleOnboarding();
      }

      setFieldErrors(errors);
      return;
    }

    setIsSubmitting(true);
    try {
      const session = await apiClient<AuthSessionResponse>('/auth/google/onboarding', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      saveAuthSession(session);
      router.push('/');
    } catch (error: unknown) {
      setServerError(
        error instanceof Error ? error.message : 'Não foi possível concluir o seu cadastro.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-primary text-ink-on-dark">
      <SiteHeader
        showAuthActions={false}
        rightSlot={
          <Link href="/entrar" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
            <ArrowLeft size={15} aria-hidden="true" />
            <span>Voltar ao login</span>
          </Link>
        }
      />

      <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center px-4 py-10 md:py-14">
        <Card surface="dark" padding="lg" aria-labelledby="onboarding-title">
          <div className="mb-6">
            <h1
              id="onboarding-title"
              className="text-h3 font-extrabold tracking-tight text-ink-on-dark"
            >
              Complete seu perfil
            </h1>
            <p className="mt-1.5 text-body-sm text-ink-on-dark-muted">
              Para ativar sua conta Google no PokeShop, confirme sua data de nascimento e o aceite
              dos Termos de Uso.
            </p>
          </div>

          {pending ? (
            <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
              <div className="flex flex-col gap-0.5 rounded-lg border border-border-dark bg-surface-recessed px-3.5 py-3">
                <strong className="text-body-sm font-bold text-ink-on-dark">
                  {pending.profile.name}
                </strong>
                <span className="text-caption text-ink-on-dark-muted">{pending.profile.email}</span>
              </div>

              {serverError && (
                <div
                  role="alert"
                  className="rounded-lg border border-semantic-error/50 bg-semantic-error/15 px-3.5 py-2.5 text-body-sm text-semantic-error-soft"
                >
                  {serverError}
                </div>
              )}

              <Input
                id="onboarding-birthdate"
                label="Data de nascimento"
                type="date"
                autoComplete="bday"
                value={birthDate}
                onChange={(event) => setBirthDate(event.target.value)}
                hint="Cadastro disponível para maiores de 13 anos."
                error={fieldErrors.birthDate}
              />

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="onboarding-terms"
                  className="flex cursor-pointer items-start gap-2.5 text-body-sm leading-relaxed text-ink-on-dark-muted"
                >
                  <input
                    id="onboarding-terms"
                    type="checkbox"
                    checked={termsAccepted}
                    onChange={(event) => setTermsAccepted(event.target.checked)}
                    className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-accent"
                  />
                  <span>
                    Li e aceito os{' '}
                    <Link
                      className="font-semibold text-ink-on-dark underline underline-offset-4 hover:text-accent"
                      href="/termos"
                    >
                      Termos de Uso
                    </Link>{' '}
                    do PokeShop.
                  </span>
                </label>
                {fieldErrors.termsAccepted && (
                  <p role="alert" className="text-caption font-medium text-semantic-error-soft">
                    {fieldErrors.termsAccepted}
                  </p>
                )}
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={isSubmitting}
                className="mt-1 w-full"
              >
                {isSubmitting ? 'Ativando conta…' : 'Concluir cadastro'}
              </Button>
            </form>
          ) : (
            <div className="flex flex-col gap-4">
              <p className="text-body-sm text-ink-on-dark-muted">
                Nenhuma sessão de autenticação Google pendente foi encontrada.
              </p>
              <Link
                href="/entrar"
                className={buttonVariants({ variant: 'primary', size: 'md', className: 'w-full' })}
              >
                Ir para a tela de login
              </Link>
            </div>
          )}
        </Card>
      </main>

      <SiteFooter />
    </div>
  );
}
