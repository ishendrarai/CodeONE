export interface AuthFooterProps {
  text: string;
}

export default function AuthFooter({ text }: AuthFooterProps) {
  return (
    <footer className="max-w-[440px] text-center text-[11px] leading-relaxed text-[#586575]">
      {text}
    </footer>
  );
}
