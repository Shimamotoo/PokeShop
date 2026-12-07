import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

const customTwMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [
        {
          text: ['display', 'h1', 'h2', 'h3', 'h4', 'body-lg', 'body', 'body-sm', 'caption'],
        },
      ],
    },
  },
});

/** Combina classes condicionais e resolve conflitos de utilitários Tailwind. */
export function cn(...inputs: ClassValue[]) {
  return customTwMerge(clsx(inputs));
}
