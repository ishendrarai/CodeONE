import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';

export interface PrimaryButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  isLoading?: boolean;
  icon?: ReactNode;
}

export default function PrimaryButton({
  children,
  isLoading = false,
  icon,
  disabled,
  className = '',
  type = 'button',
  ...props
}: PrimaryButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      className={`inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#0875DF] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0663BF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0875DF] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
      {...props}
    >
      {isLoading ? (
        <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
      ) : (
        icon
      )}
      <span>{children}</span>
    </button>
  );
}
