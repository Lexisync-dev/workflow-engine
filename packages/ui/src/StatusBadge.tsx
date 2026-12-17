export function StatusBadge({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  return (
    <span className={className} data-state={status}>
      {status}
    </span>
  );
}
