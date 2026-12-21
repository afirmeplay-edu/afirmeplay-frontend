import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { schoolYearOptions } from "@/lib/applicationCycle";
import { useSchoolYear } from "@/hooks/useSchoolYear";
import { cn } from "@/lib/utils";

type SchoolYearSelectProps = {
  disabled?: boolean;
  className?: string;
  label?: string;
};

export function SchoolYearSelect({
  disabled,
  className,
  label = "Ano letivo",
}: SchoolYearSelectProps) {
  const [year, setYear] = useSchoolYear();
  const options = schoolYearOptions();

  return (
    <div className={cn("space-y-2", className)}>
      <Label className="text-sm font-medium">{label}</Label>
      <Select
        value={String(year)}
        onValueChange={(value) => setYear(Number(value))}
        disabled={disabled}
      >
        <SelectTrigger className="w-full min-w-0">
          <SelectValue placeholder="Selecione o ano" />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option} value={String(option)}>
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
