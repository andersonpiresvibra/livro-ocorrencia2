import { jsPDF } from 'jspdf';
import { ShiftReportForm } from '../types/report';
import {
  calculateDateRangePeriod,
  formatAbsenceReason,
  formatDateBR,
  formatJetLeakDetails,
  formatWorkPermitDetails,
  generateFormattedReport,
  getJetLeakLocationDetailLabel,
  parseShiftPeriod,
} from './formatReport';

const LETTERHEAD_SRC = '/assets/aistudio/papel_timbrado_vibra_3711311a.jpeg';
const LOGO_SRC = '/assets/vibra-logo.png';

const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;
const MARGIN_X_MM = 18;
const CONTENT_WIDTH_MM = A4_WIDTH_MM - MARGIN_X_MM * 2;
const CONTENT_START_Y_MM = 22;
const CONTENT_MAX_Y_MM = 270;

let cachedLetterheadDataUrl: string | null = null;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Não foi possível carregar o papel timbrado.'));
    img.src = src;
  });
}

async function getA4LetterheadDataUrl(): Promise<string | null> {
  if (cachedLetterheadDataUrl) return cachedLetterheadDataUrl;

  try {
    const [img, logoImg] = await Promise.all([
      loadImage(LETTERHEAD_SRC),
      loadImage(LOGO_SRC).catch(() => null),
    ]);
    const canvasWidth = 1240;
    const canvasHeight = 1754; // Exact A4 ratio at 150 DPI
    const canvas = document.createElement('canvas');
    canvas.width = canvasWidth;
    canvas.height = canvasHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Pure white A4 sheet
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);

    const srcW = img.naturalWidth || 896;
    const srcH = img.naturalHeight || 1200;

    // Top decorative green bar only (~4% of source height)
    const headerSrcH = Math.round(srcH * (48 / 1200));
    const headerDestH = Math.round((headerSrcH / srcW) * canvasWidth);
    ctx.drawImage(img, 0, 0, srcW, headerSrcH, 0, 0, canvasWidth, headerDestH);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, Math.round(canvasWidth * 0.31), headerDestH + 2);

    // Proportional Vibra logo aligned horizontally with the top green stripe
    const marginX = Math.round((MARGIN_X_MM / A4_WIDTH_MM) * canvasWidth);
    if (logoImg && logoImg.naturalHeight > 0) {
      const logoY = Math.round((2 / A4_HEIGHT_MM) * canvasHeight);
      const logoH = Math.round((9.5 / A4_HEIGHT_MM) * canvasHeight);
      const logoW = Math.round((logoImg.naturalWidth / logoImg.naturalHeight) * logoH);
      ctx.drawImage(logoImg, marginX, logoY, logoW, logoH);
    }

    // Dividing line beneath both letterhead arts
    const dividerY = Math.round((14.5 / A4_HEIGHT_MM) * canvasHeight);
    ctx.strokeStyle = 'rgba(6, 78, 59, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(marginX, dividerY);
    ctx.lineTo(canvasWidth - marginX, dividerY);
    ctx.stroke();

    // Bottom letterhead footer (~7.5% of source height) pinned to bottom at exact 1:1 aspect ratio
    const footerSrcH = Math.round(srcH * (90 / 1200));
    const footerSrcY = srcH - footerSrcH;
    const footerDestH = Math.round((footerSrcH / srcW) * canvasWidth);
    ctx.drawImage(
      img,
      0,
      footerSrcY,
      srcW,
      footerSrcH,
      0,
      canvasHeight - footerDestH,
      canvasWidth,
      footerDestH
    );

    cachedLetterheadDataUrl = canvas.toDataURL('image/jpeg', 0.94);
    return cachedLetterheadDataUrl;
  } catch {
    return null;
  }
}

function buildPdfFilename(form: ShiftReportForm): string {
  const datePart = (formatDateBR(form.dataTurno) || 'sem-data').replace(/\//g, '-');
  const shiftRaw = (form.periodo || 'turno')
    .split('(')[0]
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toUpperCase();
  const regPart = form.numeroRegistro ? `-Reg-${form.numeroRegistro}` : '';
  return `Relatorio-Turno-${datePart}-${shiftRaw || 'TURNO'}${regPart}.pdf`;
}

export async function generateReportPdfFile(form: ShiftReportForm): Promise<{
  file: File;
  blob: Blob;
  filename: string;
}> {
  const letterheadDataUrl = await getA4LetterheadDataUrl();
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const paintPageBackground = () => {
    if (letterheadDataUrl) {
      doc.addImage(letterheadDataUrl, 'JPEG', 0, 0, A4_WIDTH_MM, A4_HEIGHT_MM, undefined, 'FAST');
    }
  };

  paintPageBackground();
  let y = CONTENT_START_Y_MM;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > CONTENT_MAX_Y_MM) {
      doc.addPage();
      paintPageBackground();
      y = CONTENT_START_Y_MM;
    }
  };

  // Top metadata header row
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(6, 78, 59); // emerald-900
  const subtitle = `REGISTRO OFICIAL DE PASSAGEM DE TURNO${
    form.numeroRegistro ? ` • REGISTRO #${form.numeroRegistro}` : ''
  }`;
  doc.text(subtitle, MARGIN_X_MM, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139); // slate-500
  doc.text(`Gerado em ${new Date().toLocaleString('pt-BR')}`, A4_WIDTH_MM - MARGIN_X_MM, y, {
    align: 'right',
  });

  y += 2.8;
  doc.setDrawColor(16, 85, 62);
  doc.setLineWidth(0.35);
  doc.line(MARGIN_X_MM, y, A4_WIDTH_MM - MARGIN_X_MM, y);
  y += 8;

  // Main document title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(15, 23, 42); // slate-900
  doc.text(
    'LIVRO DE OCORRÊNCIA DIGITAL — RELATÓRIO DE TURNO',
    A4_WIDTH_MM / 2,
    y,
    { align: 'center' }
  );
  y += 9;

  const LINE_HEIGHT = 5.4;

  const addLabeledField = (label: string, value: string) => {
    const cleanValue = value.trim() || 'Não informado';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    const labelWithSpace = `${label} `;
    const labelWidth = doc.getTextWidth(labelWithSpace);

    const firstLineMaxWidth = CONTENT_WIDTH_MM - labelWidth;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(30, 41, 59);

    if (firstLineMaxWidth > 35) {
      const wrappedFirst = doc.splitTextToSize(cleanValue, firstLineMaxWidth) as string[];
      if (wrappedFirst.length === 1) {
        ensureSpace(LINE_HEIGHT);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(15, 23, 42);
        doc.text(labelWithSpace, MARGIN_X_MM, y);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(30, 41, 59);
        doc.text(wrappedFirst[0], MARGIN_X_MM + labelWidth, y);
        y += LINE_HEIGHT;
        return;
      }
    }

    const wrappedAll = doc.splitTextToSize(cleanValue, CONTENT_WIDTH_MM) as string[];
    ensureSpace(LINE_HEIGHT * (wrappedAll.length + 1));
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(label, MARGIN_X_MM, y);
    y += LINE_HEIGHT;

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(30, 41, 59);
    for (const line of wrappedAll) {
      ensureSpace(LINE_HEIGHT);
      doc.text(line, MARGIN_X_MM, y);
      y += LINE_HEIGHT;
    }
  };

  const addSectionTitle = (title: string) => {
    ensureSpace(LINE_HEIGHT * 2);
    y += 3;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(6, 78, 59);
    doc.text(title, MARGIN_X_MM, y);
    y += LINE_HEIGHT;
  };

  const addParagraph = (text: string) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(30, 41, 59);
    const paragraphs = text.split('\n');
    for (const para of paragraphs) {
      const lines = doc.splitTextToSize(para || ' ', CONTENT_WIDTH_MM) as string[];
      for (const line of lines) {
        ensureSpace(LINE_HEIGHT);
        doc.text(line, MARGIN_X_MM, y);
        y += LINE_HEIGHT;
      }
    }
  };

  const addFleetList = (
    items: ShiftReportForm['frotasForaServico'],
    emptyMessage: string,
    descLabel?: string,
    statusLabel?: string
  ) => {
    if (items.length === 0) {
      addParagraph(`- ${emptyMessage}`);
      return;
    }
    for (const item of items) {
      const timePart = item.horaRegistro?.trim() ? ` (${item.horaRegistro.trim()})` : '';
      const bulletPrefix = `- ${item.prefixo}${timePart}: `;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      const prefixWidth = doc.getTextWidth(bulletPrefix);
      doc.setFont('helvetica', 'normal');
      const descPart = item.descricao?.trim()
        ? ` — ${descLabel ? `${descLabel}: ` : ''}${item.descricao.trim()}`
        : '';
      const periodInfo = calculateDateRangePeriod(item.dataInicial, item.dataFim);
      const periodSuffix =
        periodInfo.label && !periodInfo.isInvalid ? ` (${periodInfo.label})` : '';
      const statusPart =
        item.dataInicial?.trim() || item.dataFim?.trim()
          ? item.dataInicial?.trim() && item.dataFim?.trim()
            ? `${formatDateBR(item.dataInicial.trim())} a ${formatDateBR(item.dataFim.trim())}${periodSuffix}`
            : item.dataInicial?.trim()
              ? `Início: ${formatDateBR(item.dataInicial.trim())}`
              : `Fim: ${formatDateBR(item.dataFim!.trim())}`
          : `${statusLabel ? `${statusLabel}: ` : ''}${item.motivo || ''}`;
      const reasonLines = doc.splitTextToSize(
        `${statusPart}${descPart}`,
        Math.max(CONTENT_WIDTH_MM - prefixWidth, 40)
      ) as string[];

      ensureSpace(LINE_HEIGHT * Math.max(reasonLines.length, 1));
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(bulletPrefix, MARGIN_X_MM, y);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(30, 41, 59);
      if (reasonLines.length > 0) {
        doc.text(reasonLines[0], MARGIN_X_MM + prefixWidth, y);
        y += LINE_HEIGHT;
        for (let i = 1; i < reasonLines.length; i++) {
          ensureSpace(LINE_HEIGHT);
          doc.text(reasonLines[i], MARGIN_X_MM + 4, y);
          y += LINE_HEIGHT;
        }
      } else {
        y += LINE_HEIGHT;
      }
      if (item.observacoes?.trim()) {
        addParagraph(`  Observações: ${item.observacoes.trim()}`);
      }
    }
  };

  const parsed = parseShiftPeriod(form.periodo);
  const turnoLabel =
    form.periodo?.trim() || (form.turno ?? parsed.turno).trim() || 'Não informado';
  const supervisao = (form.supervisao || '').trim();
  const liderTurnoLt = (form.editorLt || '').trim();
  const editor = (form.editor || '').trim();
  const efetivo = (form.efetivo || '').trim();
  const ausencias = form.ausencias ?? [];
  const hasAusencias = ausencias.length > 0 || form.ausencia === 'sim';
  const ausenciaTexto = hasAusencias ? `SIM${ausencias.length > 0 ? ` (${ausencias.length})` : ''}` : 'NÃO';
  const dataFormatada = formatDateBR(form.dataTurno) || 'Não informada';
  const vazamentosLista = form.vazamentosLista ?? [];
  const vazamentoTexto = (() => {
    if (vazamentosLista.length > 0) {
      return `SIM (${vazamentosLista.length})`;
    }
    if (form.vazamentoJet === 'sim') {
      const details: string[] = [];
      if (form.vazamentoLocal?.trim()) {
        details.push(`Local: ${form.vazamentoLocal.trim()}`);
      }
      if (form.vazamentoExemplo?.trim()) {
        const detailLabel = getJetLeakLocationDetailLabel(form.vazamentoLocal);
        details.push(`${detailLabel}: ${form.vazamentoExemplo.trim()}`);
      }
      if (form.vazamentoFrota?.trim()) {
        details.push(`Frota: ${form.vazamentoFrota.trim()}`);
      }
      if (form.vazamentoOperador?.trim()) {
        details.push(`Operador: ${form.vazamentoOperador.trim()}`);
      }
      if (form.vazamentoUsoMantas === 'sim') {
        const qtd = form.vazamentoQtdMantas?.trim();
        details.push(`Uso de mantas: SIM${qtd ? ` (${qtd})` : ''}`);
      } else if (form.vazamentoUsoMantas === 'nao') {
        details.push('Uso de mantas: NÃO');
      }
      if (form.vazamentoHoraFato?.trim()) {
        details.push(`Hr. Fato: ${form.vazamentoHoraFato.trim()}`);
      }
      return details.length > 0 ? `SIM — ${details.join(' | ')}` : 'SIM';
    }
    if (form.vazamentoJet === 'nao') {
      return 'NÃO';
    }
    return form.teveVazamento
      ? `SIM${form.detalheVazamento.trim() ? ` — ${form.detalheVazamento.trim()}` : ''}`
      : 'NÃO (Sem vazamento)';
  })();
  const vazamentoObs = form.ocorrenciaTurno.trim();

  addLabeledField('DATA:', dataFormatada);
  addLabeledField('TURNO:', turnoLabel);
  if (supervisao) {
    addLabeledField('SUPERVISÃO:', supervisao);
  }
  if (liderTurnoLt) {
    addLabeledField('LÍDER DE TURNO (LT):', liderTurnoLt);
  }
  if (editor) {
    addLabeledField('EDITOR:', editor);
  }

  y += 2.5;
  addLabeledField('AUSÊNCIA:', ausenciaTexto);
  if (hasAusencias) {
    if (ausencias.length > 0) {
      for (const item of ausencias) {
        const bulletPrefix = `- ${item.nome} — `;
        const reasonText = formatAbsenceReason(item);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        const prefixWidth = doc.getTextWidth(bulletPrefix);
        doc.setFont('helvetica', 'normal');
        const reasonLines = doc.splitTextToSize(
          reasonText,
          Math.max(CONTENT_WIDTH_MM - prefixWidth, 40)
        ) as string[];

        ensureSpace(LINE_HEIGHT * Math.max(reasonLines.length, 1));
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(15, 23, 42);
        doc.text(bulletPrefix, MARGIN_X_MM, y);

        doc.setFont('helvetica', 'normal');
        doc.setTextColor(30, 41, 59);
        if (reasonLines.length > 0) {
          doc.text(reasonLines[0], MARGIN_X_MM + prefixWidth, y);
          y += LINE_HEIGHT;
          for (let i = 1; i < reasonLines.length; i++) {
            ensureSpace(LINE_HEIGHT);
            doc.text(reasonLines[i], MARGIN_X_MM + 4, y);
            y += LINE_HEIGHT;
          }
        } else {
          y += LINE_HEIGHT;
        }
      }
    } else if (efetivo) {
      addSectionTitle('NOME DO COLABORADOR:');
      addParagraph(efetivo);
    }
  }

  y += 3;
  const ptsLista = form.ptsLista ?? [];
  const ptsResumo =
    ptsLista.length > 0
      ? `SIM (${ptsLista.length})`
      : form.ptsEmitidas.trim() && form.ptsEmitidas.trim() !== '0'
        ? form.ptsEmitidas.trim()
        : 'NÃO';
  addLabeledField("PT'S (PERMISSÕES DE TRABALHO):", ptsResumo);

  if (ptsLista.length > 0) {
    for (const item of ptsLista) {
      const bulletPrefix = `- PT ${item.numero} — `;
      const detailsText = formatWorkPermitDetails(item);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      const prefixWidth = doc.getTextWidth(bulletPrefix);
      doc.setFont('helvetica', 'normal');
      const detailLines = doc.splitTextToSize(
        detailsText,
        Math.max(CONTENT_WIDTH_MM - prefixWidth, 40)
      ) as string[];

      ensureSpace(LINE_HEIGHT * Math.max(detailLines.length, 1));
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(bulletPrefix, MARGIN_X_MM, y);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(30, 41, 59);
      if (detailLines.length > 0) {
        doc.text(detailLines[0], MARGIN_X_MM + prefixWidth, y);
        y += LINE_HEIGHT;
        for (let i = 1; i < detailLines.length; i++) {
          ensureSpace(LINE_HEIGHT);
          doc.text(detailLines[i], MARGIN_X_MM + 4, y);
          y += LINE_HEIGHT;
        }
      } else {
        y += LINE_HEIGHT;
      }
    }
  }

  addLabeledField('VAZAMENTO DE JET:', vazamentoTexto);

  if (vazamentosLista.length > 0) {
    for (const item of vazamentosLista) {
      const summaryLine = `- ${formatJetLeakDetails(item)}`;
      addParagraph(summaryLine);
      if (item.observacoes?.trim()) {
        addParagraph(`  Observações: ${item.observacoes.trim()}`);
      }
    }
  } else if (vazamentoObs) {
    addLabeledField('OBSERVAÇÕES (VAZAMENTO):', vazamentoObs);
  }

  addSectionTitle('FROTAS FORA DE SERVIÇO:');
  addFleetList(form.frotasForaServico, 'Nenhuma frota fora de serviço.');

  addSectionTitle('OBSERVAÇÕES — FROTAS EM HIBERNAÇÃO:');
  addFleetList(form.frotasHibernacao, 'Nenhuma frota em hibernação.');

  addSectionTitle('FROTAS LIBERADAS:');
  addFleetList(
    form.frotasLiberadas ?? [],
    'Nenhuma frota liberada.',
    'Responsável',
    'Setor'
  );

  if (form.observacoesExtra.trim()) {
    addSectionTitle('OBSERVAÇÕES ADICIONAIS:');
    addParagraph(form.observacoesExtra.trim());
  }

  const filename = buildPdfFilename(form);
  const blob = doc.output('blob');
  const file = new File([blob], filename, { type: 'application/pdf' });

  return { file, blob, filename };
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function openWhatsAppWithText(text: string) {
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
  const link = document.createElement('a');
  link.href = whatsappUrl;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function openEmailClient(subject: string, body: string) {
  const mailtoUrl = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const link = document.createElement('a');
  link.href = mailtoUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

async function tryNativeFileShare(
  file: File,
  title: string,
  text: string
): Promise<'shared' | 'cancelled' | 'unsupported'> {
  if (
    typeof navigator === 'undefined' ||
    typeof navigator.share !== 'function' ||
    typeof navigator.canShare !== 'function'
  ) {
    return 'unsupported';
  }

  const sharePayload: ShareData = {
    files: [file],
    title,
    text,
  };

  if (!navigator.canShare(sharePayload)) {
    return 'unsupported';
  }

  try {
    await navigator.share(sharePayload);
    return 'shared';
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'cancelled';
    }
    return 'unsupported';
  }
}

export async function downloadReportPdf(form: ShiftReportForm): Promise<{
  filename: string;
}> {
  const { blob, filename } = await generateReportPdfFile(form);
  triggerDownload(blob, filename);
  return { filename };
}

export async function shareReportPdfToWhatsApp(form: ShiftReportForm): Promise<{
  method: 'web-share' | 'download-and-whatsapp' | 'cancelled';
  filename: string;
}> {
  const { file, blob, filename } = await generateReportPdfFile(form);
  const dataFormatada = formatDateBR(form.dataTurno) || 'Sem data';
  const shareTitle = `Relatório de Turno — ${dataFormatada}`;
  const shareCaption = `Segue em anexo o Relatório de Turno em PDF (${form.periodo} — ${dataFormatada}).`;
  const whatsappText = generateFormattedReport(form, 'plain');

  const nativeResult = await tryNativeFileShare(file, shareTitle, shareCaption);
  if (nativeResult === 'shared') {
    return { method: 'web-share', filename };
  }
  if (nativeResult === 'cancelled') {
    return { method: 'cancelled', filename };
  }

  // Fallback for desktop / WhatsApp Web: download the PDF automatically + open WhatsApp ready to attach
  triggerDownload(blob, filename);

  if (navigator.clipboard?.writeText) {
    void navigator.clipboard.writeText(whatsappText).catch(() => undefined);
  }

  const fallbackMessage = `${shareCaption}\n\n${whatsappText}`;
  openWhatsAppWithText(fallbackMessage);

  return { method: 'download-and-whatsapp', filename };
}

export async function shareReportPdfByEmail(form: ShiftReportForm): Promise<{
  method: 'web-share' | 'download-and-email' | 'cancelled';
  filename: string;
}> {
  const { file, blob, filename } = await generateReportPdfFile(form);
  const dataFormatada = formatDateBR(form.dataTurno) || 'Sem data';
  const subject = `Relatório de Turno — ${dataFormatada} (${form.periodo || 'Turno'})`;
  const intro = `Olá,\n\nSegue em anexo o Relatório de Turno em PDF (${form.periodo} — ${dataFormatada}).`;
  const plainReport = generateFormattedReport(form, 'plain');

  const nativeResult = await tryNativeFileShare(file, subject, intro);
  if (nativeResult === 'shared') {
    return { method: 'web-share', filename };
  }
  if (nativeResult === 'cancelled') {
    return { method: 'cancelled', filename };
  }

  // Fallback for desktop: download the PDF + open email client with subject & report body ready to attach
  triggerDownload(blob, filename);
  openEmailClient(subject, `${intro}\n\n${plainReport}`);

  return { method: 'download-and-email', filename };
}
