/**
 * Painel da Ominis: lógica pura (busca, filtro, contagem) da lista de todas as lojas.
 * Sem React nem Firebase, para poder testar.
 */
import type { Acesso } from './lojas';
import { norm } from './normalize';

export type Plano = Acesso['plano'];
export type FiltroPlano = Plano | 'todos';

/** Ordem e nomes dos planos como aparecem na tela. */
export const PLANOS: { id: Plano; nome: string; grupo: string; tom: 'info' | 'ok' | 'warn' | 'neutral' }[] = [
  { id: 'teste', nome: 'Em teste', grupo: 'Em teste', tom: 'info' },
  { id: 'ativo', nome: 'Ativa', grupo: 'Ativas', tom: 'ok' },
  { id: 'atrasado', nome: 'Atrasada', grupo: 'Atrasadas', tom: 'warn' },
  { id: 'pausado', nome: 'Pausada', grupo: 'Pausadas', tom: 'neutral' },
];
export const nomePlano = (p: string) => PLANOS.find((x) => x.id === p)?.nome ?? p;
export const ehPlano = (p: string): p is Plano => PLANOS.some((x) => x.id === p);

/** Busca por nome, link ou e-mail do dono (sem acento, sem maiúscula). */
export function buscarLojas(lojas: Acesso[], busca: string): Acesso[] {
  const b = norm(busca).replace(/^(https?:\/\/)?(www\.)?orbitei\.com\.br\/?/, '');
  if (!b) return lojas;
  return lojas.filter((l) => norm(l.nome).includes(b) || l.id.includes(b) || norm(l.dono).includes(b));
}

/** Busca + filtro de plano, em ordem de nome. */
export function filtrarLojas(lojas: Acesso[], busca: string, plano: FiltroPlano): Acesso[] {
  return buscarLojas(lojas, busca)
    .filter((l) => plano === 'todos' || l.plano === plano)
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR') || a.id.localeCompare(b.id));
}

/** Números do topo: total e quantas em cada plano. */
export function contarPlanos(lojas: Acesso[]): Record<Plano | 'total', number> {
  const c = { total: lojas.length, teste: 0, ativo: 0, atrasado: 0, pausado: 0 };
  for (const l of lojas) if (ehPlano(l.plano)) c[l.plano]++;
  return c;
}

/** Troca o plano de uma loja na lista (sem mexer nas outras). */
export const comPlano = (lojas: Acesso[], id: string, plano: Plano): Acesso[] => lojas.map((l) => (l.id === id ? { ...l, plano } : l));

/** "2026-12-09T13:00:00.000Z" → "09/12/2026" (vazio se a data não serve). */
export function dataBR(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/** Tamanho da equipe (o dono conta). */
export const tamanhoEquipe = (l: Pick<Acesso, 'equipe'>) => new Set(l.equipe ?? []).size;

/**
 * Catálogo público da loja a partir do endereço do sistema.
 * Funciona em qualquer endereço (orbitei.com.br, GitHub Pages, teste local).
 */
export function linkCatalogo(enderecoDoSistema: string, id: string): string {
  const base = enderecoDoSistema.split('#')[0].split('?')[0].replace(/[^/]*$/, '');
  return `${base}cardapio/?loja=${encodeURIComponent(id)}`;
}
