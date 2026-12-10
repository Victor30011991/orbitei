/**
 * Equipe de uma loja: quem entra e com qual papel. Tudo puro, para testar.
 * As mesmas regras valem no Firestore (firestore.rules, acessos/{loja}).
 */
import { ehOminis, type Acesso, type Papel } from './lojas';

/** Máximo de pessoas por loja, contando o dono. */
export const MAX_EQUIPE = 30;

/** Papéis que o dono pode dar a quem chama (dono só existe um). */
export const PAPEIS_CONVITE: Exclude<Papel, 'dono'>[] = ['gerente', 'caixa'];
export const NOME_PAPEL: Record<Papel, string> = { dono: 'Dono', gerente: 'Gerente', caixa: 'Caixa' };

export type Equipe = Pick<Acesso, 'dono' | 'equipe' | 'papeis'>;
export type Mudanca = { equipe: string[]; papeis: Record<string, Papel> };
export type Resultado = { ok: true; valor: Mudanca } | { ok: false; erro: string };

const EMAIL = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;

/** "  Ana@Gmail.COM " → "ana@gmail.com" */
export const normalizarEmail = (e: string) => e.trim().toLowerCase();

/** O e-mail serve? Devolve o motivo quando não serve ('' quando serve). */
export function problemaNoEmail(email: string): string {
  const e = normalizarEmail(email);
  if (!e) return 'Escreva o e-mail da pessoa.';
  if (e.length > 120 || !EMAIL.test(e) || e.includes('..')) return 'Confira o e-mail. Ele precisa ser como nome@gmail.com.';
  return '';
}

/** Quem pode convidar, trocar papel e remover: só o dono e a Ominis. */
export const podeGerir = (a: Pick<Acesso, 'dono'>, quem: string) => normalizarEmail(quem) === a.dono || ehOminis(quem);

/** Papel de alguém que já está na equipe (quem não tem papel gravado entra como caixa). */
const papelNaEquipe = (a: Equipe, e: string): Papel => (e === a.dono ? 'dono' : a.papeis[e] ?? 'caixa');

/** Pessoas da equipe, o dono primeiro, depois gerentes e caixas, em ordem de e-mail. */
export function membros(a: Equipe): { email: string; papel: Papel }[] {
  const ordem: Record<Papel, number> = { dono: 0, gerente: 1, caixa: 2 };
  return [...new Set(a.equipe)]
    .map((email) => ({ email, papel: papelNaEquipe(a, email) }))
    .sort((x, y) => ordem[x.papel] - ordem[y.papel] || x.email.localeCompare(y.email));
}

/** Papéis só de quem está na equipe; o dono sempre "dono". */
function arrumar(a: Equipe, equipe: string[], papeis: Record<string, Papel>): Mudanca {
  const lista = [...new Set(equipe)];
  if (!lista.includes(a.dono)) lista.unshift(a.dono);
  const p: Record<string, Papel> = {};
  for (const e of lista) p[e] = e === a.dono ? 'dono' : papeis[e] === 'gerente' ? 'gerente' : 'caixa';
  return { equipe: lista, papeis: p };
}

export function convidar(a: Equipe, email: string, papel: Papel): Resultado {
  const e = normalizarEmail(email);
  const p = problemaNoEmail(e);
  if (p) return { ok: false, erro: p };
  if (papel === 'dono') return { ok: false, erro: 'A loja tem um dono só. Escolha gerente ou caixa.' };
  if (a.equipe.includes(e)) return { ok: false, erro: `${e} já está na equipe.` };
  if (new Set(a.equipe).size >= MAX_EQUIPE) return { ok: false, erro: `A equipe já tem ${MAX_EQUIPE} pessoas, o máximo. Remova alguém para convidar outra pessoa.` };
  return { ok: true, valor: arrumar(a, [...a.equipe, e], { ...a.papeis, [e]: papel }) };
}

export function trocarPapel(a: Equipe, email: string, papel: Papel): Resultado {
  const e = normalizarEmail(email);
  if (e === a.dono) return { ok: false, erro: 'O papel do dono não muda.' };
  if (!a.equipe.includes(e)) return { ok: false, erro: `${e} não está mais na equipe.` };
  if (papel === 'dono') return { ok: false, erro: 'A loja tem um dono só. Escolha gerente ou caixa.' };
  return { ok: true, valor: arrumar(a, a.equipe, { ...a.papeis, [e]: papel }) };
}

export function remover(a: Equipe, email: string): Resultado {
  const e = normalizarEmail(email);
  if (e === a.dono) return { ok: false, erro: 'O dono não pode sair da própria loja.' };
  if (!a.equipe.includes(e)) return { ok: false, erro: `${e} não está mais na equipe.` };
  const { [e]: _fora, ...resto } = a.papeis;
  return { ok: true, valor: arrumar(a, a.equipe.filter((x) => x !== e), resto) };
}
