import { Spinner } from "@/components/ui/spinner";

export function DashboardLoader({ label }: { label: string }) {
  return (
    <div className="grid min-h-[60dvh] place-items-center">
      <Spinner page className="size-24" aria-label={label} />
    </div>
  );
}
