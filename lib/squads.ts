// Camada operacional / Squads — rótulos, cores e ordenação.
// Os enums do Prisma usam_underscore; aqui ficam os rótulos com acento/espaço
// e as cores (classes Tailwind) usadas nos badges do painel de Squads.
import type { ClientStatus, Priority, ItemStatus } from '@prisma/client'

export const STATUS_LABELS: Record<ClientStatus, string> = {
  FALTA_CRIATIVO: 'FALTA CRIATIVO',
  SUBIR_VIDEO: 'SUBIR VIDEO',
  REDUZIR_VERBA: 'REDUZIR VERBA',
  ALERTA: 'ALERTA',
  URGENTE: 'URGENTE',
  RISCO: 'RISCO',
  SEM_SALDO: 'SEM SALDO',
  PEDIU_P_SAIR: 'PEDIU P/ SAIR',
  RESOLVIDO: 'RESOLVIDO',
  ENCERRADO: 'ENCERRADO',
}

// Ordem das colunas do kanban (mais crítico → resolvido)
export const STATUS_ORDER: ClientStatus[] = [
  'URGENTE',
  'RISCO',
  'SEM_SALDO',
  'PEDIU_P_SAIR',
  'ALERTA',
  'REDUZIR_VERBA',
  'FALTA_CRIATIVO',
  'SUBIR_VIDEO',
  'RESOLVIDO',
  'ENCERRADO',
]

// Cor do badge de status (texto / fundo / borda)
export const STATUS_COLORS: Record<ClientStatus, string> = {
  URGENTE: 'text-red-700 bg-red-50 border-red-200',
  RISCO: 'text-red-700 bg-red-50 border-red-200',
  SEM_SALDO: 'text-orange-700 bg-orange-50 border-orange-200',
  PEDIU_P_SAIR: 'text-rose-700 bg-rose-50 border-rose-200',
  ALERTA: 'text-amber-700 bg-amber-50 border-amber-200',
  REDUZIR_VERBA: 'text-amber-700 bg-amber-50 border-amber-200',
  FALTA_CRIATIVO: 'text-purple-700 bg-purple-50 border-purple-200',
  SUBIR_VIDEO: 'text-blue-700 bg-blue-50 border-blue-200',
  RESOLVIDO: 'text-green-700 bg-green-50 border-green-200',
  ENCERRADO: 'text-slate-600 bg-slate-100 border-slate-200',
}

// Status considerados "críticos" na Central de Operações
export const CRITICAL_STATUSES: ClientStatus[] = ['URGENTE', 'RISCO', 'SEM_SALDO', 'PEDIU_P_SAIR']

export const ALL_STATUSES = STATUS_ORDER

export const PRIORITY_LABELS: Record<Priority, string> = {
  LOW: 'Baixa',
  NORMAL: 'Normal',
  HIGH: 'Alta',
  CRITICAL: 'Crítica',
}

export const PRIORITY_COLORS: Record<Priority, string> = {
  LOW: 'text-slate-600 bg-slate-100 border-slate-200',
  NORMAL: 'text-blue-700 bg-blue-50 border-blue-200',
  HIGH: 'text-amber-700 bg-amber-50 border-amber-200',
  CRITICAL: 'text-red-700 bg-red-50 border-red-200',
}

export const PRIORITY_RANK: Record<Priority, number> = { CRITICAL: 0, HIGH: 1, NORMAL: 2, LOW: 3 }

export const ITEM_STATUS_LABELS: Record<ItemStatus, string> = {
  PENDING: 'Pendente',
  IN_PROGRESS: 'Em andamento',
  RESOLVED: 'Resolvida',
}

export function isValidStatus(s: unknown): s is ClientStatus {
  return typeof s === 'string' && (STATUS_ORDER as string[]).includes(s)
}

export function statusLabel(s: ClientStatus | null | undefined): string | null {
  return s ? STATUS_LABELS[s] : null
}
