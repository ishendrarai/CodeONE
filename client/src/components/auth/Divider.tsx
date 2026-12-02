export interface DividerProps {
  text: string;
}

export default function Divider({ text }: DividerProps) {
  return (
    <div className="flex items-center gap-3 text-xs text-[#586575]">
      <span aria-hidden="true" className="h-px flex-1 bg-[#DCE7F0]" />
      <span>{text}</span>
      <span aria-hidden="true" className="h-px flex-1 bg-[#DCE7F0]" />
    </div>
  );
}
