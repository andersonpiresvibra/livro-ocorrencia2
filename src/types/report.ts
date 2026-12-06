export interface FleetItem {
  id: string;
  prefixo: string;
  motivo: string;
  dataInicial?: string;
  dataFim?: string;
  descricao?: string;
  horaRegistro?: string;
  observacoes?: string;
}

export type AbsenceReasonType =
  | 'atestado'
  | 'sem_justificativa'
  | 'saida_turno';

export interface AbsenceItem {
  id: string;
  nome: string;
  motivo: AbsenceReasonType;
  horarioSaida?: string;
  observacao?: string;
}

export interface WorkPermitItem {
  id: string;
  numero: string;
  local?: string;
  descricao?: string;
  emissor?: string;
}

export interface JetLeakItem {
  id: string;
  local: string;
  detalheLocal?: string;
  frota?: string;
  operador?: string;
  usouMantas?: boolean;
  qtdMantas?: string;
  horaFato?: string;
  observacoes?: string;
}

export interface ShiftReportForm {
  id?: string;
  numeroRegistro?: number;
  periodo: string;
  turno?: string;
  horarioTurno?: string;
  supervisao?: string;
  editorLt?: string;
  editor?: string;
  dataTurno: string;
  seniores: string;
  ausencia?: 'sim' | 'nao' | null;
  ausencias?: AbsenceItem[];
  efetivo?: string;
  tevePts?: 'sim' | 'nao' | null;
  ptsLista?: WorkPermitItem[];
  ptsEmitidas: string;
  vazamentoJet?: 'sim' | 'nao' | null;
  vazamentosLista?: JetLeakItem[];
  vazamentoLocal?: string;
  vazamentoExemplo?: string;
  vazamentoFrota?: string;
  vazamentoOperador?: string;
  vazamentoUsoMantas?: 'sim' | 'nao' | null;
  vazamentoQtdMantas?: string;
  vazamentoHoraFato?: string;
  teveVazamento: boolean;
  detalheVazamento: string;
  usouMantas: boolean;
  detalheMantas: string;
  ocorrenciaTurno: string;
  frotasForaServico: FleetItem[];
  frotasHibernacao: FleetItem[];
  frotasLiberadas: FleetItem[];
  observacoesExtra: string;
  liderServico: string;
}

export interface ShiftReportDBRow {
  id: string;
  numero_registro?: number;
  created_at: string;
  updated_at: string;
  periodo: string;
  data_turno: string;
  seniores: string;
  pts_emitidas: string;
  teve_vazamento: boolean;
  detalhe_vazamento: string;
  usou_mantas: boolean;
  detalhe_mantas: string;
  ocorrencia_turno: string;
  frotas_fora_servico: FleetItem[];
  frotas_hibernacao: FleetItem[];
  frotas_liberadas?: FleetItem[];
  observacoes_extra: string;
  lider_servico: string;
}

export interface UserProfile {
  id?: string;
  nome: string;
  sobrenome: string;
  nomeGuerra: string;
  email: string;
  funcao: string;
  avatarUrl: string;
}

export interface UserProfileDBRow {
  id: string;
  created_at: string;
  updated_at: string;
  nome: string;
  sobrenome: string;
  nome_guerra: string;
  email: string;
  funcao: string;
  avatar_url: string;
}
