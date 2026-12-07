'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { AlertCircle, BookOpen, Search, SlidersHorizontal } from 'lucide-react';
import type { CatalogSearchResponse } from '@pokeshop/shared';
import { apiClient } from '@/lib/api-client';
import { RaritySymbol } from '@/features/catalog/components/rarity-symbol';
import { Button, EmptyState } from '@/components/ui';
import { SiteHeader } from '@/components/layout/site-header';
import { SiteFooter } from '@/components/layout/site-footer';

const SKELETON_SLOTS = Array.from({ length: 12 }, (_, index) => index);

export default function CatalogPage() {
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [page, setPage] = useState(1);
  const [results, setResults] = useState<CatalogSearchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page), pageSize: '24' });
    if (submittedQuery) params.set('q', submittedQuery);

    setIsLoading(true);
    setError(null);
    apiClient<CatalogSearchResponse>(`/catalog/cards?${params}`, {
      signal: controller.signal,
    })
      .then(setResults)
      .catch((requestError: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          requestError instanceof Error
            ? requestError.message
            : 'Não foi possível carregar o catálogo.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, [page, submittedQuery]);

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setSubmittedQuery(query.trim());
  }

  function clearSearch() {
    setQuery('');
    if (submittedQuery) {
      setSubmittedQuery('');
      setPage(1);
    }
  }

  const searchBar = (
    <form
      onSubmit={handleSearch}
      role="search"
      className="flex min-h-[42px] w-full items-center gap-2 rounded-lg border border-border-dark bg-surface-elevated p-1 pl-3 transition-colors duration-150 focus-within:border-border-dark-strong focus-within:bg-surface-hover"
    >
      <Search aria-hidden="true" size={18} className="shrink-0 text-ink-on-dark-subtle" />
      <label className="sr-only" htmlFor="catalog-search-input">
        Buscar por carta, coleção ou número
      </label>
      <input
        id="catalog-search-input"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Buscar carta, coleção ou número…"
        autoComplete="off"
        className="w-full min-w-0 border-0 bg-transparent text-body-sm text-ink-on-dark placeholder:text-ink-on-dark-subtle focus-visible:outline-none"
      />
      {(query || submittedQuery) && (
        <Button type="button" variant="ghost" size="sm" onClick={clearSearch} className="h-8 px-2.5">
          Limpar
        </Button>
      )}
      <Button type="submit" variant="primary" size="sm" className="h-8 px-3.5">
        Buscar
      </Button>
    </form>
  );

  return (
    <div className="flex min-h-screen flex-col bg-primary text-ink-on-dark">
      <SiteHeader centerSlot={searchBar} />

      <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 md:px-6">
        <section
          aria-labelledby="catalog-title"
          className="border-b border-border-dark py-6 md:py-8"
        >
          <h1
            id="catalog-title"
            className="text-h2 font-extrabold tracking-tight text-ink-on-dark md:text-h1"
          >
            Catálogo Pokémon TCG em português
          </h1>
          <p className="mt-2 max-w-[65ch] text-body-sm text-ink-on-dark-muted md:text-body">
            Explore coleções, consulte raridades e encontre exemplares físicos anunciados por
            colecionadores.
          </p>
        </section>

        <section id="catalog-grid" className="py-6 pb-16" aria-label="Cartas do catálogo">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-body-lg font-semibold tracking-tight text-ink-on-dark">
              {submittedQuery ? `Resultados para "${submittedQuery}"` : 'Todas as cartas'}
            </h2>
            <div className="inline-flex items-center gap-2 text-caption text-ink-on-dark-subtle">
              <SlidersHorizontal size={15} aria-hidden="true" />
              <span>Ordenadas por coleção e número</span>
            </div>
          </div>

          {error ? (
            <EmptyState
              variant="error"
              icon={<AlertCircle size={28} />}
              title="Não foi possível carregar o catálogo"
              description={`${error} Verifique se a API está ativa e tente novamente.`}
            />
          ) : isLoading && !results ? (
            <div
              className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 md:gap-4 lg:grid-cols-6"
              aria-busy="true"
              aria-label="Carregando cartas do catálogo"
            >
              {SKELETON_SLOTS.map((slot) => (
                <div
                  key={slot}
                  aria-hidden="true"
                  className="flex flex-col rounded-lg border border-border-dark bg-surface-elevated p-2.5 animate-pulse"
                >
                  <span className="aspect-[2.5/3.5] rounded-md bg-surface-recessed" />
                  <span className="mt-2.5 h-4 w-3/4 rounded-sm bg-surface-hover" />
                  <span className="mt-1.5 h-3 w-1/2 rounded-sm bg-surface-hover" />
                </div>
              ))}
            </div>
          ) : results?.items.length ? (
            <>
              <div
                className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 md:gap-4 lg:grid-cols-6"
                aria-busy={isLoading}
              >
                {results.items.map((card) => (
                  <Link
                    key={card.id}
                    href={`/catalog/${encodeURIComponent(card.tcgdexId)}`}
                    className="group flex min-w-0 flex-col rounded-lg border border-border-dark bg-surface-elevated p-2.5 text-inherit no-underline transition-colors duration-150 hover:border-border-dark-strong hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-primary"
                  >
                    <span className="grid aspect-[2.5/3.5] place-items-center overflow-hidden rounded-md bg-surface-recessed p-1">
                      {card.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={`${card.imageUrl}/high.png`}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-[1.02]"
                        />
                      ) : (
                        <span className="px-3 text-center text-caption text-ink-on-dark-muted">
                          Sem imagem
                        </span>
                      )}
                    </span>

                    <span className="flex flex-col gap-0.5 px-0.5 pt-2.5">
                      <span className="truncate text-body-sm font-bold tracking-tight text-ink-on-dark">
                        {card.name}
                      </span>
                      <span className="truncate text-caption text-ink-on-dark-muted">
                        {card.setName}
                      </span>
                      <span className="mt-2 flex items-center justify-between gap-2 border-t border-border-dark pt-2 text-caption text-ink-on-dark-subtle tabular-nums">
                        <span>Nº {card.cardNumber}</span>
                        <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-ink-on-dark-muted">
                          <RaritySymbol rarity={card.rarity} />
                          <span className="truncate">{card.rarity}</span>
                        </span>
                      </span>
                    </span>
                  </Link>
                ))}
              </div>

              <div
                className="mt-10 flex items-center justify-center gap-4 text-body-sm text-ink-on-dark-muted tabular-nums"
                aria-label="Paginação do catálogo"
              >
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  disabled={page <= 1 || isLoading}
                >
                  Anterior
                </Button>
                <span>
                  Página {page} de {results.totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((current) => current + 1)}
                  disabled={page >= results.totalPages || isLoading}
                >
                  Próxima
                </Button>
              </div>
            </>
          ) : (
            <EmptyState
              icon={<BookOpen size={28} />}
              title={submittedQuery ? 'Nenhuma carta encontrada' : 'Catálogo ainda não sincronizado'}
              description={
                submittedQuery
                  ? 'Tente buscar por outro nome, coleção ou número de carta.'
                  : 'Execute o seed do catálogo para importar as cartas em português da TCGdex.'
              }
            />
          )}
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
