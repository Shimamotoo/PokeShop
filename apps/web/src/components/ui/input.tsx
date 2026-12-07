import { forwardRef, useId, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

type FieldSurface = 'dark' | 'paper';

interface BaseFieldProps {
  label?: string;
  hint?: string;
  error?: string;
  surface?: FieldSurface;
  containerClassName?: string;
}

const SURFACE_FIELD_CLASSES: Record<FieldSurface, string> = {
  dark: cn(
    'bg-surface-recessed text-ink-on-dark border-border-dark placeholder:text-ink-on-dark-subtle',
    'hover:border-border-dark-strong focus-visible:border-accent focus-visible:ring-1 focus-visible:ring-accent',
  ),
  paper: cn(
    'bg-surface-paper text-ink-on-light border-border-paper placeholder:text-ink-on-light-muted',
    'focus-visible:border-ink-on-light focus-visible:ring-1 focus-visible:ring-ink-on-light',
  ),
};

const BASE_CONTROL_CLASSES =
  'w-full rounded-md border px-3 text-body-sm transition-colors duration-150 focus-visible:outline-none disabled:opacity-50 disabled:cursor-not-allowed';

function FieldWrapper({
  id,
  label,
  hint,
  error,
  surface = 'dark',
  containerClassName,
  hintId,
  errorId,
  children,
}: BaseFieldProps & {
  id: string;
  hintId: string;
  errorId: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn('flex flex-col gap-1.5', containerClassName)}>
      {label && (
        <label
          htmlFor={id}
          className={cn(
            'text-body-sm font-semibold',
            surface === 'paper' ? 'text-ink-on-light' : 'text-ink-on-dark',
          )}
        >
          {label}
        </label>
      )}
      {children}
      {error ? (
        <p
          id={errorId}
          role="alert"
          className={cn(
            'text-caption font-medium',
            surface === 'paper' ? 'text-semantic-error' : 'text-semantic-error-soft',
          )}
        >
          {error}
        </p>
      ) : hint ? (
        <p
          id={hintId}
          className={cn(
            'text-caption',
            surface === 'paper' ? 'text-ink-on-light-muted' : 'text-ink-on-dark-subtle',
          )}
        >
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export interface InputProps extends InputHTMLAttributes<HTMLInputElement>, BaseFieldProps {}

/** Campo de texto padronizado com label, dica e mensagem de erro acessíveis. */
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    id,
    label,
    hint,
    error,
    surface = 'dark',
    containerClassName,
    className,
    'aria-describedby': ariaDescribedBy,
    ...props
  },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = [ariaDescribedBy, error ? errorId : hint ? hintId : undefined]
    .filter(Boolean)
    .join(' ');

  return (
    <FieldWrapper
      id={inputId}
      label={label}
      hint={hint}
      error={error}
      surface={surface}
      containerClassName={containerClassName}
      hintId={hintId}
      errorId={errorId}
    >
      <input
        ref={ref}
        id={inputId}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={describedBy || undefined}
        className={cn(
          BASE_CONTROL_CLASSES,
          'h-10',
          SURFACE_FIELD_CLASSES[surface],
          error && (surface === 'paper' ? 'border-semantic-error' : 'border-semantic-error-soft'),
          className,
        )}
        {...props}
      />
    </FieldWrapper>
  );
});

export interface TextareaProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement>,
    BaseFieldProps {}

/** Área de texto padronizada seguindo a mesma hierarquia visual do Input. */
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  {
    id,
    label,
    hint,
    error,
    surface = 'dark',
    containerClassName,
    className,
    'aria-describedby': ariaDescribedBy,
    ...props
  },
  ref,
) {
  const generatedId = useId();
  const textareaId = id ?? generatedId;
  const hintId = `${textareaId}-hint`;
  const errorId = `${textareaId}-error`;
  const describedBy = [ariaDescribedBy, error ? errorId : hint ? hintId : undefined]
    .filter(Boolean)
    .join(' ');

  return (
    <FieldWrapper
      id={textareaId}
      label={label}
      hint={hint}
      error={error}
      surface={surface}
      containerClassName={containerClassName}
      hintId={hintId}
      errorId={errorId}
    >
      <textarea
        ref={ref}
        id={textareaId}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={describedBy || undefined}
        className={cn(
          BASE_CONTROL_CLASSES,
          'min-h-24 py-2.5 resize-y',
          SURFACE_FIELD_CLASSES[surface],
          error && (surface === 'paper' ? 'border-semantic-error' : 'border-semantic-error-soft'),
          className,
        )}
        {...props}
      />
    </FieldWrapper>
  );
});
