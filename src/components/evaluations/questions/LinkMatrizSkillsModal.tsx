import { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import type { SkillMatrizOption } from "@/lib/skillMatriz";

interface LinkSkill {
  id: string;
  code: string;
  description: string;
}

interface LinkMatrizSkillsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  matriz: SkillMatrizOption | null;
  onSaved: () => void;
}

const LinkMatrizSkillsModal = ({ open, onOpenChange, matriz, onSaved }: LinkMatrizSkillsModalProps) => {
  const [skills, setSkills] = useState<LinkSkill[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !matriz) return;
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError(null);
      setSearch("");
      try {
        const [allRes, linkedRes] = await Promise.all([
          api.get("/skills"),
          api.get(`/matrizes/${matriz.id}/skills`),
        ]);
        if (cancelled) return;
        const allSkills: LinkSkill[] = Array.isArray(allRes.data)
          ? allRes.data.map((skill: LinkSkill) => ({
              id: skill.id,
              code: skill.code,
              description: skill.description,
            }))
          : [];
        const linkedIds = Array.isArray(linkedRes.data)
          ? linkedRes.data.map((skill: { id: string }) => skill.id)
          : [];
        setSkills(allSkills);
        setSelectedIds(linkedIds);
      } catch (err) {
        if (cancelled) return;
        console.error("Erro ao carregar habilidades da matriz:", err);
        setError("Não foi possível carregar as habilidades desta matriz.");
        setSkills([]);
        setSelectedIds([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [open, matriz]);

  const visibleSkills = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return skills;
    return skills.filter(
      (skill) =>
        skill.code.toLowerCase().includes(term) ||
        skill.description.toLowerCase().includes(term)
    );
  }, [skills, search]);

  const toggle = (id: string, checked: boolean) => {
    setSelectedIds((prev) => (checked ? Array.from(new Set([...prev, id])) : prev.filter((item) => item !== id)));
  };

  const handleSave = async () => {
    if (!matriz) return;
    setSaving(true);
    setError(null);
    try {
      await api.put(`/matrizes/${matriz.id}/skills`, { skill_ids: selectedIds });
      onSaved();
      onOpenChange(false);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };
      setError(axiosErr.response?.data?.error || "Não foi possível vincular as habilidades.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Habilidades da matriz {matriz?.name ?? ""}</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          Marque as habilidades desta matriz. O vínculo com as outras matrizes permanece.
        </p>
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar por código ou descrição..."
        />
        <div className="min-h-[240px] max-h-[420px] overflow-y-auto rounded-md border p-2 space-y-1">
          {loading ? (
            <p className="p-4 text-sm text-muted-foreground">Carregando habilidades...</p>
          ) : visibleSkills.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">Nenhuma habilidade encontrada.</p>
          ) : (
            visibleSkills.map((skill) => (
              <label key={skill.id} className="flex items-start gap-2 rounded-md px-2 py-1.5 hover:bg-muted/60">
                <Checkbox
                  checked={selectedIds.includes(skill.id)}
                  onCheckedChange={(value) => toggle(skill.id, value === true)}
                  className="mt-0.5"
                />
                <span className="min-w-0">
                  <span className="block font-mono text-xs font-semibold text-blue-600 dark:text-blue-400">{skill.code}</span>
                  <span className="block text-sm text-foreground">{skill.description}</span>
                </span>
              </label>
            ))
          )}
        </div>
        <p className="text-xs text-muted-foreground">{selectedIds.length} habilidade(s) selecionada(s)</p>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="button" onClick={handleSave} disabled={saving || loading || !matriz}>
            {saving ? "Salvando..." : "Salvar vínculos"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default LinkMatrizSkillsModal;
