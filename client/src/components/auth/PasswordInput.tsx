import { forwardRef, useState, type InputHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  id: string;
  label: string;
  error?: string;
}

const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ id, label, error, className = '', ...props }, ref) => {
    const [visible, setVisible] = useState(false);
    const errorId = error ? `${id}-error` : undefined;

    return (
      <div className="space-y-1.5">
        <label htmlFor={id} className="block text-[13px] font-medium text-[#172333]">
          {label}
        </label>
        <div className="relative">
          <input
            ref={ref}
            id={id}
            type={visible ? 'text' : 'password'}
            aria-invalid={Boolean(error)}
            aria-describedby={errorId}
            className={`h-10 w-full rounded-lg border bg-[#FFFFFF] pl-3 pr-10 text-sm text-[#172333] placeholder:text-[#8A99A8] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0875DF] ${
              error ? 'border-red-500' : 'border-[#CBDCE8] focus-visible:border-[#0875DF]'
            } ${className}`}
            {...props}
          />
          <button
            type="button"
            onClick={() => setVisible((prev) => !prev)}
            aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
            className="absolute inset-y-0 right-2 flex items-center rounded p-1 text-[#586575] hover:text-[#172333] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0875DF]"
          >
            {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
        {error && (
          <p id={errorId} className="text-xs font-medium text-red-600" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  },
);

PasswordInput.displayName = 'PasswordInput';

export default PasswordInput;
