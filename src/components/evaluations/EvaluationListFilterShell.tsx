import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** Classes alinhadas ao InstrumentPickerModal (busca / selects). */
export const evaluationListFilterControlClass =
  "h-11 text-base border-primary/20 bg-background/90";

export const evaluationListFilterSelectTriggerClass = cn(
  evaluationListFilterControlClass,
  "w-full sm:w-[200px]"
);

type EvaluationListFilterShellProps = {
  title?: string;
  count?: number;
  countLabel?: { singular: string; plural: string };
  children: ReactNode;
  /** Controles secundários (ex.: ordenação), alinhados à direita e visualmente separados. */
  aside?: ReactNode;
  actions?: ReactNode;
  className?: string;
};

/**
 * Cabeçalho de filtros no padrão visual do InstrumentPickerModal
 * (gradiente primary, badge de contagem, slot de controles).
 */
export function EvaluationListFilterShell({
  title = "Filtros",
  count,
  countLabel = { singular: "avaliação", plural: "avaliações" },
  children,
  aside,
  actions,
  className,
}: EvaluationListFilterShellProps) {
  const showCount = typeof count === "number";
  const label =
    showCount && count === 1 ? countLabel.singular : countLabel.plural;

  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-primary/20 shadow-sm",
        className
      )}
    >
      <div className="shrink-0 border-b border-primary/15 bg-gradient-to-br from-primary/12 via-primary/6 to-background">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-4">
          <h3 className="text-base font-semibold tracking-tight sm:text-lg">{title}</h3>
          <div className="flex flex-wrap items-center gap-2">
            {actions}
            {showCount ? (
              <Badge className="shrink-0 bg-primary text-primary-foreground">
                {count} {label}
              </Badge>
            ) : null}
          </div>
        </div>
        <div
          className={cn(
            "flex flex-col gap-3 px-4 pb-4 sm:px-6",
            aside && "sm:flex-row sm:items-start sm:justify-between sm:gap-4"
          )}
        >
          <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            {children}
          </div>
          {aside ? (
            <div className="flex shrink-0 flex-col gap-2 sm:items-end sm:border-l sm:border-primary/15 sm:pl-4">
              {aside}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
