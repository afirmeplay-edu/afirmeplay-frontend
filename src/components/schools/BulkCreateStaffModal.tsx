import { useEffect, useMemo, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/context/authContext";
import { api } from "@/lib/api";
import { teacherIdFromCreateResponse } from "@/lib/teacher-create-response";
import {
  BULK_STAFF_ROLE_LABELS,
  BULK_STAFF_ROLE_OPTIONS,
  buildInitialPassword,
  downloadNamesCsvTemplate,
  downloadNamesExcelTemplate,
  downloadStaffCredentialsCsv,
  downloadStaffCredentialsExcel,
  extractApiErrorMessage,
  extractNamesFromSpreadsheet,
  getTodayIsoDate,
  normalizePersonName,
  parseBulkNamesInput,
  resolveUniqueBatchEmail,
  type BulkStaffRole,
  type StaffCredentialExportRow,
} from "@/lib/bulkStaffUtils";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Loader2,
  School,
  Upload,
  Users,
} from "lucide-react";

export interface ExistingMunicipioUserSummary {
  id: string;
  name: string;
  email: string;
  role: string;
}

interface SchoolOption {
  id: string;
  name: string;
}

type ModalStep = 1 | 2 | 3 | 4;

interface PreviewRow {
  rowKey: string;
  nome: string;
  normalizedName: string;
  email: string;
  isDuplicateInCity: boolean;
  existingCityMatches: string[];
  isDuplicateInList: boolean;
  selected: boolean;
}

type ExecutionStatus = "pending" | "processing" | "success" | "partial" | "error";

interface ExecutionRow {
  rowKey: string;
  nome: string;
  email: string;
  senha: string;
  status: ExecutionStatus;
  error?: string;
}

interface BulkCreateStaffModalProps {
  isOpen: boolean;
  onClose: () => void;
  cityId: string;
  cityName?: string;
  existingUsers: ExistingMunicipioUserSummary[];
  onSuccess: () => void;
}

export function BulkCreateStaffModal({
  isOpen,
  onClose,
  cityId,
  cityName,
  existingUsers,
  onSuccess,
}: BulkCreateStaffModalProps) {
  const { user: authUser } = useAuth();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<ModalStep>(1);
  const [selectedRole, setSelectedRole] = useState<BulkStaffRole | "">("");
  const [selectedSchoolId, setSelectedSchoolId] = useState<string>("");
  const [schools, setSchools] = useState<SchoolOption[]>([]);
  const [isLoadingSchools, setIsLoadingSchools] = useState(false);

  const [namesInput, setNamesInput] = useState("");
  const [isPreparingPreview, setIsPreparingPreview] = useState(false);
  const [previewProgress, setPreviewProgress] = useState({ current: 0, total: 0 });
  const [previewRows, setPreviewRows] = useState<PreviewRow[]>([]);

  const [isProcessing, setIsProcessing] = useState(false);
  const [processProgress, setProcessProgress] = useState({ current: 0, total: 0 });
  const [executionRows, setExecutionRows] = useState<ExecutionRow[]>([]);
  const [finishedProcessing, setFinishedProcessing] = useState(false);

  const authRole = String(authUser?.role || "").toLowerCase();
  const isAdmin = authRole === "admin";
  const canSetCity = authRole === "admin" || authRole === "tecadm";

  const selectedRoleConfig = useMemo(
    () => BULK_STAFF_ROLE_OPTIONS.find((opt) => opt.value === selectedRole) ?? null,
    [selectedRole]
  );
  const requiresSchool = selectedRoleConfig?.requiresSchool ?? false;

  const selectedSchool = useMemo(
    () => schools.find((s) => s.id === selectedSchoolId) ?? null,
    [schools, selectedSchoolId]
  );

  // Mapa de nomes já existentes no município (normalizados sem acento / lowercase)
  const existingUsersByNormalizedName = useMemo(() => {
    const map = new Map<string, ExistingMunicipioUserSummary[]>();
    for (const u of existingUsers) {
      const norm = normalizePersonName(u.name || "");
      if (!norm) continue;
      const arr = map.get(norm) ?? [];
      arr.push(u);
      map.set(norm, arr);
    }
    return map;
  }, [existingUsers]);

  const parsedInput = useMemo(() => parseBulkNamesInput(namesInput), [namesInput]);

  // Resetar estado ao fechar
  useEffect(() => {
    if (!isOpen) {
      setStep(1);
      setSelectedRole("");
      setSelectedSchoolId("");
      setNamesInput("");
      setIsPreparingPreview(false);
      setPreviewProgress({ current: 0, total: 0 });
      setPreviewRows([]);
      setIsProcessing(false);
      setProcessProgress({ current: 0, total: 0 });
      setExecutionRows([]);
      setFinishedProcessing(false);
    }
  }, [isOpen]);

  // Carregar escolas do município ao abrir
  useEffect(() => {
    if (!isOpen || !cityId) return;
    let cancelled = false;
    setIsLoadingSchools(true);
    api
      .get(`/school/city/${cityId}`, { meta: { cityId } })
      .then((res) => {
        if (cancelled) return;
        const raw = Array.isArray(res.data)
          ? res.data
          : res.data?.schools ?? res.data?.escolas ?? [];
        const list: SchoolOption[] = raw
          .map((item: { id?: string; name?: string; nome?: string }) => ({
            id: String(item?.id ?? ""),
            name: String(item?.name ?? item?.nome ?? "").trim(),
          }))
          .filter((item: SchoolOption) => item.id && item.name)
          .sort((a: SchoolOption, b: SchoolOption) => a.name.localeCompare(b.name, "pt-BR"));
        setSchools(list);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error("Erro ao carregar escolas do município:", err);
        setSchools([]);
        toast({
          title: "Erro ao carregar escolas",
          description: extractApiErrorMessage(err, "Não foi possível listar as escolas do município."),
          variant: "destructive",
        });
      })
      .finally(() => {
        if (!cancelled) setIsLoadingSchools(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, cityId, toast]);

  // Limpar escola selecionada ao trocar para perfil que não usa escola
  useEffect(() => {
    if (!requiresSchool && selectedSchoolId) {
      setSelectedSchoolId("");
    }
  }, [requiresSchool, selectedSchoolId]);

  const handleSpreadsheetUpload = async (file: File) => {
    try {
      const names = await extractNamesFromSpreadsheet(file);
      setNamesInput((prev) => {
        const trimmed = prev.trim();
        return trimmed ? `${trimmed}\n${names.join("\n")}` : names.join("\n");
      });
      toast({
        title: "Planilha importada",
        description: `${names.length} nome(s) adicionado(s) à lista.`,
      });
    } catch (err) {
      toast({
        title: "Erro ao ler planilha",
        description: extractApiErrorMessage(err, "Verifique se o arquivo possui a coluna 'nome'."),
        variant: "destructive",
      });
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleGoToStep2 = () => {
    if (!selectedRole) {
      toast({
        title: "Selecione um perfil",
        description: "Escolha o perfil dos usuários que serão cadastrados neste lote.",
        variant: "destructive",
      });
      return;
    }
    if (requiresSchool && !selectedSchoolId) {
      toast({
        title: "Selecione uma escola",
        description: `Para o perfil ${BULK_STAFF_ROLE_LABELS[selectedRole]}, é obrigatório selecionar a escola.`,
        variant: "destructive",
      });
      return;
    }
    setStep(2);
  };

  const handleGoToPreview = async () => {
    if (parsedInput.validEntries.length === 0) {
      toast({
        title: "Nenhum nome válido",
        description: "Informe pelo menos um nome com no mínimo 3 caracteres (um por linha).",
        variant: "destructive",
      });
      return;
    }

    setIsPreparingPreview(true);
    setPreviewProgress({ current: 0, total: parsedInput.validEntries.length });

    const usedEmails = new Set<string>();
    const rows: PreviewRow[] = [];

    for (let i = 0; i < parsedInput.validEntries.length; i += 1) {
      const entry = parsedInput.validEntries[i];
      let predictedEmail = "";
      try {
        predictedEmail = await resolveUniqueBatchEmail(entry.rawName, usedEmails);
      } catch {
        predictedEmail = "";
      }

      const cityMatches = existingUsersByNormalizedName.get(entry.normalized) ?? [];
      const isDuplicateInCity = cityMatches.length > 0;
      rows.push({
        rowKey: `${i}-${entry.normalized}`,
        nome: entry.rawName,
        normalizedName: entry.normalized,
        email: predictedEmail,
        isDuplicateInCity,
        existingCityMatches: cityMatches.map((m) => `${m.name} (${m.email})`),
        isDuplicateInList: entry.isDuplicateInList,
        selected: !(isDuplicateInCity || entry.isDuplicateInList),
      });

      setPreviewProgress({ current: i + 1, total: parsedInput.validEntries.length });
    }

    setPreviewRows(rows);
    setIsPreparingPreview(false);
    setStep(3);
  };

  const selectedPreviewRows = useMemo(
    () => previewRows.filter((r) => r.selected),
    [previewRows]
  );

  const duplicateInCityCount = useMemo(
    () => previewRows.filter((r) => r.isDuplicateInCity).length,
    [previewRows]
  );

  const toggleRowSelection = (rowKey: string, checked: boolean) => {
    setPreviewRows((prev) =>
      prev.map((row) => (row.rowKey === rowKey ? { ...row, selected: checked } : row))
    );
  };

  const toggleAllRows = (checked: boolean) => {
    setPreviewRows((prev) => prev.map((row) => ({ ...row, selected: checked })));
  };

  const checkPossibleDuplicates = () => {
    setPreviewRows((prev) =>
      prev.map((row) =>
        row.isDuplicateInCity || row.isDuplicateInList ? { ...row, selected: true } : row
      )
    );
  };

  const handleConfirmBatch = async () => {
    if (!selectedRole) return;
    if (selectedPreviewRows.length === 0) {
      toast({
        title: "Nenhuma linha selecionada",
        description: "Marque ao menos um usuário para cadastrar.",
        variant: "destructive",
      });
      return;
    }

    const initialExecution: ExecutionRow[] = selectedPreviewRows.map((row) => ({
      rowKey: row.rowKey,
      nome: row.nome,
      email: row.email,
      senha: buildInitialPassword(row.nome),
      status: "pending",
    }));

    setExecutionRows(initialExecution);
    setProcessProgress({ current: 0, total: initialExecution.length });
    setFinishedProcessing(false);
    setIsProcessing(true);
    setStep(4);

    const today = getTodayIsoDate();
    const requestConfig = { meta: { cityId } };
    const usedEmails = new Set<string>();
    let successCount = 0;
    let partialCount = 0;
    let errorCount = 0;

    for (let i = 0; i < initialExecution.length; i += 1) {
      const currentRow = initialExecution[i];

      setExecutionRows((prev) =>
        prev.map((item, idx) => (idx === i ? { ...item, status: "processing" } : item))
      );

      let resolvedEmail = currentRow.email;
      const senha = buildInitialPassword(currentRow.nome);
      let partialLinkError: string | null = null;

      try {
        // Recheca disponibilidade no momento do envio para evitar colisão em tempo real
        resolvedEmail = await resolveUniqueBatchEmail(currentRow.nome, usedEmails);

        if (selectedRole === "professor") {
          const payload: Record<string, unknown> = {
            nome: currentRow.nome,
            email: resolvedEmail,
            senha,
            birth_date: today,
            escolas_ids: [selectedSchoolId],
          };
          if (canSetCity) {
            payload.city_id = cityId;
          }
          const response = await api.post("/teacher", payload, requestConfig);
          const teacherId = teacherIdFromCreateResponse(response.data);
          if (!teacherId) {
            throw new Error("Professor criado sem ID retornado pela API.");
          }
        } else if (selectedRole === "coordenador" || selectedRole === "diretor") {
          const payload: Record<string, unknown> = {
            name: currentRow.nome,
            email: resolvedEmail,
            password: senha,
            role: selectedRole,
            birth_date: today,
          };
          if (isAdmin) {
            payload.city_id = cityId;
          }
          const createResp = await api.post("/managers", payload, requestConfig);
          const userId = String(createResp.data?.user?.id || "").trim();
          if (!userId) {
            partialLinkError =
              "Usuário criado, mas não foi possível obter o ID para vincular à escola.";
          } else {
            try {
              await api.post(
                "/managers/link-to-school",
                { user_id: userId, school_id: selectedSchoolId },
                requestConfig
              );
            } catch (linkErr) {
              partialLinkError = extractApiErrorMessage(
                linkErr,
                "Falha ao vincular à escola."
              );
            }
          }
        } else if (selectedRole === "tecadm") {
          const payload: Record<string, string | null> = {
            name: currentRow.nome,
            email: resolvedEmail,
            password: senha,
            role: "tecadm",
            registration: null,
          };
          if (isAdmin) {
            payload.city_id = cityId;
          }
          await api.post("/managers", payload, requestConfig);
        } else if (selectedRole === "aplicador") {
          const createResp = await api.post(
            "/users",
            {
              name: currentRow.nome,
              email: resolvedEmail,
              password: senha,
              role: "aplicador",
              city_id: cityId,
            },
            requestConfig
          );
          // POST /users retorna 200 com message: "User already exists" se o e-mail já existir
          if (createResp.status === 200 && createResp.data?.message === "User already exists") {
            throw new Error(`E-mail ${resolvedEmail} já existe no sistema.`);
          }
        }

        if (partialLinkError) {
          partialCount += 1;
          setExecutionRows((prev) =>
            prev.map((item, idx) =>
              idx === i
                ? {
                    ...item,
                    email: resolvedEmail,
                    senha,
                    status: "partial",
                    error: partialLinkError ?? undefined,
                  }
                : item
            )
          );
        } else {
          successCount += 1;
          setExecutionRows((prev) =>
            prev.map((item, idx) =>
              idx === i
                ? { ...item, email: resolvedEmail, senha, status: "success", error: undefined }
                : item
            )
          );
        }
      } catch (err) {
        errorCount += 1;
        const msg = extractApiErrorMessage(err, "Erro ao cadastrar usuário.");
        setExecutionRows((prev) =>
          prev.map((item, idx) =>
            idx === i
              ? { ...item, email: resolvedEmail, senha, status: "error", error: msg }
              : item
          )
        );
      }

      setProcessProgress({ current: i + 1, total: initialExecution.length });
    }

    setIsProcessing(false);
    setFinishedProcessing(true);

    const totalCreated = successCount + partialCount;
    const partialSuffix =
      partialCount > 0 ? ` (${partialCount} sem vínculo de escola)` : "";
    toast({
      title: totalCreated > 0 ? "Lote concluído" : "Lote concluído com erros",
      description: `${totalCreated} criado(s)${partialSuffix} e ${errorCount} erro(s) de ${initialExecution.length} linha(s).`,
      variant: totalCreated > 0 ? "default" : "destructive",
    });
  };

  const createdRows = useMemo(
    () => executionRows.filter((r) => r.status === "success" || r.status === "partial"),
    [executionRows]
  );
  const partialRows = useMemo(
    () => executionRows.filter((r) => r.status === "partial"),
    [executionRows]
  );
  const failedRows = useMemo(
    () => executionRows.filter((r) => r.status === "error"),
    [executionRows]
  );

  const exportRows = useMemo<StaffCredentialExportRow[]>(() => {
    const roleLabel = selectedRole ? BULK_STAFF_ROLE_LABELS[selectedRole] : "";
    const schoolLabel = requiresSchool ? selectedSchool?.name || "" : "Município";
    return createdRows.map((row) => ({
      nome: row.nome,
      perfil: roleLabel,
      escola: row.status === "partial" ? "" : schoolLabel,
      email: row.email,
      senha: row.senha,
      observacao:
        row.status === "partial"
          ? "sem vínculo com a escola — vincular manualmente"
          : "",
    }));
  }, [createdRows, selectedRole, requiresSchool, selectedSchool]);

  const handleClose = () => {
    if (isProcessing || isPreparingPreview) {
      toast({
        title: "Processamento em andamento",
        description: "Aguarde finalizar para evitar inconsistências.",
        variant: "destructive",
      });
      return;
    }
    const hadSuccess = createdRows.length > 0;
    onClose();
    if (hadSuccess) {
      onSuccess();
    }
  };

  const processPercent =
    processProgress.total > 0
      ? Math.round((processProgress.current / processProgress.total) * 100)
      : 0;

  const previewPercent =
    previewProgress.total > 0
      ? Math.round((previewProgress.current / previewProgress.total) * 100)
      : 0;

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) handleClose();
      }}
    >
      <DialogContent className="w-[95vw] max-w-4xl max-h-[92vh] overflow-hidden p-0 flex flex-col">
        <DialogHeader className="px-6 py-4 border-b bg-gradient-to-r from-orange-50 to-amber-50 dark:from-orange-950/40 dark:to-amber-950/30">
          <DialogTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-orange-600" />
            Cadastrar profissionais em lote
          </DialogTitle>
          <DialogDescription>
            {cityName ? `Município: ${cityName}. ` : ""}
            Cadastre múltiplos usuários de um mesmo perfil com geração automática de e-mail e senha inicial.
          </DialogDescription>
        </DialogHeader>

        {/* Indicador de passos */}
        <div className="px-6 py-3 border-b bg-muted/30 flex flex-wrap items-center gap-2 text-xs">
          {[
            { num: 1, label: "1. Perfil e escola" },
            { num: 2, label: "2. Nomes" },
            { num: 3, label: "3. Pré-visualização" },
            { num: 4, label: "4. Processamento" },
          ].map((item) => (
            <Badge
              key={item.num}
              variant={step === item.num ? "default" : step > item.num ? "secondary" : "outline"}
              className="font-normal"
            >
              {item.label}
            </Badge>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* PASSO 1: PERFIL E ESCOLA */}
          {step === 1 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Escolha o perfil do lote</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="bulk-staff-role">Perfil (um perfil por lote) *</Label>
                  <Select
                    value={selectedRole}
                    onValueChange={(value) => setSelectedRole(value as BulkStaffRole)}
                  >
                    <SelectTrigger id="bulk-staff-role">
                      <SelectValue placeholder="Selecione o perfil" />
                    </SelectTrigger>
                    <SelectContent>
                      {BULK_STAFF_ROLE_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {selectedRoleConfig && (
                    <p className="text-xs text-muted-foreground">
                      {selectedRoleConfig.description}
                    </p>
                  )}
                </div>

                {requiresSchool && (
                  <div className="space-y-2 pt-2 border-t">
                    <Label htmlFor="bulk-staff-school" className="flex items-center gap-1.5">
                      <School className="h-4 w-4 text-muted-foreground" />
                      Escola do município *
                    </Label>
                    {isLoadingSchools ? (
                      <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Carregando escolas do município...
                      </div>
                    ) : schools.length === 0 ? (
                      <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive flex items-center gap-2">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        Nenhuma escola encontrada neste município. Cadastre uma escola antes de subir este perfil.
                      </div>
                    ) : (
                      <Select value={selectedSchoolId} onValueChange={setSelectedSchoolId}>
                        <SelectTrigger id="bulk-staff-school">
                          <SelectValue placeholder="Selecione a escola" />
                        </SelectTrigger>
                        <SelectContent>
                          {schools.map((school) => (
                            <SelectItem key={school.id} value={school.id}>
                              {school.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                )}

                {selectedRole && !requiresSchool && (
                  <div className="rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground flex items-center gap-2">
                    <Building className="h-4 w-4 shrink-0" />
                    Este perfil é vinculado apenas ao município (não requer escola).
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* PASSO 2: NOMES (TEXTAREA + PLANILHA) */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Badge variant="secondary">
                  Perfil: {selectedRole ? BULK_STAFF_ROLE_LABELS[selectedRole] : ""}
                </Badge>
                {requiresSchool && selectedSchool && (
                  <Badge variant="outline">Escola: {selectedSchool.name}</Badge>
                )}
              </div>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Importar planilha (opcional)</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-xs text-muted-foreground">
                    Envie um arquivo <strong>.xlsx</strong>, <strong>.xls</strong> ou{" "}
                    <strong>.csv</strong> contendo a coluna <code>nome</code>. Os nomes serão
                    carregados na lista abaixo para revisão.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleSpreadsheetUpload(file);
                      }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isPreparingPreview}
                    >
                      <Upload className="h-4 w-4 mr-2" />
                      Importar .xlsx / .csv
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => void downloadNamesExcelTemplate()}
                    >
                      <FileSpreadsheet className="h-4 w-4 mr-2" />
                      Modelo .xlsx
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={downloadNamesCsvTemplate}
                    >
                      <FileText className="h-4 w-4 mr-2" />
                      Modelo .csv
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Lista de nomes</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <Label htmlFor="bulk-staff-names">
                    Informe um nome por linha (mínimo 3 caracteres)
                  </Label>
                  <Textarea
                    id="bulk-staff-names"
                    value={namesInput}
                    onChange={(e) => setNamesInput(e.target.value)}
                    placeholder={"Maria Silva\nJoão Pereira\nAna Souza"}
                    className="min-h-[190px]"
                    disabled={isPreparingPreview}
                  />

                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <span className="text-muted-foreground">
                      <strong>{parsedInput.validEntries.length}</strong> nome(s) válido(s)
                    </span>
                    {parsedInput.shortEntries.length > 0 && (
                      <Badge variant="destructive" className="font-normal">
                        {parsedInput.shortEntries.length} linha(s) ignorada(s) (&lt; 3 caracteres)
                      </Badge>
                    )}
                    {parsedInput.duplicateInListCount > 0 && (
                      <Badge
                        variant="outline"
                        className="border-amber-500 text-amber-700 dark:text-amber-400 font-normal"
                      >
                        <AlertTriangle className="h-3.5 w-3.5 mr-1" />
                        {parsedInput.duplicateInListCount} nome(s) repetido(s) na lista
                      </Badge>
                    )}
                  </div>

                  {isPreparingPreview && (
                    <div className="space-y-1.5 pt-2">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span className="flex items-center gap-1.5">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Verificando e-mails disponíveis...
                        </span>
                        <span>
                          {previewProgress.current} / {previewProgress.total} ({previewPercent}%)
                        </span>
                      </div>
                      <Progress value={previewPercent} />
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {/* PASSO 3: PRÉ-VISUALIZAÇÃO */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <Badge variant="secondary">
                    Perfil: {selectedRole ? BULK_STAFF_ROLE_LABELS[selectedRole] : ""}
                  </Badge>
                  {requiresSchool && selectedSchool && (
                    <Badge variant="outline">Escola: {selectedSchool.name}</Badge>
                  )}
                  <span className="text-muted-foreground">
                    <strong>{selectedPreviewRows.length}</strong> de {previewRows.length}{" "}
                    selecionado(s)
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(duplicateInCityCount > 0 ||
                    previewRows.some((r) => r.isDuplicateInList)) && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={checkPossibleDuplicates}
                    >
                      Marcar possíveis duplicados
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      toggleAllRows(selectedPreviewRows.length < previewRows.length)
                    }
                  >
                    {selectedPreviewRows.length < previewRows.length
                      ? "Selecionar todos"
                      : "Desmarcar todos"}
                  </Button>
                </div>
              </div>

              {duplicateInCityCount > 0 && (
                <div className="rounded-md border border-amber-400/60 bg-amber-50 dark:bg-amber-950/30 p-3 text-sm text-amber-800 dark:text-amber-200 flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    Encontramos <strong>{duplicateInCityCount}</strong> nome(s) que já existem neste
                    município. Eles vêm desmarcados por padrão — marque apenas se forem homônimos.
                  </span>
                </div>
              )}

              <div className="rounded-md border max-h-[380px] overflow-y-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10">
                        <Checkbox
                          checked={
                            previewRows.length > 0 &&
                            selectedPreviewRows.length === previewRows.length
                          }
                          onCheckedChange={(checked) => toggleAllRows(Boolean(checked))}
                          aria-label="Selecionar todos"
                        />
                      </TableHead>
                      <TableHead>Nome</TableHead>
                      <TableHead>E-mail previsto</TableHead>
                      <TableHead>Situação</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {previewRows.map((row) => (
                      <TableRow
                        key={row.rowKey}
                        className={!row.selected ? "opacity-50" : undefined}
                      >
                        <TableCell>
                          <Checkbox
                            checked={row.selected}
                            onCheckedChange={(checked) =>
                              toggleRowSelection(row.rowKey, Boolean(checked))
                            }
                            aria-label={`Selecionar ${row.nome}`}
                          />
                        </TableCell>
                        <TableCell className="font-medium">{row.nome}</TableCell>
                        <TableCell className="text-xs font-mono text-muted-foreground">
                          {row.email || "—"}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1.5">
                            {row.isDuplicateInCity && (
                              <Badge
                                variant="outline"
                                className="border-amber-500 text-amber-700 dark:text-amber-300 font-normal"
                                title={row.existingCityMatches.join(", ")}
                              >
                                Possível duplicado
                              </Badge>
                            )}
                            {row.isDuplicateInList && (
                              <Badge
                                variant="outline"
                                className="border-orange-500 text-orange-700 dark:text-orange-300 font-normal"
                              >
                                Repetido na lista
                              </Badge>
                            )}
                            {!row.isDuplicateInCity && !row.isDuplicateInList && (
                              <Badge
                                variant="secondary"
                                className="text-emerald-700 dark:text-emerald-300 font-normal"
                              >
                                Pronto
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          {/* PASSO 4: PROCESSAMENTO E RESULTADO */}
          {step === 4 && (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium flex items-center gap-2">
                    {isProcessing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin text-orange-600" />
                        Cadastrando usuários em sequência...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        Processamento finalizado
                      </>
                    )}
                  </span>
                  <span className="text-muted-foreground">
                    {processProgress.current} / {processProgress.total} ({processPercent}%)
                  </span>
                </div>
                <Progress value={processPercent} />
              </div>

              {finishedProcessing && (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    <Card>
                      <CardContent className="p-3 text-center">
                        <p className="text-xs text-muted-foreground">Total</p>
                        <p className="text-2xl font-bold">{executionRows.length}</p>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardContent className="p-3 text-center">
                        <p className="text-xs text-muted-foreground">Criados</p>
                        <p className="text-2xl font-bold text-emerald-600">{createdRows.length}</p>
                        {partialRows.length > 0 && (
                          <p className="text-xs font-medium text-amber-600 dark:text-amber-400 mt-0.5">
                            {partialRows.length} sem vínculo de escola
                          </p>
                        )}
                      </CardContent>
                    </Card>
                    <Card>
                      <CardContent className="p-3 text-center">
                        <p className="text-xs text-muted-foreground">Erros</p>
                        <p className="text-2xl font-bold text-destructive">{failedRows.length}</p>
                      </CardContent>
                    </Card>
                  </div>

                  {createdRows.length > 0 && (
                    <div className="rounded-md border border-amber-400/70 bg-amber-50 dark:bg-amber-950/30 p-3 space-y-3">
                      <div className="flex items-start gap-2 text-sm text-amber-900 dark:text-amber-200">
                        <KeyRound className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>
                          <strong>Atenção:</strong> as senhas iniciais só aparecem agora. Baixe a
                          planilha de credenciais antes de fechar este modal.
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => void downloadStaffCredentialsExcel(exportRows)}
                        >
                          <Download className="h-4 w-4 mr-2" />
                          Baixar credenciais (.xlsx)
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => downloadStaffCredentialsCsv(exportRows)}
                        >
                          <Download className="h-4 w-4 mr-2" />
                          Baixar credenciais (.csv)
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}

              <div className="rounded-md border max-h-[320px] overflow-y-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nome</TableHead>
                      <TableHead>E-mail</TableHead>
                      <TableHead>Senha inicial</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {executionRows.map((row) => (
                      <TableRow key={row.rowKey}>
                        <TableCell className="font-medium">{row.nome}</TableCell>
                        <TableCell className="text-xs font-mono">{row.email}</TableCell>
                        <TableCell className="text-xs font-mono">
                          {row.status === "success" || row.status === "partial" ? row.senha : "—"}
                        </TableCell>
                        <TableCell>
                          {row.status === "pending" && (
                            <Badge variant="outline" className="font-normal">
                              Aguardando
                            </Badge>
                          )}
                          {row.status === "processing" && (
                            <Badge variant="secondary" className="font-normal gap-1">
                              <Loader2 className="h-3 w-3 animate-spin" />
                              Cadastrando
                            </Badge>
                          )}
                          {row.status === "success" && (
                            <Badge className="bg-emerald-600 hover:bg-emerald-600 font-normal gap-1">
                              <CheckCircle2 className="h-3 w-3" />
                              Criado
                            </Badge>
                          )}
                          {row.status === "partial" && (
                            <div className="space-y-1">
                              <Badge
                                variant="outline"
                                className="border-amber-500 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 font-normal gap-1"
                              >
                                <AlertTriangle className="h-3 w-3" />
                                Criado sem escola
                              </Badge>
                              {row.error && (
                                <p className="text-xs text-amber-700 dark:text-amber-300 max-w-[260px] break-words">
                                  {row.error}
                                </p>
                              )}
                            </div>
                          )}
                          {row.status === "error" && (
                            <div className="space-y-1">
                              <Badge variant="destructive" className="font-normal gap-1">
                                <AlertCircle className="h-3 w-3" />
                                Erro
                              </Badge>
                              {row.error && (
                                <p className="text-xs text-destructive max-w-[260px] break-words">
                                  {row.error}
                                </p>
                              )}
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </div>

        {/* Rodapé de navegação */}
        <div className="px-6 py-4 border-t bg-muted/20 flex items-center justify-between gap-2">
          <div>
            {step === 2 && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep(1)}
                disabled={isPreparingPreview}
              >
                <ArrowLeft className="h-4 w-4 mr-2" />
                Voltar
              </Button>
            )}
            {step === 3 && (
              <Button type="button" variant="outline" onClick={() => setStep(2)}>
                <ArrowLeft className="h-4 w-4 mr-2" />
                Voltar
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {step < 4 && (
              <Button
                type="button"
                variant="ghost"
                onClick={handleClose}
                disabled={isPreparingPreview}
              >
                Cancelar
              </Button>
            )}

            {step === 1 && (
              <Button
                type="button"
                onClick={handleGoToStep2}
                disabled={!selectedRole || (requiresSchool && (!selectedSchoolId || isLoadingSchools))}
              >
                Avançar
                <ArrowRight className="h-4 w-4 ml-2" />
              </Button>
            )}

            {step === 2 && (
              <Button
                type="button"
                onClick={() => void handleGoToPreview()}
                disabled={parsedInput.validEntries.length === 0 || isPreparingPreview}
              >
                {isPreparingPreview ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Preparando...
                  </>
                ) : (
                  <>
                    Pré-visualizar ({parsedInput.validEntries.length})
                    <ArrowRight className="h-4 w-4 ml-2" />
                  </>
                )}
              </Button>
            )}

            {step === 3 && (
              <Button
                type="button"
                onClick={() => void handleConfirmBatch()}
                disabled={selectedPreviewRows.length === 0}
              >
                Confirmar e cadastrar ({selectedPreviewRows.length})
              </Button>
            )}

            {step === 4 && (
              <Button type="button" onClick={handleClose} disabled={isProcessing}>
                {isProcessing ? "Aguarde..." : "Fechar"}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
