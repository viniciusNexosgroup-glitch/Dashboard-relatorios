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

// Cor do badge/select de status (fundo sólido + texto escuro) — mapa idêntico ao painel de referência.
export const STATUS_COLORS: Record<ClientStatus, string> = {
  FALTA_CRIATIVO: 'bg-pink-200 text-pink-950',
  SUBIR_VIDEO: 'bg-amber-200 text-amber-950',
  REDUZIR_VERBA: 'bg-stone-300 text-stone-950',
  ALERTA: 'bg-yellow-200 text-yellow-950',
  URGENTE: 'bg-red-200 text-red-950',
  RISCO: 'bg-red-300 text-red-950',
  SEM_SALDO: 'bg-purple-200 text-purple-950',
  PEDIU_P_SAIR: 'bg-orange-200 text-orange-950',
  RESOLVIDO: 'bg-green-200 text-green-950',
  ENCERRADO: 'bg-gray-200 text-gray-800',
}

// Cor quando o cliente ainda não tem status ("Definir status")
export const STATUS_EMPTY_COLOR = 'bg-gray-100 text-gray-500'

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

// ---- Saúde do cliente (dias desde a última reunião) ----
// Regra do painel de referência: >20 dias (ou sem reunião) = Risco; 15–20 = Atenção; ≤14 = Saudável.
export type Health = 'RISCO' | 'ATENCAO' | 'SAUDAVEL'

export const HEALTH: Record<Health, { label: string; dot: string; text: string }> = {
  RISCO: { label: 'Risco', dot: 'bg-red-500', text: 'text-red-600' },
  ATENCAO: { label: 'Atenção', dot: 'bg-yellow-400', text: 'text-yellow-600' },
  SAUDAVEL: { label: 'Saudável', dot: 'bg-green-500', text: 'text-green-600' },
}

export function daysSince(date: string | Date | null | undefined, now: number = Date.now()): number | null {
  if (!date) return null
  const t = new Date(date).getTime()
  if (Number.isNaN(t)) return null
  return Math.floor((now - t) / 86400000)
}

export function healthFromMeeting(lastMeeting: string | Date | null | undefined, now: number = Date.now()): Health {
  const d = daysSince(lastMeeting, now)
  if (d === null) return 'RISCO'
  if (d > 20) return 'RISCO'
  if (d > 14) return 'ATENCAO'
  return 'SAUDAVEL'
}
