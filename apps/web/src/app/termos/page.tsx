import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Card, buttonVariants } from '@/components/ui';
import { SiteHeader } from '@/components/layout/site-header';
import { SiteFooter } from '@/components/layout/site-footer';

export default function TermsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-primary text-ink-on-dark">
      <SiteHeader
        showAuthActions={false}
        rightSlot={
          <Link href="/cadastro" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
            <ArrowLeft size={15} aria-hidden="true" />
            <span>Voltar ao cadastro</span>
          </Link>
        }
      />

      <main className="mx-auto w-full max-w-[740px] flex-1 px-4 py-10 pb-16 md:px-6 md:py-12">
        <Card surface="paper" padding="lg">
          <article className="space-y-6">
            <header className="border-b border-border-paper pb-5">
              <h1 className="text-h2 font-extrabold tracking-tight text-ink-on-light">
                Termos de Uso do PokeShop
              </h1>
              <p className="mt-1.5 text-body-sm text-ink-on-light-muted">
                Versão vigente para o MVP da plataforma
              </p>
            </header>

            <section className="space-y-2">
              <h2 className="text-body-lg font-bold text-ink-on-light">
                1. Elegibilidade e idade mínima (+13 anos)
              </h2>
              <p className="max-w-[65ch] text-body-sm leading-relaxed text-ink-on-light-muted">
                O cadastro e a utilização de recursos de membro no PokeShop são permitidos
                exclusivamente para pessoas com 13 (treze) anos de idade ou mais. Menores de 13 anos
                são proibidos de criar conta, publicar anúncios ou participar de negociações na
                plataforma.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-body-lg font-bold text-ink-on-light">
                2. Supervisão obrigatória para usuários de 13 a 17 anos
              </h2>
              <p className="max-w-[65ch] text-body-sm leading-relaxed text-ink-on-light-muted">
                Usuários com idade entre 13 e 17 anos devem obrigatoriamente contar com a supervisão
                e autorização de seus pais ou responsáveis legais para conduzir negociações
                financeiras externas, combinar pagamentos, informar dados de envio ou despachar
                exemplares físicos acordados por meio do chat da plataforma.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-body-lg font-bold text-ink-on-light">
                3. Funcionamento do marketplace e negociações externas
              </h2>
              <p className="max-w-[65ch] text-body-sm leading-relaxed text-ink-on-light-muted">
                O PokeShop conecta colecionadores de Pokémon TCG em português do Brasil (PT-BR) por
                meio de anúncios de exemplares físicos por preço fixo ou propostas e disponibiliza
                chat privado entre comprador e vendedor. O PokeShop não atua como intermediador
                financeiro, não processa pagamentos internos nem realiza custódia de valores ou
                logística de frete.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-body-lg font-bold text-ink-on-light">
                4. Conduta, veracidade e moderação
              </h2>
              <p className="max-w-[65ch] text-body-sm leading-relaxed text-ink-on-light-muted">
                Todo anúncio deve corresponder a um exemplar físico real com fotos autênticas e
                condição física fielmente declarada. O descumprimento grave destas regras, tentativas
                de fraude ou violação de conduta comunitária sujeitam a conta ao banimento definitivo
                imediato pela moderação.
              </p>
            </section>
          </article>
        </Card>
      </main>

      <SiteFooter />
    </div>
  );
}
