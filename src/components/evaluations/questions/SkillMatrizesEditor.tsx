import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { api } from "@/lib/api";
import type { SkillMatrizOption, SkillMatrizRef } from "@/lib/skillMatriz";

interface SkillMatrizesEditorProps {
  skillId: string;
  selected: SkillMatrizRef[];
  matrizes: SkillMatrizOption[];
  disabled?: boolean;
  onSaved: (next: SkillMatrizRef[]) => void;
  onError: (message: string) => void;
}

const SkillMatrizesEditor = ({
  skillId,
  selected,
  matrizes,
  disabled,
  onSaved,
  onError,
}: SkillMatrizesEditorProps) => {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string[]>(selected.map((item) => item.id));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setDraft(selected.map((item) => item.id));
  }, [open, selected]);

  const toggle = (id: string, checked: boolean) => {
    setDraft((prev) => (checked ? Array.from(new Set([...prev, id])) : prev.filter((item) => item !== id)));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const { data } = await api.patch(`/skills/${skillId}`, { matriz_ids: draft });
      const next = Array.isArray(data?.matrizes)
        ? data.matrizes.map((item: SkillMatrizRef) => ({ id: String(item.id), name: String(item.name) }))
        : matrizes.filter((item) => draft.includes(item.id)).map((item) => ({ id: item.id, name: item.name }));
      onSaved(next);
      setOpen(false);
    } catch (error) {
      console.error("Erro ao atualizar matrizes da habilidade:", error);
      onError("Não foi possível atualizar as matrizes da habilidade.");
    } finally {
      setSaving(false);
    }
  };

  const label = selected.length > 0 ? selected.map((item) => item.name).join(", ") : "Sem matriz";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 max-w-[220px] justify-start truncate text-xs"
          disabled={disabled}
          onClick={(event) => event.stopPropagation()}
        >
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-3" align="start" onClick={(event) => event.stopPropagation()}>
        <p className="mb-2 text-xs font-medium text-foreground">Matrizes desta habilidade</p>
        <div className="max-h-56 space-y-2 overflow-y-auto">
          {matrizes.map((matriz) => {
            const checked = draft.includes(matriz.id);
            return (
              <label key={matriz.id} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={checked}
                  onCheckedChange={(value) => toggle(matriz.id, value === true)}
                />
                <span>{matriz.name}</span>
              </label>
            );
          })}
        </div>
        <div className="mt-3 flex justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
            Cancelar
          </Button>
          <Button type="button" size="sm" onClick={handleSave} disabled={saving}>
            {saving ? "Salvando..." : "Salvar"}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
};

export default SkillMatrizesEditor;
