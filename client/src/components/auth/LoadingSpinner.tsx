export interface LoadingSpinnerProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

const sizes = {
  sm: 'h-5 w-5 border-2',
  md: 'h-8 w-8 border-[3px]',
  lg: 'h-10 w-10 border-[3px]',
};

export default function LoadingSpinner({ className = '', size = 'md' }: LoadingSpinnerProps) {
  return (
    <div
      aria-hidden="true"
      className={`mx-auto animate-spin rounded-full border-[#C9E0F7] border-t-[#0875DF] motion-reduce:animate-none ${sizes[size]} ${className}`}
    />
  );
}
