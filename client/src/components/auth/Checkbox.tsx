import { forwardRef, type InputHTMLAttributes } from 'react';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  id: string;
  label: string;
  error?: string;
}

const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(
  ({ id, label, error, className = '', ...props }, ref) => {
    const errorId = error ? `${id}-error` : undefined;
    return (
      <div className="space-y-1">
        <label htmlFor={id} className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[#586575]">
          <input
            ref={ref}
            id={id}
            type="checkbox"
            aria-invalid={Boolean(error)}
            aria-describedby={errorId}
            className={`mt-0.5 h-4 w-4 shrink-0 rounded border-[#CBDCE8] text-[#0875DF] focus:ring-2 focus:ring-[#0875DF] ${className}`}
            {...props}
          />
          <span>{label}</span>
        </label>
        {error && (
          <p id={errorId} className="text-xs font-medium text-red-600" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  },
);

Checkbox.displayName = 'Checkbox';

export default Checkbox;
