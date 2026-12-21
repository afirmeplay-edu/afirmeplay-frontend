import React, { useState, useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Trophy, Plus, Search, Loader2, Medal, Eye, Edit, Play, CalendarDays, Clock, BarChart3, Users, Trash2, Filter, X, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { OlimpiadasApiService } from '@/services/olimpiadasApi';
import { api } from '@/lib/api';
import { OlimpiadaCardData, OlimpiadaStatus } from '@/types/olimpiada-types';
import { OlimpiadaCard } from '@/components/olimpiadas/OlimpiadaCard';
import { CreateOlimpiadaModal } from '@/components/olimpiadas/CreateOlimpiadaModal';
import { OlimpiadaResultsModal } from '@/components/olimpiadas/OlimpiadaResultsModal';
import { useNavigate } from 'react-router-dom';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { convertDateTimeLocalToISO } from '@/utils/date';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { EvaluationResultsApiService } from '@/services/evaluation/evaluationResultsApi';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { currentSchoolYear, schoolYearOptions } from '@/lib/applicationCycle';
import { ApplicationCycleApiService } from '@/services/applicationCycleApi';

export default function Olimpiadas() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [olimpiadas, setOlimpiadas] = useState<OlimpiadaCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<OlimpiadaStatus | 'all'>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'week' | 'month' | 'past'>('all');
  const [sortBy, setSortBy] = useState<'title' | 'date' | 'participants' | 'status'>('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [showFilters, setShowFilters] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showResultsModal, setShowResultsModal] = useState(false);
  const [selectedOlimpiadaId, setSelectedOlimpiadaId] = useState<string | null>(null);
  const [showApplyDialog, setShowApplyDialog] = useState(false);
  const [applyingOlimpiadaId, setApplyingOlimpiadaId] = useState<string | null>(null);
  const [applyStartDateTime, setApplyStartDateTime] = useState('');
  const [applyEndDateTime, setApplyEndDateTime] = useState('');
  const [applyYear, setApplyYear] = useState(() => currentSchoolYear());
  const [existingOlympicCycles, setExistingOlympicCycles] = useState<Array<{ year: number }>>([]);
  const [applyingOlimpiada, setApplyingOlimpiada] = useState<OlimpiadaCardData | null>(null);
  const [isApplying, setIsApplying] = useState(false);
  const [showAllResultsModal, setShowAllResultsModal] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [olimpiadaToDelete, setOlimpiadaToDelete] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [removingStudentId, setRemovingStudentId] = useState<string | null>(null);
  const [studentNamesMap, setStudentNamesMap] = useState<Record<string, string>>({});

  useEffect(() => {
    loadOlimpiadas();
  }, []);

  const loadOlimpiadas = async () => {
    setLoading(true);
    try {
      const response = await OlimpiadasApiService.getOlimpiadas();
      // Garantir que response.data seja um array
      const olimpiadasArray = Array.isArray(response.data) ? response.data : [];
      
      // Mapear dados das olimpíadas e buscar informações das turmas para filtros
      let olimpiadasData = await Promise.all(
        olimpiadasArray.map(async (olimpiada: any) => {
          // ✅ LOG: Verificar o que está vindo do backend na lista
          if (olimpiada.selected_students) {
            console.log('📋 [Olimpiadas] Olimpíada na lista com selected_students:', {
              id: olimpiada.id,
              title: olimpiada.title,
              selected_students_count: Array.isArray(olimpiada.selected_students) ? olimpiada.selected_students.length : 'não é array',
              selected_students: olimpiada.selected_students,
              classes: olimpiada.classes
            });
          }
          
          // Tentar obter dados do backend primeiro
          let totalStudents = olimpiada.total_students || 
                             olimpiada.total_alunos || 
                             olimpiada.totalStudents || 
                             0;
          const completedStudents = olimpiada.completed_students ||
            olimpiada.alunos_participantes ||
            olimpiada.completedStudents ||
            0;

          // ✅ IMPORTANTE: Garantir que selected_students seja um array de strings
          let selectedStudents: string[] = [];
          if (olimpiada.selected_students) {
            if (Array.isArray(olimpiada.selected_students)) {
              selectedStudents = olimpiada.selected_students.map((id: any) => String(id));
            } else {
              console.warn('⚠️ [Olimpiadas] selected_students não é array:', olimpiada.selected_students);
            }
          }

          // Modo individual: total exibido no card = quantidade de alunos selecionados (evita 0/4)
          if (selectedStudents.length > 0) {
            totalStudents = selectedStudents.length;
          }

          const appInfo = olimpiada.application_info || {};
          const startDateTime = olimpiada.startDateTime || olimpiada.time_limit || appInfo.application;
          const endDateTime = olimpiada.endDateTime || olimpiada.end_time || appInfo.expiration;

          const gradeName = olimpiada.grade?.name ?? olimpiada.serie;
          return {
            id: olimpiada.id,
            title: olimpiada.title,
            description: olimpiada.description,
            status: getStatus(olimpiada),
            startDateTime,
            endDateTime,
            totalStudents,
            completedStudents,
            subjects: olimpiada.subjects || olimpiada.subjects_info || [],
            created_at: olimpiada.created_at || olimpiada.createdAt,
            classes: olimpiada.classes || [],
            schools: olimpiada.schools || [],
            municipalities: olimpiada.municipalities || [],
            selected_students: selectedStudents, // ✅ Alunos individuais selecionados (garantido como array)
            // ✅ Necessário para o recálculo do status após enriquecimento (turmas não têm selected_students)
            applied_classes: olimpiada.applied_classes || [],
            is_applied: olimpiada.is_applied,
            is_active: olimpiada.is_active,
            serie: gradeName && String(gradeName).trim() ? String(gradeName).trim() : null,
            series: olimpiada.series ?? (gradeName ? [String(gradeName)] : undefined),
          };
        })
      );

      // ✅ Enriquecer lista com alunos aplicados individualmente (GET /test/{id}/applied-students + fallbacks)
      // O backend pode não retornar selected_students na listagem, então buscamos aqui para corrigir total/alunos no card.
      olimpiadasData = await Promise.all(
        olimpiadasData.map(async (item) => {
          try {
            const individualIds = await OlimpiadasApiService.getIndividualAppliedStudents(item.id);
            if (Array.isArray(individualIds) && individualIds.length > 0) {
              let completedStudents = item.completedStudents ?? 0;
              try {
                const results = await OlimpiadasApiService.getOlimpiadaResults(item.id);
                completedStudents = results.completedStudents ?? completedStudents;
              } catch (_) {
                // Relatório pode não retornar alunos individuais; manter contagem existente
              }
              return {
                ...item,
                selected_students: individualIds.map((id) => String(id)),
                totalStudents: individualIds.length,
                completedStudents,
              };
            }
          } catch (err) {
            // Silenciar: endpoint pode ser opcional e já possui fallbacks internos
            if (import.meta.env.DEV) {
              console.warn('[Olimpiadas] Falha ao enriquecer alunos individuais:', { id: item.id, err });
            }
          }
          return item;
        })
      );

      // ✅ Recalcular status apenas para individuais (que ganharam selected_students no enriquecimento).
      // Por turma: manter o status já calculado com os dados do backend (applied_classes, etc.).
      olimpiadasData = olimpiadasData.map((item) => {
        const hasIndividual = Array.isArray(item.selected_students) && item.selected_students.length > 0;
        return {
          ...item,
          status: hasIndividual ? getStatus(item) : item.status,
        };
      });

      setOlimpiadas(olimpiadasData);
      return olimpiadasData;
    } catch (error) {
      console.error('Erro ao carregar olimpíadas:', error);
      toast({
        title: 'Erro',
        description: 'Erro ao carregar olimpíadas',
        variant: 'destructive',
      });
      // Garantir que olimpiadas seja um array vazio em caso de erro
      setOlimpiadas([]);
      return [];
    } finally {
      setLoading(false);
    }
  };

  const getStatus = (olimpiada: any): OlimpiadaStatus => {
    // Verificar se a olimpíada foi aplicada
    const hasAppliedClasses = olimpiada.applied_classes &&
                              Array.isArray(olimpiada.applied_classes) &&
                              olimpiada.applied_classes.length > 0 &&
                              olimpiada.applied_classes.some((ac: any) => ac.class_test_id !== null || ac.status === 'applied');

    // application_info com application/expiration = já foi aplicada (backend preenche ao aplicar)
    const hasApplicationInfo = olimpiada.application_info &&
      (olimpiada.application_info.application || olimpiada.application_info.expiration);

    // selected_students vindo do enriquecimento (getIndividualAppliedStudents) = já aplicada para esses alunos
    const hasIndividualApplied =
      olimpiada.selected_students &&
      Array.isArray(olimpiada.selected_students) &&
      olimpiada.selected_students.length > 0;

    const isApplied = olimpiada.is_applied || olimpiada.is_active || hasAppliedClasses || hasApplicationInfo || hasIndividualApplied;

    // Ainda não aplicada → agendada (mostra botão Aplicar)
    if (!isApplied) {
      if (olimpiada.classes && Array.isArray(olimpiada.classes) && olimpiada.classes.length > 0) {
        return 'scheduled';
      }
      return 'scheduled';
    }

    // Já aplicada: usar datas da aplicação (application_info) para active/completed.
    // Só "agendada" se application_info.application estiver no futuro; senão ativa ou concluída.
    const now = new Date();
    const appStart = olimpiada.application_info?.application;
    const endDate = olimpiada.application_info?.expiration || olimpiada.endDateTime || olimpiada.end_time;

    if (appStart && new Date(appStart) > now) return 'scheduled';
    if (endDate && new Date(endDate) < now) return 'completed';
    return 'active';
  };

  // Extrair todas as disciplinas únicas para o filtro
  const allSubjects = useMemo(() => {
    const subjectsSet = new Set<string>();
    olimpiadas.forEach(olimpiada => {
      olimpiada.subjects?.forEach(subject => {
        subjectsSet.add(subject.id);
      });
    });
    return Array.from(subjectsSet).map(id => {
      const olimpiada = olimpiadas.find(o => o.subjects?.some(s => s.id === id));
      const subject = olimpiada?.subjects?.find(s => s.id === id);
      return { id, name: subject?.name || id };
    });
  }, [olimpiadas]);

  const filteredOlimpiadas = useMemo(() => {
    let filtered = olimpiadas;

    // Filtro de busca por texto
    if (searchTerm) {
      filtered = filtered.filter(olimpiada =>
        olimpiada.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        olimpiada.description?.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    // Filtro por status
    if (statusFilter !== 'all') {
      filtered = filtered.filter(olimpiada => olimpiada.status === statusFilter);
    }

    // Filtro por disciplina
    if (subjectFilter !== 'all') {
      filtered = filtered.filter(olimpiada =>
        olimpiada.subjects?.some(subject => subject.id === subjectFilter)
      );
    }


    // Filtro por data
    if (dateFilter !== 'all') {
      const now = new Date();
      filtered = filtered.filter(olimpiada => {
        if (!olimpiada.startDateTime) return false;
        const startDate = new Date(olimpiada.startDateTime);
        
        switch (dateFilter) {
          case 'today':
            return startDate.toDateString() === now.toDateString();
          case 'week': {
            const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
            return startDate >= weekAgo;
          }
          case 'month': {
            const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
            return startDate >= monthAgo;
          }
          case 'past':
            return startDate < now;
          default:
            return true;
        }
      });
    }

    return filtered;
  }, [olimpiadas, searchTerm, statusFilter, subjectFilter, dateFilter]);

  // Verificar se há filtros ativos
  const hasActiveFilters = 
    statusFilter !== 'all' || 
    subjectFilter !== 'all' || 
    dateFilter !== 'all' || 
    searchTerm.length > 0;

  // Ordenar olimpíadas
  const sortedOlimpiadas = useMemo(() => {
    const sorted = [...filteredOlimpiadas];
    
    sorted.sort((a, b) => {
      let comparison = 0;
      
      switch (sortBy) {
        case 'title':
          comparison = a.title.localeCompare(b.title, 'pt-BR');
          break;
        case 'date': {
          const dateA = a.startDateTime ? new Date(a.startDateTime).getTime() : 0;
          const dateB = b.startDateTime ? new Date(b.startDateTime).getTime() : 0;
          comparison = dateA - dateB;
          break;
        }
        case 'participants': {
          const participantsA = a.completedStudents || 0;
          const participantsB = b.completedStudents || 0;
          comparison = participantsA - participantsB;
          break;
        }
        case 'status': {
          const statusOrder: Record<OlimpiadaStatus, number> = {
            'active': 1,
            'scheduled': 2,
            'completed': 3,
            'draft': 4,
            'cancelled': 5,
          };
          comparison = (statusOrder[a.status] || 99) - (statusOrder[b.status] || 99);
          break;
        }
        default:
          return 0;
      }
      
      return sortOrder === 'asc' ? comparison : -comparison;
    });
    
    return sorted;
  }, [filteredOlimpiadas, sortBy, sortOrder]);

  const handleView = (id: string) => {
    navigate(`/app/olimpiada/${id}`);
  };

  const handleViewResults = (id: string) => {
    // Sempre abrir o modal: mostra lista de alunos (participantes e ausentes) mesmo quando ninguém concluiu
    setSelectedOlimpiadaId(id);
    setShowResultsModal(true);
  };

  const handleDelete = (id: string) => {
    setOlimpiadaToDelete(id);
    setShowDeleteDialog(true);
  };

  const handleConfirmDelete = async () => {
    if (!olimpiadaToDelete) {
      return;
    }

    try {
      setIsDeleting(true);
      await api.delete(`/test/${olimpiadaToDelete}`);

      toast({
        title: 'Sucesso',
        description: 'Olimpíada excluída com sucesso',
      });

      // Recarregar lista de olimpíadas
      await loadOlimpiadas();
    } catch (error: unknown) {
      const apiError = error as { 
        message?: string; 
        response?: { 
          status?: number; 
          data?: { 
            error?: string;
            details?: string;
          } 
        } 
      };
      
      console.error("❌ Erro detalhado ao excluir olimpíada:", {
        error,
        message: apiError.message,
        response: apiError.response,
        status: apiError.response?.status,
        data: apiError.response?.data
      });

      let errorMessage = 'Erro ao excluir olimpíada';

      if (apiError.response?.status === 404) {
        errorMessage = 'Olimpíada não encontrada';
      } else if (apiError.response?.status === 403) {
        errorMessage = 'Você não tem permissão para excluir esta olimpíada';
      } else if (apiError.response?.status === 401) {
        errorMessage = 'Não autorizado';
      } else if (apiError.response?.status === 500) {
        // Erro interno do servidor - pode ser problema de banco de dados
        const errorData = apiError.response?.data;
        const errorDetails = errorData?.details || '';
        const errorText = errorData?.error || '';
        
        // Verificar se é erro de tabela não existente
        if (errorDetails.includes('does not exist') || 
            errorDetails.includes('relation') || 
            errorDetails.includes('competition_results') ||
            errorText.includes('competition_results')) {
          errorMessage = 'Erro no banco de dados. Entre em contato com o suporte técnico.';
        } else if (errorData?.error) {
          errorMessage = errorData.error;
        } else {
          errorMessage = 'Erro interno do servidor. Tente novamente mais tarde.';
        }
      } else if (apiError.response?.data?.error) {
        errorMessage = apiError.response.data.error;
      } else if (apiError.message) {
        errorMessage = apiError.message;
      }

      toast({
        title: 'Erro ao excluir olimpíada',
        description: errorMessage,
        variant: 'destructive',
      });
    } finally {
      setIsDeleting(false);
      setShowDeleteDialog(false);
      setOlimpiadaToDelete(null);
    }
  };

  const handleApply = async (id: string) => {
    setApplyingOlimpiadaId(id);
    setIsApplying(false);
    
    // Buscar dados da olimpíada para preencher datas padrão
    try {
      const olimpiada = await OlimpiadasApiService.getOlimpiada(id);
      const olimpiadaCard = olimpiadas.find((o) => o.id === id);
      // Preferir selected_students do card (ex.: após criar) quando o backend ainda não persiste
      const students =
        olimpiadaCard?.selected_students?.length > 0
          ? olimpiadaCard.selected_students
          : (olimpiada.selected_students || []);
      setApplyingOlimpiada(
        olimpiadaCard ? { ...olimpiadaCard, selected_students: students } : null
      );

      // Buscar nomes dos alunos individuais se houver (relatório detalhado inclui individuais com id/nome)
      if (students.length > 0) {
        const namesMap: Record<string, string> = {};
        const normalizeId = (s: string) => s.toLowerCase().replace(/-/g, '');
        try {
          // 1) Relatório detalhado: traz alunos individuais (StudentTestOlimpics) com id e nome
          const detailedReport = await EvaluationResultsApiService.getDetailedReport(id).catch(() => null);
          if (detailedReport?.alunos && Array.isArray(detailedReport.alunos)) {
            detailedReport.alunos.forEach((aluno: { id?: string; student_id?: string; nome?: string; name?: string }) => {
              const idAluno = String(aluno.id || aluno.student_id || '');
              const nome = (aluno.nome || aluno.name || '').trim();
              if (idAluno && nome) {
                namesMap[idAluno] = nome;
                const n = normalizeId(idAluno);
                students.forEach((sid) => {
                  if (normalizeId(sid) === n && !namesMap[sid]) namesMap[sid] = nome;
                });
              }
            });
          }
          // 2) Preencher por studentId (com e sem hífens) para garantir match
          students.forEach((studentId) => {
            if (namesMap[studentId]) return;
            const n = normalizeId(studentId);
            const found = Object.entries(namesMap).find(([k]) => normalizeId(k) === n);
            if (found) namesMap[studentId] = found[1];
          });
          // 3) Fallback: endpoint de alunos da avaliação (quem já respondeu ou está no relatório por turma)
          const stillMissing = students.filter((sid) => !namesMap[sid] || namesMap[sid] === sid);
          if (stillMissing.length > 0) {
            const studentsData = await EvaluationResultsApiService.getStudentsByEvaluation(id).catch(() => []);
            stillMissing.forEach((studentId) => {
              const student = studentsData.find(
                (s: { id?: string; student_id?: string }) =>
                  String(s.id || s.student_id || '') === String(studentId) || normalizeId(String(s.id || s.student_id || '')) === normalizeId(studentId)
              );
              if (student) {
                const nome = (student as { nome?: string; name?: string }).nome || (student as { nome?: string; name?: string }).name;
                if (nome) namesMap[studentId] = nome;
              }
              if (!namesMap[studentId] || namesMap[studentId] === studentId) namesMap[studentId] = studentId;
            });
          }
          students.forEach((sid) => {
            if (!namesMap[sid] || namesMap[sid] === sid) namesMap[sid] = sid;
          });
          setStudentNamesMap(namesMap);
        } catch (err) {
          console.warn('Erro ao buscar nomes dos alunos:', err);
          const fallbackMap: Record<string, string> = {};
          students.forEach((sid) => { fallbackMap[sid] = sid; });
          setStudentNamesMap(fallbackMap);
        }
      } else {
        setStudentNamesMap({});
      }
      
      // Preencher datas padrão se existirem
      if (olimpiada.startDateTime && olimpiada.endDateTime) {
        // Converter ISO para datetime-local
        const startDate = new Date(olimpiada.startDateTime);
        const endDate = new Date(olimpiada.endDateTime);
        
        // Formato datetime-local: YYYY-MM-DDTHH:mm
        const formatDateTimeLocal = (date: Date) => {
          const year = date.getFullYear();
          const month = String(date.getMonth() + 1).padStart(2, '0');
          const day = String(date.getDate()).padStart(2, '0');
          const hours = String(date.getHours()).padStart(2, '0');
          const minutes = String(date.getMinutes()).padStart(2, '0');
          return `${year}-${month}-${day}T${hours}:${minutes}`;
        };
        
        setApplyStartDateTime(formatDateTimeLocal(startDate));
        setApplyEndDateTime(formatDateTimeLocal(endDate));
      } else {
        // Se não tiver datas, usar data/hora atual e adicionar 1 hora
        const now = new Date();
        const oneHourLater = new Date(now.getTime() + 60 * 60 * 1000);
        
        const formatDateTimeLocal = (date: Date) => {
          const year = date.getFullYear();
          const month = String(date.getMonth() + 1).padStart(2, '0');
          const day = String(date.getDate()).padStart(2, '0');
          const hours = String(date.getHours()).padStart(2, '0');
          const minutes = String(date.getMinutes()).padStart(2, '0');
          return `${year}-${month}-${day}T${hours}:${minutes}`;
        };
        
        setApplyStartDateTime(formatDateTimeLocal(now));
        setApplyEndDateTime(formatDateTimeLocal(oneHourLater));
      }
    } catch (error) {
      console.error('Erro ao buscar dados da olimpíada:', error);
      const err = error as { response?: { data?: { error?: string } }; message?: string };
      const msg = err.response?.data?.error || err.message || 'Erro ao carregar a olimpíada.';
      toast({
        title: 'Erro ao carregar',
        description: msg,
        variant: 'destructive',
      });
      // Usar dados do card e datas padrão para abrir o modal mesmo assim
      const card = olimpiadas.find((o) => o.id === id);
      if (card) setApplyingOlimpiada(card);
      const now = new Date();
      const oneHourLater = new Date(now.getTime() + 60 * 60 * 1000);
      const formatDateTimeLocal = (date: Date) => {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');
        return `${year}-${month}-${day}T${hours}:${minutes}`;
      };
      setApplyStartDateTime(formatDateTimeLocal(now));
      setApplyEndDateTime(formatDateTimeLocal(oneHourLater));
    }

    try {
      const cycles = await ApplicationCycleApiService.listTestApplications(id);
      const suggested = cycles.suggested_year || currentSchoolYear();
      setApplyYear(suggested);
      setExistingOlympicCycles(cycles.applications ?? []);
    } catch {
      setApplyYear(currentSchoolYear());
      setExistingOlympicCycles([]);
    }

    setShowApplyDialog(true);
  };

  const confirmApply = async () => {
    if (!applyingOlimpiadaId) return;

    setIsApplying(true);

    try {
      // Buscar dados completos da olimpíada
      const olimpiada = await OlimpiadasApiService.getOlimpiada(applyingOlimpiadaId);
      // Preferir alunos do card/dialog (preservados após criar) quando o backend não persiste selected_students
      const effectiveSelectedStudents =
        applyingOlimpiada?.selected_students && applyingOlimpiada.selected_students.length > 0
          ? applyingOlimpiada.selected_students
          : (olimpiada.selected_students ?? []);
      const hasIndividualStudents = Array.isArray(effectiveSelectedStudents) && effectiveSelectedStudents.length > 0;

      // Se houver alunos individuais, aplicar para eles
      if (hasIndividualStudents) {
        const studentIds = effectiveSelectedStudents.map((id: any) => String(id));
        
        // Validar datas
        if (!applyStartDateTime || !applyEndDateTime) {
          toast({
            title: 'Erro',
            description: 'Preencha as datas de início e término',
            variant: 'destructive',
          });
          setIsApplying(false);
          return;
        }

        // Converter datas para ISO
        const isISOFormat = (dateStr: string) => /[+-]\d{2}:\d{2}$/.test(dateStr);
        const startDateTimeISO = isISOFormat(applyStartDateTime)
          ? applyStartDateTime
          : convertDateTimeLocalToISO(applyStartDateTime);
        const endDateTimeISO = isISOFormat(applyEndDateTime)
          ? applyEndDateTime
          : convertDateTimeLocalToISO(applyEndDateTime);

        // Validar datas
        const startDateObj = new Date(startDateTimeISO);
        const endDateObj = new Date(endDateTimeISO);
        const now = new Date();

        if (endDateObj <= now) {
          toast({
            title: 'Erro',
            description: 'A data de término deve ser posterior ao momento atual',
            variant: 'destructive',
          });
          setIsApplying(false);
          return;
        }

        if (endDateObj <= startDateObj) {
          toast({
            title: 'Erro',
            description: 'A data de término deve ser posterior à data de início',
            variant: 'destructive',
          });
          setIsApplying(false);
          return;
        }

        // Aplicar para alunos individuais
        await OlimpiadasApiService.applyOlimpiadaToStudents(
          applyingOlimpiadaId,
          studentIds,
          startDateTimeISO,
          endDateTimeISO,
          undefined,
          applyYear
        );

        const n = studentIds.length;
        toast({
          title: 'Olimpíada aplicada!',
          description:
            n === 1
              ? 'A olimpíada foi enviada para o aluno selecionado.'
              : `A olimpíada foi enviada para ${n} alunos selecionados.`,
        });
        
        // ✅ Preservar selected_students e datas da aplicação antes de recarregar
        const preservedSelectedStudents = studentIds;
        const preservedOlimpiadaId = applyingOlimpiadaId;
        const preservedApplicationInfo = { application: startDateTimeISO, expiration: endDateTimeISO };
        
        setShowApplyDialog(false);
        setApplyingOlimpiadaId(null);
        setApplyStartDateTime('');
        setApplyEndDateTime('');
        setApplyingOlimpiada(null);
        
        const list = await loadOlimpiadas();
        const newStatus: OlimpiadaStatus = new Date(preservedApplicationInfo.expiration) < new Date() ? 'completed' : 'active';
        const merged = (Array.isArray(list) ? list : []).map((o) => {
          if (o.id !== preservedOlimpiadaId) return o;
          const finalSelectedStudents = preservedSelectedStudents.length > 0 ? preservedSelectedStudents : (o.selected_students || []);
          return {
            ...o,
            selected_students: finalSelectedStudents,
            totalStudents: finalSelectedStudents.length > 0 ? finalSelectedStudents.length : o.totalStudents,
            application_info: preservedApplicationInfo,
            status: newStatus,
          };
        });
        setOlimpiadas(merged);
        setIsApplying(false);
        return;
      }

      // Modo turmas (código original) - aplicar para todas as turmas
      // Processar classes no mesmo formato usado em ViewEvaluation.tsx
      let classIds: string[] = [];
      
      if (olimpiada.classes && Array.isArray(olimpiada.classes) && olimpiada.classes.length > 0) {
        const firstItem = olimpiada.classes[0];
        // Verificar se é array de objetos com propriedade id
        if (firstItem == null) {
          classIds = olimpiada.classes.map((item: any) => String(item));
        } else {
          const item = firstItem;
          const hasId = item != null && typeof item === 'object' && 'id' in (item as object);
          if (hasId) {
            classIds = olimpiada.classes.map((c: any) => String(c?.id ?? c));
          } else {
            classIds = olimpiada.classes.map((c: any) => String(c));
          }
        }
      } else if (olimpiada.applied_classes && Array.isArray(olimpiada.applied_classes)) {
        // Usar applied_classes como fallback
        const firstItem = olimpiada.applied_classes[0];
        if (firstItem == null) {
          classIds = olimpiada.applied_classes.map((item: any) => String(item));
        } else {
          const item = firstItem;
          const hasId = item != null && typeof item === 'object' && 'id' in (item as object);
          if (hasId) {
            classIds = olimpiada.applied_classes.map((c: any) => String(c?.id ?? c));
          } else {
            classIds = olimpiada.applied_classes.map((c: any) => String(c));
          }
        }
      }
      
      // Sem turmas nem alunos individuais: orientar a editar a olimpíada
      if (classIds.length === 0) {
        toast({
          title: 'Nada para aplicar',
          description:
            'Esta olimpíada não tem turmas nem alunos individuais configurados. Edite a olimpíada para selecionar turmas ou alunos antes de aplicar.',
          variant: 'destructive',
        });
        setIsApplying(false);
        return;
      }

      // ✅ USAR HORÁRIO ATUAL DO NAVEGADOR (não do formulário)
      // Capturar data/hora exata no momento do clique
      const now = new Date();
      
      // Data de início: agora
      const startDateTime = now;
      
      // Data de término: usar a data do formulário se fornecida, caso contrário usar duração padrão
      let endDateTime: Date;
      if (applyEndDateTime) {
        // Se o admin forneceu data de término, converter de datetime-local para Date
        // datetime-local vem sem timezone, então interpretar como hora local
        endDateTime = new Date(applyEndDateTime);
        
        // Validar que a data de término é posterior à de início
        if (endDateTime <= now) {
          toast({
            title: 'Erro',
            description: 'A data de término deve ser posterior ao momento atual',
            variant: 'destructive',
          });
          setIsApplying(false);
          return;
        }
      } else {
        // Caso contrário, usar duração da olimpíada + margem de segurança
        // Adicionar 30 minutos extras além da duração para garantir que não expire durante a realização
        const durationMinutes = olimpiada.duration || 120;
        const safetyMarginMinutes = 30; // Margem de segurança
        const totalMinutes = durationMinutes + safetyMarginMinutes;
        const durationMs = totalMinutes * 60 * 1000; // converter minutos para ms
        endDateTime = new Date(now.getTime() + durationMs);
        
      }
      
      // Converter para ISO com timezone usando a função que preserva o horário local
      const startDateTimeISO = convertDateTimeLocalToISO(
        `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      );
      
      const endDateTimeISO = convertDateTimeLocalToISO(
        `${endDateTime.getFullYear()}-${String(endDateTime.getMonth() + 1).padStart(2, '0')}-${String(endDateTime.getDate()).padStart(2, '0')}T${String(endDateTime.getHours()).padStart(2, '0')}:${String(endDateTime.getMinutes()).padStart(2, '0')}`
      );
      
      // ✅ VALIDAÇÃO CRÍTICA: Verificar se a data de término é posterior à de início
      const startDateObj = new Date(startDateTimeISO);
      const endDateObj = new Date(endDateTimeISO);
      
      if (endDateObj <= startDateObj) {
        toast({
          title: 'Erro',
          description: 'A data de término deve ser posterior à data de início',
          variant: 'destructive',
        });
        setIsApplying(false);
        return;
      }

      const userTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (import.meta.env.DEV) {
        console.log('[Olimpiadas] Aplicar turmas:', { olimpiadaId: applyingOlimpiadaId, classIds: classIds.length, start: startDateTimeISO, end: endDateTimeISO });
      }

      // Aplicar a olimpíada com as datas selecionadas
      await OlimpiadasApiService.applyOlimpiada(
        applyingOlimpiadaId,
        classIds,
        startDateTimeISO,
        endDateTimeISO,
        userTimezone,
        applyYear
      );

      const turmasCount = classIds.length;
      toast({
        title: 'Olimpíada aplicada!',
        description:
          turmasCount === 1
            ? 'A olimpíada foi enviada para 1 turma.'
            : `A olimpíada foi enviada para ${turmasCount} turmas.`,
      });
      const preservedId = applyingOlimpiadaId;
      const preservedAppInfo = { application: startDateTimeISO, expiration: endDateTimeISO };
      setShowApplyDialog(false);
      setApplyingOlimpiadaId(null);
      setApplyStartDateTime('');
      setApplyEndDateTime('');
      setApplyingOlimpiada(null);
      const list = await loadOlimpiadas();
      const newStatus: OlimpiadaStatus = new Date(preservedAppInfo.expiration) < new Date() ? 'completed' : 'active';
      const merged = (Array.isArray(list) ? list : []).map((o) =>
        o.id === preservedId ? { ...o, application_info: preservedAppInfo, status: newStatus } : o
      );
      setOlimpiadas(merged);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } }; message?: string };
      const message =
        err.response?.data?.error || err.message || 'Erro ao aplicar olimpíada. Tente novamente.';
      console.error('Erro ao aplicar olimpíada:', error);
      toast({
        title: 'Erro ao aplicar',
        description: message,
        variant: 'destructive',
      });
    } finally {
      setIsApplying(false);
    }
  };

  const handleCreateSuccess = async (
    createdOrUpdatedId?: string,
    payload?: { selected_students?: string[] }
  ) => {
    await loadOlimpiadas();
    if (createdOrUpdatedId && payload?.selected_students && payload.selected_students.length > 0) {
      setOlimpiadas((prev) =>
        prev.map((o) =>
          o.id === createdOrUpdatedId ? { ...o, selected_students: payload!.selected_students! } : o
        )
      );
    }
    setShowCreateModal(false);
    setSelectedOlimpiadaId(null);
  };

  const stats = {
    total: olimpiadas.length,
    active: olimpiadas.filter(o => o.status === 'active').length,
    completed: olimpiadas.filter(o => o.status === 'completed').length,
    scheduled: olimpiadas.filter(o => o.status === 'scheduled').length,
  };

  return (
    <div className="container mx-auto py-6 px-4 space-y-6">
      {/* Header — mobile: título/desc alinhados, botões centralizados abaixo */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex flex-wrap items-center gap-2 sm:gap-3">
            <Trophy className="w-7 h-7 sm:w-8 sm:h-8 text-primary shrink-0" />
            Olimpíadas
          </h1>
          <p className="text-muted-foreground text-sm sm:text-base">
            Gerencie olimpíadas para treinamento de alunos
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2 w-full sm:w-auto sm:justify-end">
          <Button
            variant="outline"
            onClick={() => setShowAllResultsModal(true)}
            className="border-yellow-300 dark:border-yellow-700 text-yellow-900 dark:text-yellow-100 hover:bg-yellow-100 dark:hover:bg-yellow-900/30"
          >
            <BarChart3 className="h-4 w-4 mr-2" />
            Ver Resultados
          </Button>
          <Button
            onClick={() => {
              setSelectedOlimpiadaId(undefined);
              setShowCreateModal(true);
            }}
            className="bg-gradient-to-r from-yellow-500 to-amber-500 hover:from-yellow-600 hover:to-amber-600 text-white"
          >
            <Plus className="h-4 w-4 mr-2" />
            Nova Olimpíada
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-gradient-to-br from-yellow-50 to-amber-50 dark:from-yellow-950/20 dark:to-amber-950/20 border-yellow-200 dark:border-yellow-800">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-yellow-900 dark:text-yellow-100">
              Total de Olimpíadas
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-yellow-900 dark:text-yellow-100">{stats.total}</div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-950/20 dark:to-emerald-950/20 border-green-200 dark:border-green-800">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-green-900 dark:text-green-100">
              Ativas
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-900 dark:text-green-100">{stats.active}</div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-purple-50 to-violet-50 dark:from-purple-950/20 dark:to-violet-950/20 border-purple-200 dark:border-purple-800">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-purple-900 dark:text-purple-100">
              Concluídas
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-purple-900 dark:text-purple-100">{stats.completed}</div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-950/20 dark:to-indigo-950/20 border-blue-200 dark:border-blue-800">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-blue-900 dark:text-blue-100">
              Agendadas
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-900 dark:text-blue-100">{stats.scheduled}</div>
          </CardContent>
        </Card>
      </div>

      {/* Filtros e Busca */}
      <Card className="border-yellow-200 dark:border-yellow-800">
        <CardContent className="p-4 space-y-4">
          {/* Barra de busca */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar olimpíadas por título ou descrição..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>

          {/* Botão para expandir/recolher filtros */}
          <div className="flex items-center justify-between">
            <Collapsible open={showFilters} onOpenChange={setShowFilters}>
              <CollapsibleTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="border-yellow-300 dark:border-yellow-700 text-yellow-900 dark:text-yellow-100 hover:bg-yellow-100 dark:hover:bg-yellow-900/30"
                >
                  <Filter className="h-4 w-4 mr-2" />
                  Filtros Avançados
                  {hasActiveFilters && (
                    <Badge variant="secondary" className="ml-2 h-5 w-5 rounded-full p-0 flex items-center justify-center text-xs">
                      {[
                        statusFilter !== 'all' ? 1 : 0, 
                        subjectFilter !== 'all' ? 1 : 0, 
                        dateFilter !== 'all' ? 1 : 0, 
                        searchTerm.length > 0 ? 1 : 0
                      ].reduce((a, b) => a + b, 0)}
                    </Badge>
                  )}
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="space-y-4 mt-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {/* Filtro por Status */}
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Status</Label>
                    <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as OlimpiadaStatus | 'all')}>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Todos os status" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todos os status</SelectItem>
                        <SelectItem value="scheduled">Agendadas</SelectItem>
                        <SelectItem value="active">Ativas</SelectItem>
                        <SelectItem value="completed">Concluídas</SelectItem>
                        <SelectItem value="draft">Rascunhos</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Filtro por Disciplina */}
                  {allSubjects.length > 0 && (
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Disciplina</Label>
                      <Select value={subjectFilter} onValueChange={setSubjectFilter}>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Todas as disciplinas" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Todas as disciplinas</SelectItem>
                          {allSubjects.map(subject => (
                            <SelectItem key={subject.id} value={subject.id}>
                              {subject.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {/* Filtro por Data */}
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Data</Label>
                    <Select value={dateFilter} onValueChange={(value) => setDateFilter(value as typeof dateFilter)}>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Todas as datas" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todas as datas</SelectItem>
                        <SelectItem value="today">Hoje</SelectItem>
                        <SelectItem value="week">Última semana</SelectItem>
                        <SelectItem value="month">Último mês</SelectItem>
                        <SelectItem value="past">Passadas</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Ordenação - Botão de ícone */}
                <div className="flex items-center justify-end pt-2 border-t">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="outline"
                        size="icon"
                        className="border-yellow-300 dark:border-yellow-700 text-yellow-900 dark:text-yellow-100 hover:bg-yellow-100 dark:hover:bg-yellow-900/30"
                        title={`Ordenar por ${sortBy === 'date' ? 'Data' : sortBy === 'title' ? 'Título' : sortBy === 'participants' ? 'Participantes' : 'Status'} (${sortOrder === 'asc' ? 'Crescente' : 'Decrescente'})`}
                      >
                        <ArrowUpDown className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuLabel>Ordenar por</DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onClick={() => {
                          setSortBy('date');
                          if (sortBy === 'date') {
                            setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
                          } else {
                            setSortOrder('desc');
                          }
                        }}
                        className="flex items-center justify-between"
                      >
                        <span>Data</span>
                        {sortBy === 'date' && (
                          sortOrder === 'asc' ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />
                        )}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => {
                          setSortBy('title');
                          if (sortBy === 'title') {
                            setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
                          } else {
                            setSortOrder('asc');
                          }
                        }}
                        className="flex items-center justify-between"
                      >
                        <span>Título</span>
                        {sortBy === 'title' && (
                          sortOrder === 'asc' ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />
                        )}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => {
                          setSortBy('participants');
                          if (sortBy === 'participants') {
                            setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
                          } else {
                            setSortOrder('desc');
                          }
                        }}
                        className="flex items-center justify-between"
                      >
                        <span>Participantes</span>
                        {sortBy === 'participants' && (
                          sortOrder === 'asc' ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />
                        )}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => {
                          setSortBy('status');
                          if (sortBy === 'status') {
                            setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
                          } else {
                            setSortOrder('asc');
                          }
                        }}
                        className="flex items-center justify-between"
                      >
                        <span>Status</span>
                        {sortBy === 'status' && (
                          sortOrder === 'asc' ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />
                        )}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                {/* Botão para limpar filtros */}
                {hasActiveFilters && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSearchTerm('');
                      setStatusFilter('all');
                      setSubjectFilter('all');
                      setDateFilter('all');
                      setSortBy('date');
                      setSortOrder('desc');
                    }}
                    className="w-full sm:w-auto"
                  >
                    <X className="h-4 w-4 mr-2" />
                    Limpar Filtros
                  </Button>
                )}
              </CollapsibleContent>
            </Collapsible>
          </div>
        </CardContent>
      </Card>

      {/* Olimpíadas Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-yellow-600" />
        </div>
      ) : sortedOlimpiadas.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Trophy className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <p className="text-muted-foreground">
              {searchTerm ? 'Nenhuma olimpíada encontrada' : 'Nenhuma olimpíada criada ainda'}
            </p>
            {!searchTerm && (
              <Button
                onClick={() => setShowCreateModal(true)}
                className="mt-4 bg-gradient-to-r from-yellow-500 to-amber-500 hover:from-yellow-600 hover:to-amber-600 text-white"
              >
                <Plus className="h-4 w-4 mr-2" />
                Criar Primeira Olimpíada
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
          {sortedOlimpiadas.map((olimpiada) => (
            <OlimpiadaCard
              key={olimpiada.id}
              olimpiada={olimpiada}
              onView={handleView}
              onViewResults={handleViewResults}
              onApply={handleApply}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      {/* Modals */}
      <CreateOlimpiadaModal
        isOpen={showCreateModal}
        onClose={() => {
          setShowCreateModal(false);
          setSelectedOlimpiadaId(null);
        }}
        onSuccess={handleCreateSuccess}
        olimpiadaId={selectedOlimpiadaId || undefined}
      />

      {selectedOlimpiadaId && (
        <OlimpiadaResultsModal
          isOpen={showResultsModal}
          onClose={() => {
            setShowResultsModal(false);
            setSelectedOlimpiadaId(null);
          }}
          olimpiadaId={selectedOlimpiadaId}
          initialSerie={olimpiadas.find((o) => o.id === selectedOlimpiadaId)?.serie ?? undefined}
        />
      )}

      {/* Dialog de confirmação de exclusão */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmar exclusão</DialogTitle>
            <DialogDescription>
              Tem certeza que deseja excluir esta olimpíada e todos os ciclos anuais? Esta ação não pode ser desfeita.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setShowDeleteDialog(false);
                setOlimpiadaToDelete(null);
              }}
              disabled={isDeleting}
            >
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={isDeleting}
            >
              {isDeleting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Excluindo...
                </>
              ) : (
                <>
                  <Trash2 className="h-4 w-4 mr-2" />
                  Confirmar
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal de Resultados de Todas as Olimpíadas */}
      <Dialog open={showAllResultsModal} onOpenChange={setShowAllResultsModal}>
        <DialogContent className="sm:max-w-[800px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-yellow-600" />
              Resultados das Olimpíadas
            </DialogTitle>
            <DialogDescription>
              Selecione uma olimpíada para ver os resultados detalhados
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            {loading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-8 w-8 animate-spin text-yellow-600" />
              </div>
            ) : filteredOlimpiadas.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Trophy className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>Nenhuma olimpíada encontrada</p>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredOlimpiadas.map((olimpiada) => (
                  <Card
                    key={olimpiada.id}
                    className="hover:bg-yellow-50 dark:hover:bg-yellow-950/20 transition-colors cursor-pointer"
                    onClick={() => {
                      setSelectedOlimpiadaId(olimpiada.id);
                      setShowAllResultsModal(false);
                      setShowResultsModal(true);
                    }}
                  >
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <Trophy className="h-4 w-4 text-yellow-600" />
                            <h3 className="font-semibold text-yellow-900 dark:text-yellow-100">
                              {olimpiada.title}
                            </h3>
                            <Badge
                              variant="outline"
                              className={
                                olimpiada.status === 'completed'
                                  ? 'bg-green-100 dark:bg-green-900/20 text-green-800 dark:text-green-200'
                                  : olimpiada.status === 'active'
                                  ? 'bg-blue-100 dark:bg-blue-900/20 text-blue-800 dark:text-blue-200'
                                  : 'bg-muted text-foreground'
                              }
                            >
                              {olimpiada.status === 'completed' ? 'Concluída' :
                               olimpiada.status === 'active' ? 'Ativa' :
                               olimpiada.status === 'scheduled' ? 'Agendada' : 'Rascunho'}
                            </Badge>
                          </div>
                          <div className="flex items-center gap-4 mt-2 text-sm text-muted-foreground">
                            <div className="flex items-center gap-1">
                              <Users className="h-3 w-3" />
                              <span>
                                {olimpiada.completedStudents || 0}/{olimpiada.totalStudents || 0} alunos
                              </span>
                            </div>
                            {olimpiada.subjects && olimpiada.subjects.length > 0 && (
                              <div className="flex items-center gap-1">
                                <Medal className="h-3 w-3" />
                                <span>{olimpiada.subjects.map(s => s.name).join(', ')}</span>
                              </div>
                            )}
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedOlimpiadaId(olimpiada.id);
                            setShowAllResultsModal(false);
                            setShowResultsModal(true);
                          }}
                          className="ml-4"
                        >
                          <BarChart3 className="h-4 w-4 mr-2" />
                          Ver Resultados
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Apply Dialog */}
      <Dialog open={showApplyDialog} onOpenChange={(open) => {
        setShowApplyDialog(open);
        if (!open) {
          setApplyStartDateTime('');
          setApplyEndDateTime('');
          setApplyYear(currentSchoolYear());
          setExistingOlympicCycles([]);
          setApplyingOlimpiada(null);
          setRemovingStudentId(null);
          setStudentNamesMap({});
        }
      }}>
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Medal className="h-5 w-5 text-yellow-600" />
              Aplicar Olimpíada
            </DialogTitle>
            <DialogDescription>
              Configure quando a olimpíada ficará disponível para os alunos
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <Alert>
              <Medal className="h-4 w-4" />
              <AlertDescription>
                {applyingOlimpiada?.selected_students && applyingOlimpiada.selected_students.length > 0 ? (
                  applyingOlimpiada.selected_students.length === 1 ? (
                    <>A olimpíada será enviada apenas para o aluno selecionado, no período abaixo.</>
                  ) : (
                    <>A olimpíada será enviada apenas para os {applyingOlimpiada.selected_students.length} alunos selecionados, no período abaixo.</>
                  )
                ) : (
                  'A olimpíada será enviada para todos os alunos das turmas selecionadas no período configurado.'
                )}
              </AlertDescription>
            </Alert>

            {applyingOlimpiada && applyingOlimpiadaId && applyingOlimpiada.selected_students && applyingOlimpiada.selected_students.length > 0 && (
              <div className="rounded-lg border bg-muted/30 p-3 space-y-2">
                <p className="text-sm font-medium">Alunos aplicados individualmente</p>
                <ul className="space-y-1.5 max-h-32 overflow-y-auto">
                  {applyingOlimpiada.selected_students.map((studentId: string) => (
                    <li key={studentId} className="flex items-center justify-between gap-2 text-sm">
                      <span className="truncate text-foreground" title={studentId}>
                        {studentNamesMap[studentId] || studentId.slice(0, 8) + '…'}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive hover:bg-destructive/10 shrink-0"
                        disabled={removingStudentId !== null}
                        onClick={async () => {
                          setRemovingStudentId(studentId);
                          try {
                            await OlimpiadasApiService.removeIndividualApplication(applyingOlimpiadaId, studentId);
                            const updated = await OlimpiadasApiService.getOlimpiada(applyingOlimpiadaId);
                            const updatedStudents = updated.selected_students || [];
                            setApplyingOlimpiada((prev) =>
                              prev ? { ...prev, selected_students: updatedStudents } : null
                            );
                            // Remover nome do mapa quando aluno é removido
                            setStudentNamesMap((prev) => {
                              const newMap = { ...prev };
                              delete newMap[studentId];
                              return newMap;
                            });
                            toast({ title: 'Aluno removido', description: 'Aplicação individual removida.' });
                          } catch (err: unknown) {
                            const e = err as { response?: { data?: { error?: string } }; message?: string };
                            const msg = e.response?.data?.error || e.message || 'Não foi possível remover a aplicação.';
                            toast({
                              title: 'Erro ao remover',
                              description: msg,
                              variant: 'destructive',
                            });
                          } finally {
                            setRemovingStudentId(null);
                          }
                        }}
                      >
                        {removingStudentId === studentId ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                        <span className="sr-only">Remover</span>
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="space-y-2">
              <Label className="text-sm font-medium">Ano do ciclo</Label>
              <Select value={String(applyYear)} onValueChange={(value) => setApplyYear(Number(value))}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o ano" />
                </SelectTrigger>
                <SelectContent>
                  {schoolYearOptions(applyYear).map((year) => (
                    <SelectItem key={year} value={String(year)}>
                      {year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {existingOlympicCycles.some((cycle) => cycle.year === applyYear)
                  ? `Já existe um ciclo em ${applyYear}. Reaplicar reutiliza esse ano.`
                  : `A aplicação cria o ciclo de ${applyYear}. Outros anos permanecem disponíveis.`}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4" />
                  Data e Hora de Início *
                </Label>
                <Input
                  type="datetime-local"
                  value={applyStartDateTime}
                  onChange={(e) => setApplyStartDateTime(e.target.value)}
                  required
                />
                <p className="text-xs text-muted-foreground">
                  Quando a olimpíada ficará disponível
                </p>
              </div>

              <div className="space-y-2">
                <Label className="flex items-center gap-2">
                  <Clock className="h-4 w-4" />
                  Data e Hora de Término *
                </Label>
                <Input
                  type="datetime-local"
                  value={applyEndDateTime}
                  onChange={(e) => setApplyEndDateTime(e.target.value)}
                  required
                />
                <p className="text-xs text-muted-foreground">
                  Quando a olimpíada será encerrada
                </p>
              </div>
            </div>

            {applyStartDateTime && applyEndDateTime && (
              <div className="bg-yellow-50 dark:bg-yellow-950/30 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Clock className="h-4 w-4 text-yellow-600 dark:text-yellow-400" />
                  <span className="text-sm font-medium text-yellow-800 dark:text-yellow-300">
                    Período de disponibilidade
                  </span>
                </div>
                <div className="text-xs text-yellow-600 dark:text-yellow-400 space-y-1">
                  <p>• <strong>Início:</strong> {new Date(applyStartDateTime).toLocaleString('pt-BR')}</p>
                  <p>• <strong>Término:</strong> {new Date(applyEndDateTime).toLocaleString('pt-BR')}</p>
                  <p>• <strong>Timezone:</strong> {Intl.DateTimeFormat().resolvedOptions().timeZone}</p>
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setShowApplyDialog(false);
                setApplyStartDateTime('');
                setApplyEndDateTime('');
                setApplyingOlimpiada(null);
              }}
              disabled={isApplying}
            >
              Cancelar
            </Button>
            <Button
              onClick={confirmApply}
              disabled={isApplying || !applyStartDateTime || !applyEndDateTime}
              className="bg-gradient-to-r from-yellow-500 to-amber-500 hover:from-yellow-600 hover:to-amber-600 text-white"
            >
              {isApplying ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Aplicando...
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 mr-2" />
                  Aplicar
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
