/**
 * Ligação com o Firebase (login Google + banco Firestore).
 * Este arquivo só é baixado quando alguém entra na nuvem: quem não usa não paga o peso dele.
 * A configuração abaixo é pública por natureza (vai para o navegador); quem protege os dados são as regras do Firestore.
 */
import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  FieldPath,
  collection,
  deleteField,
  doc,
  increment,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  setDoc,
  getDoc,
  deleteDoc,
  getDocs,
  orderBy,
  limit,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  waitForPendingWrites,
  terminate,
  clearIndexedDbPersistence,
} from 'firebase/firestore';
import type { Pedido, Product, Registro, StoreInfo, Venda } from '../types';
import { pedidoDe } from '../core/clientes';
import { novoAcesso, type Acesso } from '../core/lojas';
import { COLECOES, DEL, INC, LOJA_ID, emLotes, type Colecao, type ItemColecao, type Op, type Raiz } from './modelo';

// Projeto Firebase do Orbitei: vem das variáveis VITE_FB_* (arquivo .env ou segredos do GitHub).
// Nunca usar o projeto da Temperei aqui: são dados de lojas diferentes.
const env = import.meta.env;
const app = initializeApp({
  apiKey: env.VITE_FB_API_KEY,
  authDomain: env.VITE_FB_AUTH_DOMAIN,
  projectId: env.VITE_FB_PROJECT_ID,
  storageBucket: env.VITE_FB_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FB_SENDER_ID,
  appId: env.VITE_FB_APP_ID,
});

const auth = getAuth(app);
auth.languageCode = 'pt-BR';
const db = initializeFirestore(app, {
  // guarda uma cópia no aparelho: funciona sem internet e envia quando a conexão volta
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  ignoreUndefinedProperties: true,
});

export function aoMudarUsuario(cb: (u: { email: string; verificado: boolean; nome?: string } | null) => void): () => void {
  return onAuthStateChanged(auth, (u: User | null) => cb(u ? { email: (u.email ?? '').toLowerCase(), verificado: u.emailVerified, nome: u.displayName ?? '' } : null));
}

export async function entrar(): Promise<void> {
  const prov = new GoogleAuthProvider();
  prov.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(auth, prov);
  } catch (e) {
    const code = (e as { code?: string }).code ?? '';
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') await signInWithRedirect(auth, prov);
    else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') throw e;
  }
}

export const sair = () => signOut(auth);

/** Entrar com e-mail e senha. */
export async function entrarComEmail(email: string, senha: string): Promise<void> {
  await signInWithEmailAndPassword(auth, email.trim(), senha);
}

/** Cria a conta e manda o e-mail de confirmação (o banco só abre para e-mail confirmado). */
export async function criarConta(email: string, senha: string, nome: string): Promise<void> {
  const c = await createUserWithEmailAndPassword(auth, email.trim(), senha);
  if (nome.trim()) await updateProfile(c.user, { displayName: nome.trim() });
  await sendEmailVerification(c.user);
}

/** Manda o e-mail para criar uma senha nova. */
export async function recuperarSenha(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

/** Manda de novo o e-mail de confirmação. */
export async function reenviarConfirmacao(): Promise<void> {
  if (auth.currentUser) await sendEmailVerification(auth.currentUser);
}

/** Depois de clicar no link do e-mail: confere de novo e renova o acesso. Devolve se já está confirmado. */
export async function conferirConfirmacao(): Promise<boolean> {
  const u = auth.currentUser;
  if (!u) return false;
  await u.reload();
  if (!u.emailVerified) return false;
  await u.getIdToken(true);
  return true;
}

export type Parte =
  | { parte: 'raiz'; valor: Raiz | null }
  | { parte: 'loja'; valor: StoreInfo | null }
  | { parte: 'produtos'; valor: Map<string, Product> }
  | { parte: 'dias'; valor: Map<string, Record<string, Venda>> }
  | { parte: Colecao; valor: Map<string, ItemColecao> };

/** Ouve as partes da loja em tempo real. `servidor` diz se a resposta veio da internet (e não só da cópia do aparelho). */
export function ouvir(inicioVendas: string, cb: (p: Parte, servidor: boolean) => void, erro: (e: Error) => void): () => void {
  const raiz = doc(db, 'lojas', LOJA_ID);
  const opt = { includeMetadataChanges: true };
  const mapa = <T>(docs: { id: string; data(): DocumentData }[], f: (d: DocumentData, id: string) => T) => new Map(docs.map((d) => [d.id, f(d.data(), d.id)]));
  const subs = [
    onSnapshot(raiz, opt, (s) => cb({ parte: 'raiz', valor: s.exists() ? (s.data() as Raiz) : null }, !s.metadata.fromCache), erro),
    onSnapshot(doc(raiz, 'meta', 'loja'), opt, (s) => cb({ parte: 'loja', valor: s.exists() ? (s.data() as StoreInfo) : null }, !s.metadata.fromCache), erro),
    onSnapshot(collection(raiz, 'produtos'), opt, (s) => cb({ parte: 'produtos', valor: mapa(s.docs, (d, id) => ({ ...(d as Product), id })) }, !s.metadata.fromCache), erro),
    onSnapshot(
      query(collection(raiz, 'vendasDia'), where('dia', '>=', inicioVendas)),
      opt,
      (s) => cb({ parte: 'dias', valor: new Map(s.docs.filter((d) => d.data().v && Object.keys(d.data().v).length).map((d) => [d.id, d.data().v as Record<string, Venda>])) }, !s.metadata.fromCache),
      erro,
    ),
    ...COLECOES.map((c) => onSnapshot(collection(raiz, c), opt, (s) => cb({ parte: c, valor: mapa(s.docs, (d, id) => ({ ...d, id })) }, !s.metadata.fromCache), erro)),
  ];
  return () => subs.forEach((u) => u());
}

/** Troca os marcadores do modelo pelos do Firestore (incremento e apagar campo). */
function converter(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(converter);
  if (v && typeof v === 'object') {
    if (INC in v) return increment((v as Record<string, number>)[INC]);
    if (DEL in v) return deleteField();
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) o[k] = converter(x);
    return o;
  }
  return v;
}

/** Grava as alterações. Sem internet, ficam guardadas no aparelho e seguem quando a conexão voltar. */
export async function gravar(ops: Op[]): Promise<void> {
  const envios: Promise<void>[] = [];
  for (const grupo of emLotes(ops)) {
    const b = writeBatch(db);
    for (const op of grupo) {
      const ref = doc(db, op.caminho.join('/'));
      if (op.apagar) b.delete(ref);
      else if (op.campos) b.set(ref, converter(op.dados) as DocumentData, { mergeFields: op.campos.map((c) => new FieldPath(...c)) });
      else b.set(ref, converter(op.dados) as DocumentData);
    }
    // todos os grupos entram na fila do aparelho já; a promessa só termina quando a internet confirmar
    envios.push(b.commit());
  }
  await Promise.all(envios);
}

/** Pedidos feitos no catálogo desde a data (ISO), ao vivo. */
export function ouvirPedidos(desde: string, cb: (lista: Pedido[]) => void, erro: (e: Error) => void): () => void {
  return onSnapshot(
    query(collection(db, 'lojas', LOJA_ID, 'pedidos'), where('criado', '>=', desde)),
    (s) => cb(s.docs.flatMap((d) => {
      const p = pedidoDe(d.id, d.data());
      return p ? [p] : [];
    })),
    erro,
  );
}

export const mudarPedido = (id: string, patch: Partial<Pick<Pedido, 'situacao' | 'vendaPausada'>>) => updateDoc(doc(db, 'lojas', LOJA_ID, 'pedidos', id), patch);

/** Grava o histórico de alterações (quem mudou o quê). */
export async function registrar(regs: Registro[]): Promise<void> {
  const b = writeBatch(db);
  for (const r of regs.slice(0, 450)) b.set(doc(db, 'lojas', LOJA_ID, 'historico', r.id), r);
  await b.commit();
}

/** Últimas alterações, da mais nova para a mais antiga. */
export async function lerHistorico(max = 300): Promise<Registro[]> {
  const s = await getDocs(query(collection(db, 'lojas', LOJA_ID, 'historico'), orderBy('quando', 'desc'), limit(max)));
  return s.docs.map((d) => d.data() as Registro);
}

export interface CopiaInfo {
  id: string;
  quando: string;
  produtos: number;
  tamanho: number;
}

/** Cópia automática do backup (compactada), guardada na própria nuvem. */
export async function salvarCopia(c: CopiaInfo & { gz: string }): Promise<void> {
  await setDoc(doc(db, 'lojas', LOJA_ID, 'copias', c.id), c);
}
export async function listarCopias(): Promise<CopiaInfo[]> {
  const s = await getDocs(query(collection(db, 'lojas', LOJA_ID, 'copias'), orderBy('quando', 'desc')));
  return s.docs.map((d) => {
    const { gz: _g, ...info } = d.data() as CopiaInfo & { gz: string };
    return info;
  });
}
export async function lerCopia(id: string): Promise<string | null> {
  const s = await getDoc(doc(db, 'lojas', LOJA_ID, 'copias', id));
  return s.exists() ? ((s.data() as { gz: string }).gz ?? null) : null;
}
export const apagarCopia = (id: string) => deleteDoc(doc(db, 'lojas', LOJA_ID, 'copias', id));

/** Publica o catálogo que o cliente vê (só nome, categoria e preço; nunca custos). */
export function publicarCardapio(json: string): Promise<void> {
  return setDoc(doc(db, 'lojas', LOJA_ID, 'publico', 'cardapio'), { json, atualizado: new Date().toISOString() });
}

/** Publica a página de entrada da loja (textos, cores e fotos escolhidas para o público). */
export function publicarEntrada(json: string): Promise<void> {
  return setDoc(doc(db, 'lojas', LOJA_ID, 'publico', 'entrada'), { json, atualizado: new Date().toISOString() });
}

/** Lojas em que a pessoa pode entrar. A Ominis vê todas. */
export async function minhasLojas(email: string, ominis: boolean): Promise<Acesso[]> {
  const col = collection(db, 'acessos');
  const s = await getDocs(ominis ? col : query(col, where('equipe', 'array-contains', email)));
  return s.docs.map((d) => ({ ...(d.data() as Omit<Acesso, 'id'>), id: d.id })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/**
 * Cadastra uma loja nova com quem está entrando como dono.
 * Se o link já existir, as regras do banco recusam (não dá para pegar a loja de outra pessoa): devolve false.
 */
export async function criarLoja(link: string, nome: string, email: string): Promise<boolean> {
  try {
    await setDoc(doc(db, 'acessos', link), novoAcesso(link, nome, email));
    return true;
  } catch (e) {
    if ((e as { code?: string }).code === 'permission-denied') return false;
    throw e;
  }
}

/** Acesso de uma loja (nome, dono, equipe, papéis, plano), lido na hora. null se a loja não existe ou a pessoa não está nela. */
export async function lerAcesso(loja: string): Promise<Acesso | null> {
  const s = await getDoc(doc(db, 'acessos', loja));
  return s.exists() ? { ...(s.data() as Omit<Acesso, 'id'>), id: s.id } : null;
}

/** Grava a equipe da loja. Só o dono e a Ominis conseguem (firestore.rules); dono, plano e criado não mudam. */
export async function salvarEquipe(loja: string, equipe: string[], papeis: Acesso['papeis']): Promise<void> {
  await updateDoc(doc(db, 'acessos', loja), { equipe, papeis });
}

/** Ominis: muda o plano de uma loja (as regras só deixam a Ominis mexer no plano). */
export async function mudarPlano(loja: string, plano: Acesso['plano']): Promise<void> {
  await updateDoc(doc(db, 'acessos', loja), { plano });
}

/** Muda o nome da loja em acessos (as regras só deixam o dono e a Ominis; até 60 letras). */
export async function renomearLoja(loja: string, nome: string): Promise<void> {
  await updateDoc(doc(db, 'acessos', loja), { nome: nome.trim().slice(0, 60) });
}

/** Espera todas as gravações deste aparelho chegarem ao servidor (sem internet, fica esperando). */
export const esperarEnvios = () => waitForPendingWrites(db);

/**
 * "Sair mesmo assim" (aparelho emprestado, sem internet): desliga o banco e apaga a cópia guardada no aparelho,
 * com as gravações que não chegaram. Depois disso a página precisa recarregar.
 */
export async function descartarFila(): Promise<void> {
  await terminate(db);
  await clearIndexedDbPersistence(db);
}
