export interface ProgressBarProps {
  value?: number;
  indeterminate?: boolean;
  label?: string;
}

export default function ProgressBar({
  value,
  indeterminate = false,
  label = 'Authentication progress',
}: ProgressBarProps) {
  const clamped = typeof value === 'number' ? Math.max(0, Math.min(100, value)) : undefined;

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={indeterminate ? undefined : clamped}
      className="h-1.5 w-full overflow-hidden rounded-full bg-[#C9E0F7]"
    >
      {indeterminate || clamped === undefined ? (
        <div className="h-full w-1/2 animate-pulse rounded-full bg-[#0875DF]" />
      ) : (
        <div
          className="h-full rounded-full bg-[#0875DF] transition-all duration-300"
          style={{ width: `${clamped}%` }}
        />
      )}
    </div>
  );
}
