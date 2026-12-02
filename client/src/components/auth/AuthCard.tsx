import type { ReactNode } from 'react';

export interface AuthCardProps {
  children: ReactNode;
  className?: string;
}

export default function AuthCard({ children, className = '' }: AuthCardProps) {
  return (
    <section
      className={`w-full max-w-[440px] rounded-xl border border-[#DCE7F0] bg-[#FFFFFF] p-6 shadow-[0_6px_24px_rgba(23,35,51,0.05)] sm:p-8 ${className}`}
    >
      {children}
    </section>
  );
}
