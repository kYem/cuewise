const actionBase =
  'inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg px-5 text-sm font-semibold transition-colors sm:w-auto';

export const primaryActionClass = `${actionBase} focus-ring bg-primary-fill text-on-primary-fill hover:bg-primary-fill-hover focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-50`;

export const secondaryActionClass = `${actionBase} focus-ring border border-border text-primary hover:bg-surface-variant`;
