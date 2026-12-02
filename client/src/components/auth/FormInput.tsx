import { forwardRef, type InputHTMLAttributes } from 'react';

export interface FormInputProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  error?: string;
}

const FormInput = forwardRef<HTMLInputElement, FormInputProps>(
  ({ id, label, error, className = '', ...props }, ref) => {
    const errorId = error ? `${id}-error` : undefined;
    return (
      <div className="space-y-1.5">
        <label htmlFor={id} className="block text-[13px] font-medium text-[#172333]">
          {label}
        </label>
        <input
          ref={ref}
          id={id}
          aria-invalid={Boolean(error)}
          aria-describedby={errorId}
          className={`h-10 w-full rounded-lg border bg-[#FFFFFF] px-3 text-sm text-[#172333] placeholder:text-[#8A99A8] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0875DF] ${
            error ? 'border-red-500' : 'border-[#CBDCE8] focus-visible:border-[#0875DF]'
          } ${className}`}
          {...props}
        />
        {error && (
          <p id={errorId} className="text-xs font-medium text-red-600" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  },
);

FormInput.displayName = 'FormInput';

export default FormInput;
