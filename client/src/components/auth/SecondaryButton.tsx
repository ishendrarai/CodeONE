import type { ButtonHTMLAttributes, ReactNode } from 'react';

export interface SecondaryButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
}

export const secondaryButtonClasses =
  'inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#CBDCE8] bg-[#EFF7FD] px-4 text-sm font-medium text-[#172333] transition-colors hover:bg-[#E2F0FB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0875DF] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60';

export default function SecondaryButton({
  children,
  className = '',
  type = 'button',
  ...props
}: SecondaryButtonProps) {
  return (
    <button type={type} className={`${secondaryButtonClasses} ${className}`} {...props}>
      {children}
    </button>
  );
}
