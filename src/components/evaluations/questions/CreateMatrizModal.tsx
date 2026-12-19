import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import type { SkillMatrizOption } from "@/lib/skillMatriz";

interface CreateMatrizModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (matriz: SkillMatrizOption) => void;
}

const CreateMatrizModal = ({ open, onOpenChange, onCreated }: CreateMatrizModalProps) => {
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      setName("");
      setError(null);
    }
    onOpenChange(nextOpen);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Informe o nome da matriz.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const { data } = await api.post<SkillMatrizOption>("/matrizes", { name: trimmed });
      onCreated({
        id: String(data.id),
        name: data.name || trimmed,
        system: Boolean(data.system),
      });
      handleClose(false);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string; message?: string } } };
      setError(axiosErr.response?.data?.error || axiosErr.response?.data?.message || "Não foi possível criar a matriz.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Nova matriz</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="matriz-name">Nome *</Label>
            <Input
              id="matriz-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ex: SPAECE"
              autoFocus
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleClose(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? "Salvando..." : "Criar matriz"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default CreateMatrizModal;
