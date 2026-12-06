import React, { useEffect, useRef, useState } from 'react';
import {
  MessageCircle,
  Check,
  Save,
  History,
  Printer,
  RotateCcw,
  ShieldAlert,
  Truck,
  FileText,
  Clock,
  CloudCheck,
  AlertCircle,
  Loader2,
  FilePlus2,
  Pencil,
  X,
  Download,
  Share2,
  Mail,
  ChevronUp,
  ChevronLeft,
  ChevronsUpDown,
  Eye,
  Users,
  Calendar,
  ClipboardCheck,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import {
  ShiftReportDBRow,
  ShiftReportForm,
  UserProfile,
  UserProfileDBRow,
} from './types/report';
import {
  SHIFT_OPTIONS,
  detectCurrentShift,
  getTodayISO,
  formatDateBR,
  formatJetLeakDetails,
  generateFormattedReport,
  parseShiftPeriod,
  composeShiftPeriod,
} from './utils/formatReport';
import { FleetListManager } from './components/FleetListManager';
import { CollapsibleSection } from './components/CollapsibleSection';
import { AbsenceListManager } from './components/AbsenceListManager';
import { WorkPermitListManager } from './components/WorkPermitListManager';
import { JetLeakListManager } from './components/JetLeakListManager';
import { HistoryModal } from './components/HistoryModal';
import { PrintSheet } from './components/PrintSheet';
import {
  downloadReportPdf,
  shareReportPdfByEmail,
  shareReportPdfToWhatsApp,
} from './utils/generateReportPdf';

const INITIAL_FORM = (defaultLeader = '', defaultSeniores = ''): ShiftReportForm => {
  const defaultPeriodo = detectCurrentShift();
  const parsed = parseShiftPeriod(defaultPeriodo);
  return {
    periodo: defaultPeriodo,
    turno: parsed.turno,
    horarioTurno: parsed.horarioTurno,
    supervisao: '',
    editorLt: '',
    editor: '',
    dataTurno: getTodayISO(),
    seniores: defaultSeniores,
    ausencia: 'nao',
    ausencias: [],
    efetivo: '',
    tevePts: 'nao',
    ptsLista: [],
    ptsEmitidas: '0',
    vazamentoJet: 'nao',
    vazamentosLista: [],
    vazamentoLocal: '',
    vazamentoExemplo: '',
    vazamentoFrota: '',
    vazamentoOperador: '',
    vazamentoUsoMantas: null,
    vazamentoQtdMantas: '',
    vazamentoHoraFato: '',
    teveVazamento: false,
    detalheVazamento: '',
    usouMantas: false,
    detalheMantas: '',
    ocorrenciaTurno: '',
    frotasForaServico: [],
    frotasHibernacao: [],
    frotasLiberadas: [],
    observacoesExtra: '',
    liderServico: defaultLeader,
  };
};

function getCallsignDefaults(profile: UserProfile | null): {
  liderServico: string;
  seniores: string;
  targetField: 'liderServico' | 'seniores';
} {
  const callsign = profile?.nomeGuerra.trim() || '';
  if (!callsign) {
    return { liderServico: '', seniores: '', targetField: 'liderServico' };
  }
  const role = (profile?.funcao || '').toLowerCase();
  const isSeniorRole =
    (role.includes('sênior') || role.includes('senior')) &&
    !role.includes('líder') &&
    !role.includes('lider');

  return isSeniorRole
    ? { liderServico: '', seniores: callsign, targetField: 'seniores' }
    : { liderServico: callsign, seniores: '', targetField: 'liderServico' };
}

interface FeedbackBanner {
  type: 'success' | 'error';
  message: string;
}

export function App() {
  const [form, setForm] = useState<ShiftReportForm>(() => INITIAL_FORM());
  const [profile, setProfile] = useState<UserProfile | null>({
    nome: 'Operador',
    sobrenome: '',
    nomeGuerra: '',
    email: '',
    funcao: 'Líder de Serviço',
    avatarUrl: '',
  });
  const [profileLoading, setProfileLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [pdfAction, setPdfAction] = useState<'save' | 'whatsapp' | 'email' | null>(null);
  const [pdfSavedDone, setPdfSavedDone] = useState(false);
  const [shareMenuOpen, setShareMenuOpen] = useState(false);
  const shareMenuRef = useRef<HTMLDivElement | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isPreviewFullscreen, setIsPreviewFullscreen] = useState(false);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const previewSheetRef = useRef<HTMLDivElement | null>(null);
  const [fitWidthScale, setFitWidthScale] = useState(0.68);
  const [manualZoom, setManualZoom] = useState<number | null>(null);
  const [previewSheetHeight, setPreviewSheetHeight] = useState(1123);
  const previewScale = manualZoom ?? fitWidthScale;
  const [showValidationErrors, setShowValidationErrors] = useState(false);
  const [openSections, setOpenSections] = useState({
    turno: true,
    efetivo: false,
    pts: false,
    seguranca: false,
    frotas: false,
    ocorrencias: false,
  });

  type SectionKey = keyof typeof openSections;
  const SECTION_KEYS: SectionKey[] = [
    'turno',
    'efetivo',
    'pts',
    'seguranca',
    'frotas',
    'ocorrencias',
  ];
  const openCount = SECTION_KEYS.filter((k) => openSections[k]).length;
  const allSectionsOpen = openCount === SECTION_KEYS.length;

  const validationErrors = {
    turno: !(form.turno || '').trim(),
    supervisao: !(form.supervisao || '').trim(),
    editorLt: !(form.editorLt || '').trim(),
    editor: !(form.editor || '').trim(),
    ocorrencias: !(form.observacoesExtra || '').trim(),
  };

  const section1HasError =
    showValidationErrors &&
    (validationErrors.turno ||
      validationErrors.supervisao ||
      validationErrors.editorLt ||
      validationErrors.editor);
  const section6HasError = showValidationErrors && validationErrors.ocorrencias;

  const toggleSection = (key: SectionKey) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const setAllSections = (open: boolean) => {
    setOpenSections({
      turno: open,
      efetivo: open,
      pts: open,
      seguranca: open,
      frotas: open,
      ocorrencias: open,
    });
  };

  useEffect(() => {
    if (!isPreviewOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isPreviewFullscreen) {
          setIsPreviewFullscreen(false);
          setManualZoom(null);
          return;
        }
        setIsPreviewOpen(false);
        setShareMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPreviewOpen, isPreviewFullscreen]);

  const formattedOutput = generateFormattedReport(form, 'plain', {
    includeTitle: false,
  });
  const isEditingExisting = Boolean(form.id);

  useEffect(() => {
    const A4_WIDTH_PX = 794;
    const A4_HEIGHT_PX = 1123;
    const container = previewContainerRef.current;
    if (!container) return;

    const updateLayout = () => {
      const style = window.getComputedStyle(container);
      const padX =
        parseFloat(style.paddingLeft || '0') + parseFloat(style.paddingRight || '0');
      const availW = Math.max(container.clientWidth - padX, 180);

      const sheetEl = previewSheetRef.current;
      const measuredHeight = sheetEl
        ? Math.max(sheetEl.scrollHeight, A4_HEIGHT_PX)
        : A4_HEIGHT_PX;

      const nextScale = Math.min(availW / A4_WIDTH_PX, 1);

      setPreviewSheetHeight(measuredHeight);
      setFitWidthScale(nextScale);
    };

    updateLayout();
    const observer = new ResizeObserver(updateLayout);
    observer.observe(container);
    if (previewSheetRef.current) {
      observer.observe(previewSheetRef.current);
    }
    return () => observer.disconnect();
  }, [isPreviewOpen, isPreviewFullscreen, formattedOutput]);

  const showFeedback = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => {
      setFeedback((curr) => (curr?.message === message ? null : curr));
    }, 4500);
  };

  const validateRequiredFields = (): boolean => {
    const missing: string[] = [];
    if (validationErrors.turno) missing.push('Turno');
    if (validationErrors.supervisao) missing.push('Supervisão');
    if (validationErrors.editorLt) missing.push('Líder de Turno (LT)');
    if (validationErrors.editor) missing.push('Editor');
    if (validationErrors.ocorrencias) missing.push('Ocorrências');

    if (missing.length === 0) {
      return true;
    }

    setShowValidationErrors(true);
    setOpenSections((prev) => ({
      ...prev,
      turno:
        prev.turno ||
        validationErrors.turno ||
        validationErrors.supervisao ||
        validationErrors.editorLt ||
        validationErrors.editor,
      ocorrencias: prev.ocorrencias || validationErrors.ocorrencias,
    }));

    showFeedback(
      'error',
      `Preencha os campos obrigatórios: ${missing.join(', ')}.`
    );

    requestAnimationFrame(() => {
      const firstInvalid = document.querySelector<HTMLElement>(
        '[data-required-invalid="true"]'
      );
      if (firstInvalid) {
        firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
        firstInvalid.focus?.();
      }
    });

    return false;
  };

  const applyCallsignToForm = (
    targetProfile: UserProfile | null,
    previousCallsign = ''
  ) => {
    const callsign = targetProfile?.nomeGuerra.trim() || '';
    if (!callsign) return;
    const { targetField } = getCallsignDefaults(targetProfile);

    setForm((prev) => {
      if (targetField === 'seniores') {
        if (!prev.seniores.trim() || prev.seniores.trim() === previousCallsign) {
          return { ...prev, seniores: callsign };
        }
        return prev;
      }
      if (!prev.liderServico.trim() || prev.liderServico.trim() === previousCallsign) {
        return { ...prev, liderServico: callsign };
      }
      return prev;
    });
  };

  useEffect(() => {
    let active = true;
    const loadProfile = async () => {
      try {
        const res = await fetch('/api/profile');
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          const data = (await res.json().catch(() => ({}))) as {
            profile?: UserProfileDBRow | null;
          };
          if (active && data.profile) {
            const loaded: UserProfile = {
              id: data.profile.id,
              nome: data.profile.nome || '',
              sobrenome: data.profile.sobrenome || '',
              nomeGuerra: data.profile.nome_guerra || '',
              email: data.profile.email || '',
              funcao: data.profile.funcao || '',
              avatarUrl: data.profile.avatar_url || '',
            };
            setProfile(loaded);
            applyCallsignToForm(loaded);
          }
        }
      } catch {
        // Usa perfil padrão em caso de falha de rede
      } finally {
        if (active) setProfileLoading(false);
      }
    };
    void loadProfile();
    return () => {
      active = false;
    };
  }, []);

  const handleProfileSaved = (updated: UserProfile) => {
    const previousCallsign = profile?.nomeGuerra.trim() || '';
    setProfile(updated);
    applyCallsignToForm(updated, previousCallsign);
    showFeedback('success', 'Perfil do usuário salvo no banco de dados!');
  };

  const handleApplyCallsignExplicitly = (targetProfile: UserProfile) => {
    const callsign = targetProfile.nomeGuerra.trim();
    if (!callsign) return;
    const { targetField } = getCallsignDefaults(targetProfile);
    setForm((prev) =>
      targetField === 'seniores'
        ? { ...prev, seniores: callsign }
        : { ...prev, liderServico: callsign }
    );
    showFeedback(
      'success',
      `Nome de guerra "${callsign}" aplicado em ${
        targetField === 'seniores' ? 'SENIORES' : 'LÍDER DE SERVIÇO'
      }.`
    );
  };

  useEffect(() => {
    if (!shareMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        shareMenuRef.current &&
        !shareMenuRef.current.contains(event.target as Node)
      ) {
        setShareMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShareMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [shareMenuOpen]);

  const handleDownloadPdf = async () => {
    if (pdfAction) return;
    setShareMenuOpen(false);
    if (!validateRequiredFields()) return;
    setPdfAction('save');
    try {
      const { filename } = await downloadReportPdf(form);
      setPdfSavedDone(true);
      setTimeout(() => setPdfSavedDone(false), 3000);
      showFeedback('success', `PDF "${filename}" salvo no dispositivo com sucesso!`);
    } catch {
      showFeedback(
        'error',
        'Não foi possível gerar o PDF do relatório. Tente novamente.'
      );
    } finally {
      setPdfAction(null);
    }
  };

  const handleShareWhatsApp = async () => {
    if (pdfAction) return;
    setShareMenuOpen(false);
    if (!validateRequiredFields()) return;
    setPdfAction('whatsapp');
    try {
      const result = await shareReportPdfToWhatsApp(form);
      if (result.method === 'cancelled') {
        return;
      }

      setCopied(true);
      setTimeout(() => setCopied(false), 3500);

      if (result.method === 'web-share') {
        showFeedback(
          'success',
          `PDF "${result.filename}" gerado e compartilhado no WhatsApp!`
        );
      } else {
        showFeedback(
          'success',
          `PDF "${result.filename}" salvo e WhatsApp aberto — basta anexar o arquivo baixado.`
        );
      }
    } catch {
      showFeedback(
        'error',
        'Não foi possível preparar o PDF para o WhatsApp. Tente novamente.'
      );
    } finally {
      setPdfAction(null);
    }
  };

  const handleShareEmail = async () => {
    if (pdfAction) return;
    setShareMenuOpen(false);
    if (!validateRequiredFields()) return;
    setPdfAction('email');
    try {
      const result = await shareReportPdfByEmail(form);
      if (result.method === 'cancelled') {
        return;
      }

      setCopied(true);
      setTimeout(() => setCopied(false), 3500);

      if (result.method === 'web-share') {
        showFeedback(
          'success',
          `PDF "${result.filename}" gerado e compartilhado por e-mail!`
        );
      } else {
        showFeedback(
          'success',
          `PDF "${result.filename}" salvo e e-mail aberto — basta anexar o arquivo baixado.`
        );
      }
    } catch {
      showFeedback(
        'error',
        'Não foi possível preparar o PDF para envio por e-mail. Tente novamente.'
      );
    } finally {
      setPdfAction(null);
    }
  };

  const handleOpenHistory = () => {
    setIsHistoryOpen(true);
  };

  const handlePrint = () => {
    if (!validateRequiredFields()) return;
    window.print();
  };

  const handleSaveReport = async (forceCreateNew = false) => {
    if (!validateRequiredFields()) return;
    setSaving(true);
    setFeedback(null);
    setShowValidationErrors(false);

    const shouldUpdate = Boolean(form.id) && !forceCreateNew;
    const endpoint = shouldUpdate ? `/api/reports/${encodeURIComponent(form.id!)}` : '/api/reports';
    const method = shouldUpdate ? 'PUT' : 'POST';

    const { id: _id, numeroRegistro: _num, ...cleanPayload } = form;

    try {
      const response = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cleanPayload),
      });

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        showFeedback(
          'error',
          'A rota /api/reports não retornou JSON. Verifique o Worker e os secrets no servidor.'
        );
        return;
      }

      const result = (await response.json().catch(() => ({}))) as {
        report?: ShiftReportDBRow;
        error?: string;
      };

      if (!response.ok) {
        showFeedback(
          'error',
          `Falha ao salvar no banco de dados: ${result.error || response.statusText}`
        );
        return;
      }

      const savedNum = result.report?.numero_registro;
      const numLabel = savedNum ? ` #${savedNum}` : '';

      if (shouldUpdate) {
        setForm((prev) => ({
          ...prev,
          id: result.report?.id ?? prev.id,
          numeroRegistro: result.report?.numero_registro ?? prev.numeroRegistro,
        }));
        showFeedback('success', `Registro${numLabel} atualizado no Supabase com sucesso!`);
      } else {
        setForm((prev) => ({
          ...prev,
          id: undefined,
          numeroRegistro: undefined,
        }));
        showFeedback(
          'success',
          `Novo registro${numLabel} salvo no Supabase! Próximo salvamento criará outro registro.`
        );
      }
    } catch {
      showFeedback('error', 'Não foi possível conectar ao servidor para salvar o relatório.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetConfirm = () => {
    const defaults = getCallsignDefaults(profile);
    setForm({
      ...INITIAL_FORM(defaults.liderServico, defaults.seniores),
      ausencias: [],
      ptsLista: [],
      vazamentosLista: [],
      frotasForaServico: [],
      frotasHibernacao: [],
      frotasLiberadas: [],
    });
    setOpenSections({
      turno: true,
      efetivo: false,
      pts: false,
      seguranca: false,
      frotas: false,
      ocorrencias: false,
    });
    setShowValidationErrors(false);
    setConfirmReset(false);
    showFeedback('success', 'Formulário limpo para um novo turno.');
  };

  const handleLoadFleetsOnly = (historical: ShiftReportForm) => {
    setForm((prev) => ({
      ...prev,
      id: undefined,
      numeroRegistro: undefined,
      frotasForaServico: historical.frotasForaServico.map((f) => ({
        ...f,
        id: crypto.randomUUID(),
      })),
      frotasHibernacao: historical.frotasHibernacao.map((f) => ({
        ...f,
        id: crypto.randomUUID(),
      })),
      frotasLiberadas: (historical.frotasLiberadas ?? []).map((f) => ({
        ...f,
        id: crypto.randomUUID(),
      })),
    }));
    setOpenSections((prev) => ({ ...prev, frotas: true }));
    showFeedback('success', 'Frotas importadas! Este formulário criará um novo registro ao salvar.');
  };

  const handleLoadAsNewBase = (historical: ShiftReportForm) => {
    const nextPeriodo = detectCurrentShift();
    const parsed = parseShiftPeriod(nextPeriodo);
    setForm({
      ...historical,
      id: undefined,
      numeroRegistro: undefined,
      dataTurno: getTodayISO(),
      periodo: nextPeriodo,
      turno: parsed.turno,
      horarioTurno: parsed.horarioTurno,
      frotasForaServico: historical.frotasForaServico.map((f) => ({
        ...f,
        id: crypto.randomUUID(),
      })),
      frotasHibernacao: historical.frotasHibernacao.map((f) => ({
        ...f,
        id: crypto.randomUUID(),
      })),
      frotasLiberadas: (historical.frotasLiberadas ?? []).map((f) => ({
        ...f,
        id: crypto.randomUUID(),
      })),
    });
    setOpenSections({
      turno: true,
      efetivo: (historical.ausencias?.length ?? 0) > 0,
      pts: (historical.ptsLista?.length ?? 0) > 0,
      seguranca:
        (historical.vazamentosLista?.length ?? 0) > 0 ||
        Boolean(historical.teveVazamento),
      frotas:
        historical.frotasForaServico.length +
          historical.frotasHibernacao.length +
          (historical.frotasLiberadas?.length ?? 0) >
        0,
      ocorrencias: Boolean(historical.observacoesExtra.trim()),
    });
    setShowValidationErrors(false);
    showFeedback('success', 'Dados carregados como base para um novo registro.');
  };

  const handleExitEditMode = () => {
    setForm((prev) => ({
      ...prev,
      id: undefined,
      numeroRegistro: undefined,
    }));
    showFeedback('success', 'Modo de novo registro ativado. Ao salvar será criado um novo item.');
  };

  return (
    <>
      <div className="min-h-screen flex flex-col no-print">
        <header className="bg-emerald-950 text-white border-b border-emerald-800 sticky top-0 z-30 shadow-md">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 px-2.5 rounded-[4px] bg-white flex items-center justify-center shadow-xs shrink-0">
                <img
                  src="/assets/vibra-logo.png"
                  alt="Vibra Energia"
                  className="h-6 sm:h-7 w-auto object-contain block"
                />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-lg font-bold tracking-tight leading-tight truncate">
                  Livro de Ocorrência Digital
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsPreviewOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium border rounded-lg transition cursor-pointer ${
                  isPreviewOpen
                    ? 'bg-emerald-700 border-emerald-500 text-white'
                    : 'bg-emerald-900 hover:bg-emerald-800 text-emerald-100 border-emerald-700'
                }`}
                title="Abrir pré-visualização do relatório"
              >
                <Eye className="w-4 h-4 text-amber-400" />
                <span className="hidden sm:inline">Pré-visualizar</span>
              </button>

              <button
                type="button"
                onClick={handleOpenHistory}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium bg-emerald-900 hover:bg-emerald-800 text-emerald-100 border border-emerald-700 rounded-lg transition cursor-pointer"
              >
                <History className="w-4 h-4 text-amber-400" />
                <span className="hidden sm:inline">REGISTROS</span>
              </button>

              <button
                type="button"
                onClick={() => void handleSaveReport(false)}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold bg-amber-400 hover:bg-amber-300 text-emerald-950 rounded-lg transition shadow-xs cursor-pointer disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>
                  {saving
                    ? 'Salvando...'
                    : isEditingExisting
                      ? 'Atualizar Registro'
                      : 'Concluir'}
                </span>
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs sm:text-sm font-medium bg-emerald-900 hover:bg-emerald-800 text-white border border-emerald-700 rounded-lg transition cursor-pointer"
                title="Imprimir ou Salvar PDF"
              >
                <Printer className="w-4 h-4" />
              </button>

              {confirmReset ? (
                <div className="flex items-center gap-1 bg-red-950/90 border border-red-700 rounded-lg px-2 py-1">
                  <button
                    type="button"
                    onClick={handleResetConfirm}
                    className="text-xs font-bold text-white bg-red-600 hover:bg-red-500 px-2 py-1 rounded cursor-pointer"
                  >
                    Limpar
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="text-xs text-slate-200 hover:text-white px-1.5 py-1 cursor-pointer"
                    title="Cancelar limpeza"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs sm:text-sm font-medium bg-emerald-900 hover:bg-red-900/80 text-emerald-200 hover:text-white border border-emerald-700 rounded-lg transition cursor-pointer"
                  title="Limpar formulário"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}


            </div>
          </div>
        </header>

        {feedback && (
          <div
            className={`text-xs sm:text-sm font-medium py-2.5 px-4 text-center flex items-center justify-center gap-2 shadow-sm ${
              feedback.type === 'error'
                ? 'bg-red-700 text-white'
                : 'bg-emerald-700 text-white'
            }`}
          >
            {feedback.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-red-200 shrink-0" />
            ) : (
              <CloudCheck className="w-4 h-4 text-amber-300 shrink-0" />
            )}
            <span>{feedback.message}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="ml-2 p-0.5 rounded hover:bg-black/15 cursor-pointer"
              aria-label="Fechar aviso"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {isEditingExisting && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5">
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-amber-950">
              <div className="flex items-center gap-2 font-medium">
                <Pencil className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  Editando registro existente{' '}
                  {form.numeroRegistro ? `#${form.numeroRegistro}` : ''} (
                  {formatDateBR(form.dataTurno)} — {form.periodo})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveReport(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg transition cursor-pointer disabled:opacity-60"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  Salvar como Novo Registro
                </button>
                <button
                  type="button"
                  onClick={handleExitEditMode}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-semibold rounded-lg transition cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Sair da Edição
                </button>
              </div>
            </div>
          </div>
        )}

        <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 bg-white">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="text-xs font-medium text-slate-500">
                {openCount} de {SECTION_KEYS.length} seções abertas
              </span>
              <button
                type="button"
                onClick={() => setAllSections(!allSectionsOpen)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-900 bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 rounded-lg shadow-2xs transition cursor-pointer"
              >
                <ChevronsUpDown className="w-3.5 h-3.5 text-emerald-700" />
                <span>{allSectionsOpen ? 'Recolher todas' : 'Expandir todas'}</span>
              </button>
            </div>

            <CollapsibleSection
              title="1. Identificação do Turno"
              icon={
                <Clock
                  className={`w-5 h-5 shrink-0 ${
                    section1HasError ? 'text-red-600' : 'text-emerald-700'
                  }`}
                />
              }
              isOpen={openSections.turno}
              onToggle={() => toggleSection('turno')}
              hasError={section1HasError}
              summary={
                section1HasError ? (
                  <span className="inline-flex items-center justify-center min-w-[124px] sm:min-w-[176px] h-10 px-3 rounded-[4px] text-xs font-semibold bg-red-100 text-red-800 border border-red-200 whitespace-nowrap">
                    Campos obrigatórios
                  </span>
                ) : (
                  <span className="hidden sm:inline-flex items-center justify-center min-w-[176px] max-w-[220px] h-10 px-3 rounded-[4px] text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200 truncate">
                    {form.turno || 'Turno'}
                    {form.editorLt?.trim() ? ` • LT: ${form.editorLt.trim()}` : ''}
                  </span>
                )
              }
              rightSlot={
                <span
                  aria-label="Data automática"
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-3 rounded-[4px] bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 whitespace-nowrap"
                >
                  <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                  <span>{formatDateBR(form.dataTurno)}</span>
                </span>
              }
            >
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                    Selecionar Turno <span className="text-red-600">*</span>
                  </label>
                  <div
                    role="group"
                    aria-label="Selecionar Turno"
                    aria-required="true"
                    tabIndex={-1}
                    data-required-invalid={
                      showValidationErrors && validationErrors.turno ? 'true' : undefined
                    }
                    className={`grid grid-cols-1 sm:grid-cols-3 gap-2 ${
                      showValidationErrors && validationErrors.turno
                        ? 'p-1.5 -m-1.5 rounded-lg border border-red-400 bg-red-50/40'
                        : ''
                    }`}
                  >
                    {SHIFT_OPTIONS.map((opt) => {
                      const active =
                        (form.turno || '').trim().toUpperCase() === opt.label;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              turno: opt.label,
                              horarioTurno: opt.hours,
                              periodo: composeShiftPeriod(opt.label, opt.hours),
                            }))
                          }
                          className={`px-3 py-2.5 rounded-xl border text-left transition cursor-pointer ${
                            active
                              ? 'bg-emerald-900 border-emerald-900 text-white shadow-xs'
                              : showValidationErrors && validationErrors.turno
                                ? 'bg-white border-red-300 text-slate-700 hover:border-red-500'
                                : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-emerald-500'
                          }`}
                        >
                          <div className="text-xs font-bold">{opt.label}</div>
                          <div
                            className={`text-[11px] ${
                              active ? 'text-amber-300 font-medium' : 'text-slate-500'
                            }`}
                          >
                            {opt.hours}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  {showValidationErrors && validationErrors.turno && (
                    <p className="mt-1.5 text-xs font-medium text-red-600">
                      Selecione um turno.
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label
                      htmlFor="campo-supervisao"
                      className="block text-xs font-semibold text-slate-600 mb-1"
                    >
                      Supervisão <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="campo-supervisao"
                      type="text"
                      required
                      aria-required="true"
                      aria-invalid={showValidationErrors && validationErrors.supervisao}
                      data-required-invalid={
                        showValidationErrors && validationErrors.supervisao
                          ? 'true'
                          : undefined
                      }
                      value={form.supervisao ?? ''}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, supervisao: e.target.value }))
                      }
                      className={`w-full px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 ${
                        showValidationErrors && validationErrors.supervisao
                          ? 'border-red-500 bg-red-50/40 focus:ring-red-500'
                          : 'border-slate-300 focus:ring-emerald-600'
                      }`}
                    />
                    {showValidationErrors && validationErrors.supervisao && (
                      <p className="mt-1 text-xs font-medium text-red-600">
                        Campo obrigatório
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="campo-lider-turno"
                      className="block text-xs font-semibold text-slate-600 mb-1"
                    >
                      Líder de Turno (LT) <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="campo-lider-turno"
                      type="text"
                      required
                      aria-required="true"
                      aria-invalid={showValidationErrors && validationErrors.editorLt}
                      data-required-invalid={
                        showValidationErrors && validationErrors.editorLt
                          ? 'true'
                          : undefined
                      }
                      value={form.editorLt ?? ''}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          editorLt: e.target.value,
                          liderServico: e.target.value,
                        }))
                      }
                      className={`w-full px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 ${
                        showValidationErrors && validationErrors.editorLt
                          ? 'border-red-500 bg-red-50/40 focus:ring-red-500'
                          : 'border-slate-300 focus:ring-emerald-600'
                      }`}
                    />
                    {showValidationErrors && validationErrors.editorLt && (
                      <p className="mt-1 text-xs font-medium text-red-600">
                        Campo obrigatório
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="campo-editor"
                      className="block text-xs font-semibold text-slate-600 mb-1"
                    >
                      Editor <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="campo-editor"
                      type="text"
                      required
                      aria-required="true"
                      aria-invalid={showValidationErrors && validationErrors.editor}
                      data-required-invalid={
                        showValidationErrors && validationErrors.editor
                          ? 'true'
                          : undefined
                      }
                      value={form.editor ?? ''}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, editor: e.target.value }))
                      }
                      className={`w-full px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 ${
                        showValidationErrors && validationErrors.editor
                          ? 'border-red-500 bg-red-50/40 focus:ring-red-500'
                          : 'border-slate-300 focus:ring-emerald-600'
                      }`}
                    />
                    {showValidationErrors && validationErrors.editor && (
                      <p className="mt-1 text-xs font-medium text-red-600">
                        Campo obrigatório
                      </p>
                    )}
                  </div>
                </div>
            </CollapsibleSection>

            <CollapsibleSection
              title="2. Efetivo"
              icon={<Users className="w-5 h-5 text-emerald-700 shrink-0" />}
              isOpen={openSections.efetivo}
              onToggle={() => toggleSection('efetivo')}
              summary={
                (form.ausencias?.length ?? 0) > 0 ? (
                  <span className="inline-flex items-center justify-center w-[124px] sm:w-[176px] h-10 px-2 rounded-[4px] text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200 whitespace-nowrap">
                    Ausências: {form.ausencias?.length ?? 0}
                  </span>
                ) : (
                  <span className="inline-flex items-center justify-center w-[124px] sm:w-[176px] h-10 px-2 rounded-[4px] text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200 whitespace-nowrap">
                    Sem ausências
                  </span>
                )
              }
            >
              <AbsenceListManager
                items={form.ausencias ?? []}
                onChange={(updated) =>
                  setForm((prev) => ({
                    ...prev,
                    ausencias: updated,
                    ausencia: updated.length > 0 ? 'sim' : 'nao',
                  }))
                }
              />
            </CollapsibleSection>

            <CollapsibleSection
              title="3. Permissões de Trabalho (PT's)"
              icon={<ClipboardCheck className="w-5 h-5 text-emerald-700 shrink-0" />}
              isOpen={openSections.pts}
              onToggle={() => toggleSection('pts')}
              summary={
                (form.ptsLista?.length ?? 0) > 0 ? (
                  <span className="inline-flex items-center justify-center w-[124px] sm:w-[176px] h-10 px-2 rounded-[4px] text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200 whitespace-nowrap">
                    {form.ptsLista?.length ?? 0}{' '}
                    {(form.ptsLista?.length ?? 0) === 1 ? 'PT' : 'PTs'}
                  </span>
                ) : (
                  <span className="inline-flex items-center justify-center w-[124px] sm:w-[176px] h-10 px-2 rounded-[4px] text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200 whitespace-nowrap">
                    Nenhuma PT
                  </span>
                )
              }
            >
              <WorkPermitListManager
                items={form.ptsLista ?? []}
                onChange={(updated) =>
                  setForm((prev) => ({
                    ...prev,
                    ptsLista: updated,
                    ptsEmitidas: String(updated.length),
                    tevePts: updated.length > 0 ? 'sim' : 'nao',
                  }))
                }
              />
            </CollapsibleSection>

            <CollapsibleSection
              title="4. Segurança Operacional e Meio Ambiente"
              icon={<ShieldAlert className="w-5 h-5 text-amber-600 shrink-0" />}
              isOpen={openSections.seguranca}
              onToggle={() => toggleSection('seguranca')}
              summary={
                (form.vazamentosLista?.length ?? 0) > 0 ? (
                  <span className="inline-flex items-center justify-center w-[124px] sm:w-[176px] h-10 px-2 rounded-[4px] text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200 whitespace-nowrap">
                    Vazamento ({form.vazamentosLista?.length ?? 0})
                  </span>
                ) : (
                  <span className="inline-flex items-center justify-center w-[124px] sm:w-[176px] h-10 px-2 rounded-[4px] text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200 whitespace-nowrap">
                    Sem vazamento
                  </span>
                )
              }
            >
              <JetLeakListManager
                items={form.vazamentosLista ?? []}
                onChange={(updated) =>
                  setForm((prev) => ({
                    ...prev,
                    vazamentosLista: updated,
                    vazamentoJet: updated.length > 0 ? 'sim' : 'nao',
                    teveVazamento: updated.length > 0,
                    detalheVazamento: updated
                      .map((item) => formatJetLeakDetails(item))
                      .join('\n'),
                    usouMantas: updated.some((item) => Boolean(item.usouMantas)),
                    detalheMantas: updated
                      .filter((item) => item.usouMantas && item.qtdMantas?.trim())
                      .map((item) => item.qtdMantas!.trim())
                      .join(', '),
                    ocorrenciaTurno: updated
                      .map((item) => item.observacoes?.trim())
                      .filter(Boolean)
                      .join('\n'),
                  }))
                }
              />
            </CollapsibleSection>

            <CollapsibleSection
              title="5. Status Frotas"
              icon={<Truck className="w-5 h-5 text-emerald-700 shrink-0" />}
              isOpen={openSections.frotas}
              onToggle={() => toggleSection('frotas')}
              contentClassName="space-y-6"
              summary={(() => {
                const totalFrotas =
                  form.frotasForaServico.length +
                  form.frotasHibernacao.length +
                  form.frotasLiberadas.length;
                if (totalFrotas === 0) {
                  return (
                    <span className="inline-flex items-center justify-center w-[124px] sm:w-[176px] h-10 px-2 rounded-[4px] text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200 whitespace-nowrap">
                      0 registros
                    </span>
                  );
                }
                return (
                  <span className="inline-flex items-center justify-center w-[124px] sm:w-[176px] h-10 px-2 rounded-[4px] text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200 whitespace-nowrap">
                    <span className="sm:hidden">
                      {totalFrotas} {totalFrotas === 1 ? 'registro' : 'registros'}
                    </span>
                    <span className="hidden sm:inline">
                      Fora: {form.frotasForaServico.length} • Hib.:{' '}
                      {form.frotasHibernacao.length} • Lib.:{' '}
                      {form.frotasLiberadas.length}
                    </span>
                  </span>
                );
              })()}
            >
                <FleetListManager
                  title="Fora de Serviço"
                  badgeColor="amber"
                  formId="fleet-out-of-service-form"
                  showRegistrationTime
                  prefixMask="srv-1234"
                  prefixPlaceholder="SRV-1234"
                  descriptionLabel="Observações"
                  descriptionPlaceholder="Observações"
                  reasonOptions={[
                    'Mecânica',
                    'Elétrica',
                    'Borracharia',
                    'Módulo Abastec.',
                    'Teste',
                    'Outros',
                  ]}
                  items={form.frotasForaServico}
                  onChange={(updated) =>
                    setForm((prev) => ({ ...prev, frotasForaServico: updated }))
                  }
                />

                <hr className="border-slate-100" />

                <FleetListManager
                  title="Em Hibernação"
                  badgeColor="sky"
                  formId="fleet-hibernation-form"
                  showRegistrationTime
                  useDateRange
                  prefixMask="srv-1234"
                  prefixPlaceholder="SRV-1234"
                  descriptionLabel="Observações"
                  descriptionPlaceholder="Observações"
                  items={form.frotasHibernacao}
                  onChange={(updated) =>
                    setForm((prev) => ({ ...prev, frotasHibernacao: updated }))
                  }
                />

                <hr className="border-slate-100" />

                <FleetListManager
                  title="Liberado"
                  badgeColor="emerald"
                  formId="fleet-released-form"
                  showRegistrationTime
                  showObservations
                  prefixMask="srv-1234"
                  prefixPlaceholder="SRV-1234"
                  reasonLabel="Setor"
                  descriptionLabel="Responsável"
                  descriptionPlaceholder=""
                  descriptionMaxLength={15}
                  reasonOptions={[
                    'Mecânica',
                    'Elétrica',
                    'Borracharia',
                    'Módulo Abastec.',
                    'Teste',
                    'Hibernação',
                    'Outros',
                  ]}
                  items={form.frotasLiberadas}
                  onChange={(updated) =>
                    setForm((prev) => ({ ...prev, frotasLiberadas: updated }))
                  }
                />
            </CollapsibleSection>

            <CollapsibleSection
              title="6. Ocorrências"
              icon={
                <FileText
                  className={`w-5 h-5 shrink-0 ${
                    section6HasError ? 'text-red-600' : 'text-emerald-700'
                  }`}
                />
              }
              isOpen={openSections.ocorrencias}
              onToggle={() => toggleSection('ocorrencias')}
              required
              hasError={section6HasError}
              summary={
                form.observacoesExtra.trim() ? (
                  <span className="inline-flex items-center justify-center w-[124px] sm:w-[176px] h-10 px-2 rounded-[4px] text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200 whitespace-nowrap">
                    Preenchida
                  </span>
                ) : section6HasError ? (
                  <span className="inline-flex items-center justify-center w-[124px] sm:w-[176px] h-10 px-2 rounded-[4px] text-xs font-semibold bg-red-100 text-red-800 border border-red-200 whitespace-nowrap">
                    Obrigatório
                  </span>
                ) : (
                  <span className="inline-flex items-center justify-center w-[124px] sm:w-[176px] h-10 px-2 rounded-[4px] text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200 whitespace-nowrap">
                    Obrigatório
                  </span>
                )
              }
            >
              <div>
                <textarea
                  rows={2}
                  required
                  aria-label="Ocorrências"
                  aria-required="true"
                  aria-invalid={section6HasError}
                  data-required-invalid={section6HasError ? 'true' : undefined}
                  value={form.observacoesExtra}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, observacoesExtra: e.target.value }))
                  }
                  placeholder="Outras observações pontuais para constar antes do encerramento..."
                  className={`w-full px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 ${
                    section6HasError
                      ? 'border-red-500 bg-red-50/40 focus:ring-red-500'
                      : 'border-slate-300 focus:ring-emerald-600'
                  }`}
                />
                {section6HasError && (
                  <p className="mt-1 text-xs font-medium text-red-600">
                    Campo obrigatório
                  </p>
                )}
              </div>
            </CollapsibleSection>
          </div>
        </main>

        {!isPreviewOpen && (
          <button
            type="button"
            onClick={() => setIsPreviewOpen(true)}
            aria-label="Abrir pré-visualização"
            className="no-print hidden md:flex fixed right-0 top-1/2 -translate-y-1/2 z-30 items-center gap-1.5 pl-2.5 pr-2 py-3 rounded-l-xl bg-emerald-950 hover:bg-emerald-900 text-white border border-r-0 border-emerald-800 shadow-lg transition cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4 text-amber-400" />
            <span className="[writing-mode:vertical-rl] rotate-180 text-xs font-semibold tracking-wide uppercase">
              Prévia
            </span>
          </button>
        )}

        <div
          aria-hidden={!isPreviewOpen}
          className={`fixed inset-0 z-40 transition-opacity duration-200 ${
            isPreviewOpen
              ? 'opacity-100 pointer-events-auto'
              : 'opacity-0 pointer-events-none'
          }`}
        >
          <div
            onClick={() => {
              setIsPreviewOpen(false);
              setIsPreviewFullscreen(false);
              setManualZoom(null);
              setShareMenuOpen(false);
            }}
            className="absolute inset-0 bg-slate-950/35 backdrop-blur-[1px]"
          />

          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Pré-visualização do relatório"
            className={`fixed top-0 right-0 z-50 h-full w-full bg-white text-slate-900 border-l border-slate-200 shadow-2xl flex flex-col transition-all duration-300 ease-out ${
              isPreviewFullscreen ? 'max-w-none' : 'max-w-xl'
            } ${isPreviewOpen ? 'translate-x-0' : 'translate-x-full'}`}
          >
            <div className="px-4 py-3 bg-white border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-emerald-800 shrink-0" />
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700 truncate">
                  Pré-visualização
                </span>
                <span className="text-[11px] font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded-[4px] shrink-0">
                  A4
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <div className="inline-flex items-center bg-slate-100 border border-slate-200 rounded-[4px] p-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      setManualZoom(
                        Math.max(0.35, Number((previewScale - 0.15).toFixed(2)))
                      )
                    }
                    title="Diminuir zoom"
                    aria-label="Diminuir zoom"
                    className="p-1 text-slate-600 hover:text-slate-900 hover:bg-white rounded-[4px] transition cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setManualZoom(null)}
                    title="Ajustar à largura"
                    className="px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:text-emerald-800 tabular-nums cursor-pointer"
                  >
                    {Math.round(previewScale * 100)}%
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setManualZoom(
                        Math.min(1.5, Number((previewScale + 0.15).toFixed(2)))
                      )
                    }
                    title="Aumentar zoom"
                    aria-label="Aumentar zoom"
                    className="p-1 text-slate-600 hover:text-slate-900 hover:bg-white rounded-[4px] transition cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsPreviewFullscreen((prev) => !prev);
                    setManualZoom(null);
                  }}
                  aria-label={
                    isPreviewFullscreen
                      ? 'Sair da tela cheia'
                      : 'Visualizar em tela cheia'
                  }
                  title={
                    isPreviewFullscreen
                      ? 'Sair da tela cheia'
                      : 'Visualizar em tela cheia'
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] border text-xs font-semibold transition cursor-pointer ${
                    isPreviewFullscreen
                      ? 'bg-emerald-900 border-emerald-900 text-white hover:bg-emerald-800'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-900'
                  }`}
                >
                  {isPreviewFullscreen ? (
                    <Minimize2 className="w-3.5 h-3.5" />
                  ) : (
                    <Maximize2 className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">
                    {isPreviewFullscreen ? 'Reduzir' : 'Tela cheia'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsPreviewOpen(false);
                    setIsPreviewFullscreen(false);
                    setManualZoom(null);
                    setShareMenuOpen(false);
                  }}
                  aria-label="Fechar pré-visualização"
                  className="p-1.5 rounded-[4px] text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div
              ref={previewContainerRef}
              className="flex-1 p-3 sm:p-5 overflow-auto bg-slate-200/75 flex flex-col"
            >
              <div
                className="mx-auto my-auto shrink-0 relative"
                style={{
                  width: `${Math.round(794 * previewScale)}px`,
                  height: `${Math.round(previewSheetHeight * previewScale)}px`,
                }}
              >
                <div
                  ref={previewSheetRef}
                  style={{
                    width: '794px',
                    minHeight: '1123px',
                    transform: `scale(${previewScale})`,
                    transformOrigin: 'top left',
                  }}
                  className="bg-white shadow-md ring-1 ring-slate-300/80 rounded-[4px] flex flex-col justify-between overflow-hidden"
                >
                  <div className="shrink-0 select-none pointer-events-none">
                    <div className="relative w-full">
                      <div className="relative w-full aspect-[896/48] overflow-hidden">
                        <img
                          src="/assets/aistudio/papel_timbrado_vibra_3711311a.jpeg"
                          alt="Faixa decorativa Papel Timbrado Vibra"
                          className="absolute top-0 left-0 w-full h-auto max-w-none block"
                        />
                        <div className="absolute inset-y-0 left-0 w-[31%] bg-white" />
                      </div>
                      <div className="absolute left-12 top-1.5">
                        <img
                          src="/assets/vibra-logo.png"
                          alt="Vibra Energia"
                          className="h-9 w-auto object-contain block"
                        />
                      </div>
                    </div>
                    <div className="mx-12 mt-2.5 border-b border-emerald-900/25" />
                  </div>

                  <div className="flex-1 px-12 pt-5 pb-8">
                    <h3 className="text-center font-bold text-[15px] tracking-wide uppercase text-slate-900 mb-5">
                      LIVRO DE OCORRÊNCIA DIGITAL — RELATÓRIO DE TURNO
                    </h3>
                    <pre className="whitespace-pre-wrap font-mono-report text-[13.5px] leading-[1.6] text-slate-800">
                      {formattedOutput}
                    </pre>
                  </div>

                  <div className="relative w-full aspect-[896/90] overflow-hidden shrink-0 select-none pointer-events-none">
                    <img
                      src="/assets/aistudio/papel_timbrado_vibra_3711311a.jpeg"
                      alt="Rodapé Papel Timbrado Vibra"
                      className="absolute bottom-0 left-0 w-full h-auto max-w-none block"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="p-4 bg-white border-t border-slate-200 shrink-0">
              <div className="grid grid-cols-2 gap-2.5 max-w-xl mx-auto">
                <button
                  type="button"
                  disabled={Boolean(pdfAction)}
                  onClick={() => void handleDownloadPdf()}
                  className={`py-3 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer shadow-xs disabled:opacity-70 disabled:cursor-wait ${
                    pdfSavedDone
                      ? 'bg-emerald-700 text-white'
                      : 'bg-emerald-950 hover:bg-emerald-900 text-white'
                  }`}
                >
                  {pdfAction === 'save' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      <span>Gerando...</span>
                    </>
                  ) : pdfSavedDone ? (
                    <>
                      <Check className="w-4 h-4 shrink-0" />
                      <span>PDF Salvo!</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4 shrink-0" />
                      <span>Salvar PDF</span>
                    </>
                  )}
                </button>

                <div ref={shareMenuRef} className="relative">
                  {shareMenuOpen && (
                    <div
                      role="menu"
                      aria-label="Opções de compartilhamento"
                      className="absolute bottom-full right-0 mb-2 w-60 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden z-30"
                    >
                      <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Compartilhar PDF via
                      </div>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void handleShareWhatsApp()}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-emerald-50 flex items-center gap-3 transition cursor-pointer"
                      >
                        <span className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                          <MessageCircle className="w-4 h-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-slate-900 leading-tight">
                            WhatsApp
                          </span>
                          <span className="block text-[11px] text-slate-500 leading-tight mt-0.5">
                            Enviar PDF no WhatsApp
                          </span>
                        </span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void handleShareEmail()}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-amber-50 border-t border-slate-100 flex items-center gap-3 transition cursor-pointer"
                      >
                        <span className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                          <Mail className="w-4 h-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-slate-900 leading-tight">
                            E-mail
                          </span>
                          <span className="block text-[11px] text-slate-500 leading-tight mt-0.5">
                            Preparar PDF por e-mail
                          </span>
                        </span>
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={Boolean(pdfAction)}
                    aria-expanded={shareMenuOpen}
                    aria-haspopup="menu"
                    onClick={() => setShareMenuOpen((prev) => !prev)}
                    className={`w-full py-3 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer shadow-xs disabled:opacity-70 disabled:cursor-wait ${
                      copied
                        ? 'bg-emerald-700 text-white'
                        : 'bg-amber-400 hover:bg-amber-300 text-emerald-950'
                    }`}
                  >
                    {pdfAction === 'whatsapp' || pdfAction === 'email' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        <span>Preparando...</span>
                      </>
                    ) : copied ? (
                      <>
                        <Check className="w-4 h-4 shrink-0" />
                        <span>Pronto!</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="w-4 h-4 shrink-0" />
                        <span>Compartilhar</span>
                        <ChevronUp
                          className={`w-4 h-4 shrink-0 transition-transform ${
                            shareMenuOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>

      <PrintSheet form={form} />

      <HistoryModal
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        onLoadFull={(report) => {
          setForm(report);
          setShowValidationErrors(false);
          setOpenSections({
            turno: true,
            efetivo: (report.ausencias?.length ?? 0) > 0,
            pts: (report.ptsLista?.length ?? 0) > 0,
            seguranca:
              (report.vazamentosLista?.length ?? 0) > 0 ||
              Boolean(report.teveVazamento),
            frotas:
              report.frotasForaServico.length +
                report.frotasHibernacao.length +
                (report.frotasLiberadas?.length ?? 0) >
              0,
            ocorrencias: Boolean(report.observacoesExtra.trim()),
          });
          showFeedback(
            'success',
            `Registro ${report.numeroRegistro ? `#${report.numeroRegistro} ` : ''}carregado para edição.`
          );
        }}
        onLoadAsNew={handleLoadAsNewBase}
        onLoadFleetsOnly={handleLoadFleetsOnly}
      />
    </>
  );
}

export default App;
