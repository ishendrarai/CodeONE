import { Link } from 'react-router-dom';

export interface BrandLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

const sizes = {
  sm: 'text-[15px]',
  md: 'text-[17px]',
  lg: 'text-[19px]',
};

export default function BrandLogo({ className = '', size = 'md' }: BrandLogoProps) {
  return (
    <Link
      to="/"
      className={`inline-block font-sans font-bold tracking-tight text-[#0875DF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0875DF] focus-visible:ring-offset-2 rounded ${sizes[size]} ${className}`}
    >
      CodeONE
    </Link>
  );
}
