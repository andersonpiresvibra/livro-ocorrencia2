import React from 'react';
import { ShiftReportForm } from '../types/report';
import { generateFormattedReport } from '../utils/formatReport';

interface PrintSheetProps {
  form: ShiftReportForm;
}

export const PrintSheet: React.FC<PrintSheetProps> = ({ form }) => {
  const plainText = generateFormattedReport(form, 'plain', {
    includeTitle: false,
  });

  return (
    <div className="hidden print-only print-letterhead-page bg-white text-slate-900 min-h-[297mm] w-full flex-col justify-between">
      <div className="shrink-0">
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
        <div className="border-b border-emerald-900/25 pb-2.5 mb-5 flex items-end justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-900">
              Registro Oficial de Passagem de Turno
              {form.numeroRegistro ? ` • Registro #${form.numeroRegistro}` : ''}
            </p>
          </div>
          <div className="text-right text-[11px] text-slate-500">
            Gerado em {new Date().toLocaleString('pt-BR')}
          </div>
        </div>

        <h3 className="text-center font-bold text-[15px] tracking-wide uppercase text-slate-900 mb-5">
          LIVRO DE OCORRÊNCIA DIGITAL — RELATÓRIO DE TURNO
        </h3>

        <pre className="whitespace-pre-wrap font-mono-report text-sm leading-relaxed text-slate-900">
          {plainText}
        </pre>
      </div>

      <div className="relative w-full aspect-[896/90] overflow-hidden shrink-0">
        <img
          src="/assets/aistudio/papel_timbrado_vibra_3711311a.jpeg"
          alt="Rodapé Papel Timbrado Vibra"
          className="absolute bottom-0 left-0 w-full h-auto max-w-none block"
        />
      </div>
    </div>
  );
};
