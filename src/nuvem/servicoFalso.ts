/**
 * Nuvem de mentira, só para testes automáticos (build com VITE_NUVEM_FALSA=1).
 * Guarda os "documentos" no localStorage e avisa as outras abas, simulando dois aparelhos.
 * No build normal este arquivo nem entra no site.
 *
 * Imita as regras principais de firestore.rules (src/core/permissoes.ts): quem não é da loja não lê nem grava,
 * o caixa só grava o que o PDV precisa, e cada loja tem as suas chaves (catálogo, pedidos, histórico, cópias),
 * para os testes pegarem mistura de lojas.
 */
import type { Pedido, Product, Registro, StoreInfo, Venda } from '../types';
import { pedidoDe } from '../core/clientes';
import { ehOminis, novoAcesso, papelDe, type Acesso, type Papel } from '../core/lojas';
import { pode, podeGravar } from '../core/permissoes';
import { LOJA_ID, COLECOES, DEL, INC, type ItemColecao, type Op, type Raiz } from './modelo';
import type { Parte } from './servico';

const DB = 'falso.db';
const USU = 'falso.usuario';
type Docs = Record<string, Record<string, unknown>>;

const ler = (): Docs => JSON.parse(localStorage.getItem(DB) ?? '{}');
const ouvintes = new Set<() => void>();
window.addEventListener('storage', (e) => e.key === DB && ouvintes.forEach((f) => f()));
const avisar = () => setTimeout(() => ouvintes.forEach((f) => f()), 30);

let aoUsuario: ((u: { email: string; verificado: boolean; nome?: string } | null) => void) | null = null;
const CONTAS = 'falso.contas';
type Conta = { senha: string; nome: string; verificado: boolean };
const contas = (): Record<string, Conta> => JSON.parse(localStorage.getItem(CONTAS) ?? '{}');
const usuario = () => {
  const e = localStorage.getItem(USU);
  const c = e ? contas()[e] : undefined;
  return e ? { email: e, verificado: c ? c.verificado : true, nome: c?.nome || ((window as unknown as { nomeFalso?: string }).nomeFalso ?? '') } : null;
};
const erroAuth = (code: string) => Object.assign(new Error(code), { code });

export function aoMudarUsuario(cb: (u: { email: string; verificado: boolean; nome?: string } | null) => void) {
  aoUsuario = cb;
  setTimeout(() => cb(usuario()), 10);
  return () => {
    aoUsuario = null;
  };
}
export async function entrar() {
  localStorage.setItem(USU, (window as unknown as { emailFalso?: string }).emailFalso ?? 'j.victor.baros.live@gmail.com');
  aoUsuario?.(usuario());
}
export async function sair() {
  localStorage.removeItem(USU);
  aoUsuario?.(null);
}
export async function entrarComEmail(email: string, senha: string) {
  const e = email.trim().toLowerCase();
  const c = contas()[e];
  if (!c || c.senha !== senha) throw erroAuth('auth/invalid-credential');
  localStorage.setItem(USU, e);
  aoUsuario?.(usuario());
}
export async function criarConta(email: string, senha: string, nome: string) {
  const e = email.trim().toLowerCase();
  const t = contas();
  if (t[e]) throw erroAuth('auth/email-already-in-use');
  if (senha.length < 6) throw erroAuth('auth/weak-password');
  t[e] = { senha, nome: nome.trim(), verificado: false };
  localStorage.setItem(CONTAS, JSON.stringify(t));
  localStorage.setItem(USU, e);
  aoUsuario?.(usuario());
}
export async function recuperarSenha(_email: string) {
  /* nos testes não há e-mail de verdade */
}
export async function reenviarConfirmacao() {
  /* nos testes não há e-mail de verdade */
}
/** Nos testes, "clicar no link do e-mail" é window.confirmarFalso() */
export async function conferirConfirmacao() {
  return usuario()?.verificado ?? false;
}
if (typeof window !== 'undefined')
  (window as unknown as { confirmarFalso: () => void }).confirmarFalso = () => {
    const e = localStorage.getItem(USU);
    const t = contas();
    if (e && t[e]) {
      t[e].verificado = true;
      localStorage.setItem(CONTAS, JSON.stringify(t));
    }
  };

const negado = () => Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' });
const acessoDe = (d: Docs, loja: string) => d[`acessos/${loja}`] as unknown as Acesso | undefined;
/** Papel de quem está entrando na loja aberta ('' = sem acesso), como as regras calculam. */
function papelAqui(d: Docs = ler()): Papel | '' {
  const quem = usuario()?.email ?? '';
  if (!quem || !LOJA_ID) return '';
  const a = acessoDe(d, LOJA_ID);
  if (a) return papelDe(a, quem);
  return ehOminis(quem) ? 'gerente' : '';
}
/** Chave de uma parte da loja aberta no localStorage (cada loja separada). */
const chave = (parte: string) => `falso.${parte}.${LOJA_ID}`;
const lerJson = <T,>(k: string, vazio: T): T => JSON.parse(localStorage.getItem(k) ?? 'null') ?? vazio;

export function ouvir(inicio: string, cb: (p: Parte, servidor: boolean) => void, erro?: (e: Error) => void) {
  const emitir = () => {
    const d = ler();
    if (!papelAqui(d)) return erro?.(negado());
    const col = (c: string) => Object.entries(d).filter(([k]) => k.startsWith(`lojas/${LOJA_ID}/${c}/`)).map(([k, v]) => [k.split('/').at(-1)!, v] as const);
    cb({ parte: 'raiz', valor: (d[`lojas/${LOJA_ID}`] as unknown as Raiz) ?? null }, true);
    cb({ parte: 'loja', valor: (d[`lojas/${LOJA_ID}/meta/loja`] as unknown as StoreInfo) ?? null }, true);
    cb({ parte: 'produtos', valor: new Map(col('produtos').map(([id, v]) => [id, { ...(v as unknown as Product), id }])) }, true);
    cb({ parte: 'dias', valor: new Map(col('vendasDia').filter(([id, v]) => id >= inicio && v.v && Object.keys(v.v).length).map(([id, v]) => [id, v.v as Record<string, Venda>])) }, true);
    for (const c of COLECOES) cb({ parte: c, valor: new Map(col(c).map(([id, v]) => [id, { ...v, id } as ItemColecao])) }, true);
  };
  ouvintes.add(emitir);
  setTimeout(emitir, 20);
  return () => {
    ouvintes.delete(emitir);
  };
}

function resolver(atual: unknown, v: unknown): unknown {
  if (v && typeof v === 'object' && INC in v) return (typeof atual === 'number' ? atual : 0) + (v as Record<string, number>)[INC];
  if (v && typeof v === 'object' && DEL in v) return undefined;
  return v;
}

export async function gravar(ops: Op[]) {
  if (!navigator.onLine) presoSemInternet = true;
  // como o servidor de verdade: uma gravação de cada vez, mesmo com várias abas
  await navigator.locks.request('falso.db', async () => aplicarNoBanco(ops));
  avisar();
  // como o Firestore: sem internet, a gravação fica no aparelho e a promessa só termina quando a conexão volta
  if (navigator.onLine === false) await new Promise<void>((r) => window.addEventListener('online', () => r(), { once: true }));
}

function aplicarNoBanco(ops: Op[]) {
  const d = ler();
  // como as regras: o lote inteiro é recusado se uma gravação não puder (nada é gravado)
  const papel = papelAqui(d);
  for (const op of ops) if (op.caminho[1] !== LOJA_ID || !podeGravar(papel, op, d[op.caminho.join('/')])) throw negado();
  for (const op of ops) {
    const k = op.caminho.join('/');
    if (op.apagar) delete d[k];
    else if (!op.campos) d[k] = JSON.parse(JSON.stringify(op.dados));
    else {
      const doc = (d[k] ??= {});
      for (const campo of op.campos) {
        let alvo: Record<string, unknown> = doc;
        let fonte: unknown = op.dados;
        for (const p of campo.slice(0, -1)) {
          alvo = (alvo[p] ??= {}) as Record<string, unknown>;
          fonte = (fonte as Record<string, unknown>)[p];
        }
        const ult = campo.at(-1)!;
        const val = resolver(alvo[ult], (fonte as Record<string, unknown>)[ult]);
        if (val === undefined) delete alvo[ult];
        else alvo[ult] = JSON.parse(JSON.stringify(val));
      }
    }
  }
  localStorage.setItem(DB, JSON.stringify(d));
}

/** Catálogo e página públicos: só dono e gerente publicam. */
export async function publicarCardapio(json: string) {
  if (!pode(papelAqui(), 'publicar')) throw negado();
  localStorage.setItem(chave('publico.cardapio'), json);
}
export async function publicarEntrada(json: string) {
  if (!pode(papelAqui(), 'publicar')) throw negado();
  localStorage.setItem(chave('publico.entrada'), json);
}

// pedidos: guardados em falso.pedidos.{loja} (id -> dados), como a coleção pública de cada loja
const lerPedidos = (): Record<string, unknown> => lerJson(chave('pedidos'), {});
export function ouvirPedidos(desde: string, cb: (lista: Pedido[]) => void, erro?: (e: Error) => void) {
  const k = chave('pedidos');
  const emitir = () => {
    if (!papelAqui()) return erro?.(negado());
    cb(Object.entries(lerJson<Record<string, unknown>>(k, {})).flatMap(([id, v]) => {
      const p = pedidoDe(id, v);
      return p && p.criado >= desde ? [p] : [];
    }));
  };
  const ao = (e: StorageEvent) => e.key === k && emitir();
  window.addEventListener('storage', ao);
  setTimeout(emitir, 20);
  return () => window.removeEventListener('storage', ao);
}
export async function mudarPedido(id: string, patch: Partial<Pedido>) {
  const t = lerPedidos();
  const op = { caminho: ['lojas', LOJA_ID, 'pedidos', id], dados: patch as Record<string, unknown>, campos: Object.keys(patch).map((c) => [c]) };
  if (!podeGravar(papelAqui(), op, t[id] as Record<string, unknown> | undefined)) throw negado();
  t[id] = { ...(t[id] as object), ...patch };
  localStorage.setItem(chave('pedidos'), JSON.stringify(t));
  window.dispatchEvent(new StorageEvent('storage', { key: chave('pedidos') }));
}

export async function registrar(regs: Registro[]) {
  if (!papelAqui()) throw negado();
  const l: Registro[] = lerJson(chave('historico'), []);
  localStorage.setItem(chave('historico'), JSON.stringify([...l, ...regs]));
}
export async function lerHistorico(max = 300): Promise<Registro[]> {
  if (!papelAqui()) throw negado();
  const l: Registro[] = lerJson(chave('historico'), []);
  return l.sort((a, b) => b.quando.localeCompare(a.quando)).slice(0, max);
}

// cópias: só dono e gerente (são um backup completo, com custos)
type Copia = { id: string; quando: string; produtos: number; tamanho: number; gz: string };
const lerCopias = (): Copia[] => {
  if (!pode(papelAqui(), 'copias')) throw negado();
  return lerJson(chave('copias'), []);
};
export async function salvarCopia(c: Copia) {
  localStorage.setItem(chave('copias'), JSON.stringify([...lerCopias().filter((x) => x.id !== c.id), c]));
}
export async function listarCopias() {
  return lerCopias()
    .sort((a, b) => b.quando.localeCompare(a.quando))
    .map(({ gz: _g, ...i }) => i);
}
export async function lerCopia(id: string) {
  return lerCopias().find((c) => c.id === id)?.gz ?? null;
}
export async function apagarCopia(id: string) {
  localStorage.setItem(chave('copias'), JSON.stringify(lerCopias().filter((c) => c.id !== id)));
}

export async function minhasLojas(email: string, ominis: boolean): Promise<Acesso[]> {
  const d = ler();
  return Object.entries(d)
    .filter(([k, v]) => k.startsWith('acessos/') && (ominis || ((v.equipe as string[]) ?? []).includes(email)))
    .map(([k, v]) => ({ ...(v as unknown as Omit<Acesso, 'id'>), id: k.slice(8) }));
}
/** Como as regras: link livre e sem dados de uma loja que já existiu (F10). */
export async function criarLoja(link: string, nome: string, email: string): Promise<boolean> {
  const d = ler();
  const sobrou = Object.keys(d).some((k) => k === `lojas/${link}` || k.startsWith(`lojas/${link}/`)) || localStorage.getItem(`falso.publico.cardapio.${link}`) != null;
  if (d[`acessos/${link}`] || sobrou) return false;
  d[`acessos/${link}`] = novoAcesso(link, nome, email) as unknown as Record<string, unknown>;
  localStorage.setItem(DB, JSON.stringify(d));
  return true;
}

export async function lerAcesso(loja: string): Promise<Acesso | null> {
  const a = ler()[`acessos/${loja}`];
  return a ? { ...(a as unknown as Omit<Acesso, 'id'>), id: loja } : null;
}
export async function salvarEquipe(loja: string, equipe: string[], papeis: Acesso['papeis']) {
  // como as regras: só o dono (ou a Ominis) muda, e o dono continua na equipe
  const d = ler();
  const a = acessoDe(d, loja);
  const quem = usuario()?.email ?? '';
  if (!a || (a.dono !== quem && !ehOminis(quem)) || !equipe.includes(a.dono) || equipe.length > 30) throw negado();
  d[`acessos/${loja}`] = { ...a, equipe, papeis } as unknown as Record<string, unknown>;
  localStorage.setItem(DB, JSON.stringify(d));
}

export async function mudarPlano(loja: string, plano: Acesso['plano']): Promise<void> {
  const d = ler();
  if (!ehOminis(usuario()?.email ?? '')) throw negado();
  if (!d[`acessos/${loja}`]) throw Object.assign(new Error('loja não existe'), { code: 'not-found' });
  d[`acessos/${loja}`] = { ...d[`acessos/${loja}`], plano };
  localStorage.setItem(DB, JSON.stringify(d));
}

/** Muda o nome da loja em acessos (só o dono ou a Ominis; até 60 letras). */
export async function renomearLoja(loja: string, nome: string): Promise<void> {
  const d = ler();
  const a = acessoDe(d, loja);
  const quem = usuario()?.email ?? '';
  const n = nome.trim();
  if (!a || (a.dono !== quem && !ehOminis(quem)) || !n || n.length > 60) throw negado();
  d[`acessos/${loja}`] = { ...a, nome: n } as unknown as Record<string, unknown>;
  localStorage.setItem(DB, JSON.stringify(d));
}

/** Como o Firestore: gravações feitas sem internet ficam "pendentes" até a conexão voltar. */
let presoSemInternet = false;
if (typeof window !== 'undefined')
  window.addEventListener('online', () => {
    presoSemInternet = false;
  });
export const esperarEnvios = (): Promise<void> => (presoSemInternet ? new Promise(() => undefined) : Promise.resolve());

/** "Sair mesmo assim": esquece a fila que não chegou (no Firestore, apaga a cópia guardada no aparelho). */
export async function descartarFila(): Promise<void> {
  presoSemInternet = false;
}
