import { cn } from '@/lib/cn';

export interface SiteFooterProps {
  className?: string;
}

/** Rodapé minimalista compartilhado entre as páginas do PokeShop. */
export function SiteFooter({ className }: SiteFooterProps) {
  return (
    <footer
      className={cn(
        'border-t border-border-dark py-6 text-center text-caption text-ink-on-dark-muted',
        className,
      )}
    >
      <div className="mx-auto max-w-[1320px] px-4 md:px-6">
        <span>PokeShop — Catálogo e negociações Pokémon TCG em português</span>
      </div>
    </footer>
  );
}
