import React, { useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Download, Plus, Trash2, Upload } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { api } from "@/lib/api";
import type { SkillMatrizOption } from "@/lib/skillMatriz";

interface SkillRow {
  id: string;
  code: string;
  description: string;
  subjectId: string;
  gradeId: string;
  matrizIds: string[];
}

interface BatchError {
  index?: number;
  row?: number;
  error: string;
}

interface BatchWarning {
  row: number;
  warning: string;
}

interface BatchResponse {
  created?: unknown[];
  updated?: unknown[];
  count?: number;
  updated_count?: number;
  errors?: BatchError[];
  warnings?: BatchWarning[];
  error?: string;
}

export interface AddSkillsBatchModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (count?: number, message?: string) => void;
  subjects: Array<{ id: string; name: string }>;
  grades: Array<{ id: string; name: string }>;
  defaultSubjectId?: string;
  defaultGradeId?: string;
  matrizes?: SkillMatrizOption[];
}

async function readBlobError(data: unknown): Promise<string | null> {
  if (!(data instanceof Blob)) return null;
  try {
    const text = await data.text();
    const parsed = JSON.parse(text) as { error?: string; message?: string };
    return parsed.error || parsed.message || null;
  } catch {
    return null;
  }
}

const AddSkillsBatchModal = ({
  open,
  onOpenChange,
  onSuccess,
  subjects,
  grades,
  defaultSubjectId,
  defaultGradeId,
  matrizes = [],
}: AddSkillsBatchModalProps) => {
  const emptyRow = (): SkillRow => ({
    id: crypto.randomUUID(),
    code: "",
    description: "",
    subjectId: defaultSubjectId || "",
    gradeId: defaultGradeId || "",
    matrizIds: [],
  });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<SkillRow[]>(() => [emptyRow()]);
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [batchErrors, setBatchErrors] = useState<BatchError[]>([]);
  const [batchWarnings, setBatchWarnings] = useState<BatchWarning[]>([]);

  const resetForm = () => {
    setRows([emptyRow()]);
    setFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setError(null);
    setBatchErrors([]);
    setBatchWarnings([]);
  };

  const handleClose = (isOpen: boolean) => {
    if (!isOpen) resetForm();
    onOpenChange(isOpen);
  };

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      emptyRow(),
    ]);
  };

  const removeRow = (id: string) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== id) : prev));
  };

  const updateRow = (id: string, field: keyof SkillRow, value: string | string[]) => {
    setRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, [field]: value } : r))
    );
  };

  const downloadTemplate = async () => {
    setDownloading(true);
    setError(null);
    try {
      const response = await api.get("/skills/batch/template", { responseType: "blob" });
      const blob = response.data as Blob;
      if (blob.type.includes("application/json")) {
        const message = await readBlobError(blob);
        setError(message || "Não foi possível baixar o modelo.");
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "modelo_habilidades.xlsx";
      link.click();
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: unknown } };
      const message = await readBlobError(axiosErr.response?.data);
      setError(message || "Não foi possível baixar o modelo.");
    } finally {
      setDownloading(false);
    }
  };

  const applySheetResult = (data: BatchResponse, closeOnCleanSuccess: boolean) => {
    const created = data.count ?? data.created?.length ?? 0;
    const updated = data.updated_count ?? data.updated?.length ?? 0;
    const errs = data.errors ?? [];
    const warnings = data.warnings ?? [];
    setBatchErrors(errs);
    setBatchWarnings(warnings);

    if (created > 0 || updated > 0) {
      const parts = [];
      if (created > 0) parts.push(`${created} criada${created === 1 ? "" : "s"}`);
      if (updated > 0) parts.push(`${updated} atualizada${updated === 1 ? "" : "s"}`);
      onSuccess(created + updated, `Habilidades: ${parts.join(" e ")}.`);
      if (closeOnCleanSuccess && errs.length === 0 && warnings.length === 0) {
        resetForm();
        handleClose(false);
        return;
      }
      setError(`${parts.join(" e ")}. Confira os avisos e erros abaixo.`);
      return;
    }

    setError(data.error || "Nenhuma habilidade foi gravada.");
  };

  const handleSheetUpload = async () => {
    if (!file) {
      setError("Escolha a planilha .xlsx preenchida.");
      return;
    }
    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      setError("Envie um arquivo .xlsx.");
      return;
    }

    setLoading(true);
    setError(null);
    setBatchErrors([]);
    setBatchWarnings([]);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const { data } = await api.post<BatchResponse>("/skills/batch", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      applySheetResult(data, true);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: BatchResponse } };
      const data = axiosErr.response?.data;
      if (data) {
        applySheetResult(data, false);
      } else {
        setError("Erro ao enviar a planilha.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBatchErrors([]);
    setBatchWarnings([]);

    const skills = rows
      .map((r) => ({
        code: r.code.trim(),
        description: r.description.trim(),
        subject_id: r.subjectId || undefined,
        grade_id: r.gradeId || undefined,
        matriz_ids: r.matrizIds,
      }))
      .filter((s) => s.code || s.description);

    const validSkills = skills.filter((s) => s.code && s.description);
    if (validSkills.length === 0) {
      setError("Adicione pelo menos uma habilidade com código e descrição.");
      return;
    }

    setLoading(true);
    try {
      const payload = validSkills.map(({ code, description, subject_id, grade_id, matriz_ids }) => {
        const item: Record<string, string | string[]> = { code, description };
        if (subject_id) item.subject_id = subject_id;
        if (grade_id) item.grade_id = grade_id;
        if (matriz_ids.length > 0) item.matriz_ids = matriz_ids;
        return item;
      });

      const { data } = await api.post<BatchResponse>("/skills/batch", { skills: payload });
      applySheetResult(data, true);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: BatchResponse; status?: number } };
      const data = axiosErr.response?.data;
      const msg =
        data?.error ||
        (axiosErr.response?.status === 400
          ? "Nenhum item válido para criar."
          : "Erro ao adicionar habilidades em lote.");
      setBatchErrors(data?.errors ?? []);
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-5xl max-h-[90vh] flex flex-col p-0">
        <DialogHeader className="p-4 pb-2 shrink-0">
          <DialogTitle>Adicionar habilidades em lote</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="px-4 overflow-y-auto flex-1 space-y-4">
            <div className="rounded-lg border p-3 space-y-3">
              <div>
                <p className="text-sm font-medium">Planilha</p>
                <p className="text-xs text-muted-foreground">
                  Baixe o modelo, preencha a aba habilidades e envie o arquivo .xlsx. Várias séries ou matrizes na mesma célula ficam separadas por vírgula.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={downloadTemplate} disabled={downloading || loading}>
                  <Download className="h-4 w-4 mr-2" />
                  {downloading ? "Baixando..." : "Baixar modelo"}
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  className="hidden"
                  onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                />
                <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} disabled={loading}>
                  <Upload className="h-4 w-4 mr-2" />
                  Escolher planilha
                </Button>
                <Button type="button" size="sm" onClick={handleSheetUpload} disabled={loading || !file}>
                  {loading ? "Enviando..." : "Enviar planilha"}
                </Button>
                {file && <span className="text-xs text-muted-foreground truncate max-w-[220px]">{file.name}</span>}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Código * / Descrição * / Disciplina / Série / Matriz</Label>
                <Button type="button" variant="outline" size="sm" onClick={addRow}>
                  <Plus className="h-4 w-4 mr-1" />
                  Adicionar linha
                </Button>
              </div>
              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-2">
                {rows.map((row) => (
                  <div key={row.id} className="flex gap-2 items-start">
                    <Input
                      placeholder="Código"
                      value={row.code}
                      onChange={(e) => updateRow(row.id, "code", e.target.value)}
                      className="flex-1 min-w-[100px]"
                    />
                    <Input
                      placeholder="Descrição"
                      value={row.description}
                      onChange={(e) => updateRow(row.id, "description", e.target.value)}
                      className="flex-[2] min-w-[150px]"
                    />
                    <Select
                      value={row.subjectId || "none"}
                      onValueChange={(v) => updateRow(row.id, "subjectId", v === "none" ? "" : v)}
                    >
                      <SelectTrigger className="w-[140px] shrink-0">
                        <SelectValue placeholder="Disciplina" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">—</SelectItem>
                        {subjects.map((s) => (
                          <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select
                      value={row.gradeId || "none"}
                      onValueChange={(v) => updateRow(row.id, "gradeId", v === "none" ? "" : v)}
                    >
                      <SelectTrigger className="w-[120px] shrink-0">
                        <SelectValue placeholder="Série" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">—</SelectItem>
                        {grades.map((g) => (
                          <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button type="button" variant="outline" className="w-[150px] shrink-0 justify-start truncate text-xs">
                          {row.matrizIds.length === 0
                            ? "Matrizes"
                            : matrizes
                                .filter((item) => row.matrizIds.includes(item.id))
                                .map((item) => item.name)
                                .join(", ")}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-56 p-2" align="start">
                        <div className="max-h-48 space-y-2 overflow-y-auto">
                          {matrizes.map((item) => (
                            <label key={item.id} className="flex items-center gap-2 text-sm">
                              <Checkbox
                                checked={row.matrizIds.includes(item.id)}
                                onCheckedChange={(checked) =>
                                  updateRow(
                                    row.id,
                                    "matrizIds",
                                    checked === true
                                      ? Array.from(new Set([...row.matrizIds, item.id]))
                                      : row.matrizIds.filter((id) => id !== item.id)
                                  )
                                }
                              />
                              <span>{item.name}</span>
                            </label>
                          ))}
                        </div>
                      </PopoverContent>
                    </Popover>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="shrink-0 h-9 w-9 text-muted-foreground hover:text-destructive"
                      onClick={() => removeRow(row.id)}
                      disabled={rows.length === 1}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            {batchErrors.length > 0 && (
              <div className="p-3 rounded-md bg-destructive/10 border border-destructive/20">
                <p className="text-sm font-medium text-destructive mb-1">Erros:</p>
                <ul className="text-xs text-muted-foreground space-y-0.5">
                  {batchErrors.map((item, i) => (
                    <li key={i}>
                      {item.row ? `Linha ${item.row}` : `Item ${(item.index ?? i) + 1}`}: {item.error}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {batchWarnings.length > 0 && (
              <div className="p-3 rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                <p className="text-sm font-medium text-amber-800 dark:text-amber-300 mb-1">Avisos:</p>
                <ul className="text-xs text-muted-foreground space-y-0.5">
                  {batchWarnings.map((item, i) => (
                    <li key={i}>
                      Linha {item.row}: {item.warning}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {error && (
              <p className="text-sm text-destructive">{error}</p>
            )}
          </div>

          <DialogFooter className="p-4 border-t shrink-0">
            <Button type="button" variant="outline" onClick={() => handleClose(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? "Salvando..." : "Adicionar em lote"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default AddSkillsBatchModal;
