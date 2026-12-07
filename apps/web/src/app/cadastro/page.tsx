'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import {
  registerSchema,
  type AuthSessionResponse,
  type GoogleAuthResponse,
} from '@pokeshop/shared';
import { apiClient } from '@/lib/api-client';
import {
  saveAuthSession,
  savePendingGoogleOnboarding,
} from '@/features/auth/use-auth';
import { GoogleLogo } from '@/features/auth/google-logo';
import { Button, Card, Input, buttonVariants } from '@/components/ui';
import { SiteHeader } from '@/components/layout/site-header';
import { SiteFooter } from '@/components/layout/site-footer';

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setServerError(null);

    const parsed = registerSchema.safeParse({
      name,
      email,
      password,
      birthDate,
      termsAccepted,
    });

    if (!parsed.success) {
      const errors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!errors[key]) errors[key] = issue.message;
      }
      setFieldErrors(errors);
      return;
    }

    setIsSubmitting(true);
    try {
      const session = await apiClient<AuthSessionResponse>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      saveAuthSession(session);
      router.push('/');
    } catch (error: unknown) {
      setServerError(
        error instanceof Error ? error.message : 'Não foi possível criar a sua conta.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleGoogleSignup() {
    setServerError(null);
    setIsSubmitting(true);
    try {
      const googleEmail = email.trim() || 'novo.colecionador@pokeshop.br';
      const googleName = name.trim() || googleEmail.split('@')[0] || 'Colecionador';
      const idToken = `dev_google:${googleEmail}:${googleName}`;

      const result = await apiClient<GoogleAuthResponse>('/auth/google', {
        method: 'POST',
        body: JSON.stringify({ idToken }),
      });

      if (result.needsOnboarding) {
        savePendingGoogleOnboarding({
          onboardingToken: result.onboardingToken,
          profile: result.profile,
        });
        router.push('/onboarding');
        return;
      }

      saveAuthSession({ token: result.token, user: result.user });
      router.push('/');
    } catch (error: unknown) {
      setServerError(
        error instanceof Error ? error.message : 'Não foi possível continuar com o Google.',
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
          <Link href="/" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
            <ArrowLeft size={15} aria-hidden="true" />
            <span>Voltar</span>
          </Link>
        }
      />

      <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center px-4 py-10 md:py-14">
        <Card surface="dark" padding="lg" aria-labelledby="register-title">
          <div className="mb-6">
            <h1
              id="register-title"
              className="text-h3 font-extrabold tracking-tight text-ink-on-dark"
            >
              Criar sua conta
            </h1>
            <p className="mt-1.5 text-body-sm text-ink-on-dark-muted">
              Cadastre-se para anunciar exemplares, enviar propostas e montar sua coleção.
            </p>
          </div>

          <Button
            variant="secondary"
            size="md"
            onClick={handleGoogleSignup}
            disabled={isSubmitting}
            className="w-full"
          >
            <GoogleLogo size={18} />
            <span>Continuar com Google</span>
          </Button>

          <div
            className="my-5 flex items-center gap-3 text-caption text-ink-on-dark-subtle"
            aria-hidden="true"
          >
            <span className="h-px flex-1 bg-border-dark" />
            <span>ou cadastre com e-mail</span>
            <span className="h-px flex-1 bg-border-dark" />
          </div>

          <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
            {serverError && (
              <div
                role="alert"
                className="rounded-lg border border-semantic-error/50 bg-semantic-error/15 px-3.5 py-2.5 text-body-sm text-semantic-error-soft"
              >
                {serverError}
              </div>
            )}

            <Input
              id="register-name"
              label="Nome"
              type="text"
              autoComplete="name"
              placeholder="Seu nome ou apelido"
              value={name}
              onChange={(event) => setName(event.target.value)}
              error={fieldErrors.name}
            />

            <Input
              id="register-email"
              label="E-mail"
              type="email"
              autoComplete="email"
              placeholder="voce@exemplo.com.br"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              error={fieldErrors.email}
            />

            <Input
              id="register-password"
              label="Senha"
              type="password"
              autoComplete="new-password"
              placeholder="Mínimo de 6 caracteres"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              error={fieldErrors.password}
            />

            <Input
              id="register-birthdate"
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
                htmlFor="register-terms"
                className="flex cursor-pointer items-start gap-2.5 text-body-sm leading-relaxed text-ink-on-dark-muted"
              >
                <input
                  id="register-terms"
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
              {isSubmitting ? 'Criando conta…' : 'Criar conta'}
            </Button>
          </form>

          <p className="mt-6 border-t border-border-dark pt-5 text-center text-body-sm text-ink-on-dark-muted">
            Já possui uma conta?{' '}
            <Link
              className="font-semibold text-ink-on-dark underline underline-offset-4 hover:text-accent"
              href="/entrar"
            >
              Entrar
            </Link>
          </p>
        </Card>
      </main>

      <SiteFooter />
    </div>
  );
}
