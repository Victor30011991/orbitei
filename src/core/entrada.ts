import { LOJA_ID } from './lojaAtual';
/** Página de entrada da loja (link da bio): abertura, capítulos, como pedir, destaques e a loja. */
import type { CapituloEntrada, ConfigEntrada, ImagemSalva, StoreInfo } from '../types';

/**
 * Capítulos de exemplo (botão "Usar exemplos" no editor). Neutros: servem para empório e restaurante.
 * Loja nova começa sem capítulos: nada de texto de exemplo publicado como se fosse da loja.
 */
export const CAPITULOS_PADRAO: CapituloEntrada[] = [
  {
    nome: 'Quem somos',
    sub: 'a loja por trás do catálogo',
    texto: 'Conte em poucas linhas como a loja começou e o que vocês fazem de melhor.',
    sabia: '',
    combina: [],
    tom: '#B03818',
  },
  {
    nome: 'O que tem aqui',
    sub: 'os produtos que mais saem',
    texto: 'Mostre os produtos que os clientes mais pedem e o que os deixa especiais.',
    sabia: '',
    combina: [],
    tom: '#E3A21A',
  },
  {
    nome: 'Como atendemos',
    sub: 'do pedido até a entrega',
    texto: 'Explique como o pedido chega: retirada no balcão, entrega no bairro, horário de atendimento.',
    sabia: '',
    combina: [],
    tom: '#64703A',
  },
];

/** Texto de quem ainda não escreveu a própria página. Igual ao PADRAO de public/loja/loja.js. */
export const ENTRADA_PADRAO: ConfigEntrada = {
  frase: 'Escolha pelo celular e peça pelo WhatsApp.',
  texto: 'Veja o catálogo, monte o seu pedido e envie para a loja. Retire no balcão ou receba em casa.',
  escuro: '#2B1D17',
  capitulos: [],
  fotos: [],
};

/** Textos de exemplo antigos (de uma loja de temperos): quem ainda está com eles passa a ver o texto neutro. */
const FRASE_ANTIGA = 'Do nosso pote para a sua panela.';
const TEXTO_ANTIGO = 'Temperos selecionados e produtos naturais, pesados na hora. Peça pelo celular e retire ou receba em casa.';
const CAPITULOS_ANTIGOS = ['Páprica|cor de brasa, cheiro de churrasco', 'Cúrcuma|o sol do arroz amarelinho', 'Ervas|o perfume do fim da receita'];
const ehCapituloAntigo = (c: unknown) => isObj(c) && CAPITULOS_ANTIGOS.includes(`${c.nome}|${c.sub}`) && !c.foto;

/** Paletas prontas: mudam as cores da loja (catálogo e entrada) de uma vez. */
export const PALETAS: { nome: string; primaria: string; destaque: string; fundo: string; escuro: string }[] = [
  { nome: 'Floresta', primaria: '#24392C', destaque: '#D2702F', fundo: '#EFEBE1', escuro: '#17231A' },
  { nome: 'Ketchup e mostarda', primaria: '#C8231C', destaque: '#F3B229', fundo: '#F6EEDD', escuro: '#1C1210' },
  { nome: 'Bordô e floresta', primaria: '#6C151E', destaque: '#0F3D3A', fundo: '#F5DABF', escuro: '#1A0B0E' },
  { nome: 'Rosa e petróleo', primaria: '#215E56', destaque: '#E37A8B', fundo: '#F7EEEC', escuro: '#10211F' },
  { nome: 'Coral e ferrugem', primaria: '#CB3804', destaque: '#FFB48A', fundo: '#FBF0E8', escuro: '#2A1408' },
  { nome: 'Creme e oliva', primaria: '#445E1C', destaque: '#F3D0B3', fundo: '#F6F1E6', escuro: '#1C2410' },
  { nome: 'Manteiga e pink', primaria: '#E03F79', destaque: '#F2D88E', fundo: '#FBF5EA', escuro: '#2A0F1A' },
  { nome: 'Sálvia e caramelo', primaria: '#4F7A63', destaque: '#B5793A', fundo: '#EEF0E6', escuro: '#1E2A24' },
];

export const MAX_CAPITULOS = 5;
export const MAX_FOTOS_LOJA = 4;
/** Fotos na página de entrada até este tamanho somado (o documento público aceita 1 MB). */
export const LIMITE_FOTOS_ENTRADA = 850_000;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const txt = (v: unknown, d: string, max: number) => (typeof v === 'string' ? v.slice(0, max) : d);
const hex = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toUpperCase() : d);

export function capituloDe(v: unknown, i = 0): CapituloEntrada | null {
  if (!isObj(v)) return null;
  const base = CAPITULOS_PADRAO[i % CAPITULOS_PADRAO.length];
  const c: CapituloEntrada = {
    nome: txt(v.nome, '', 40).trim() || 'Capítulo',
    sub: txt(v.sub, '', 80),
    texto: txt(v.texto, '', 400),
    sabia: txt(v.sabia, '', 300),
    combina: Array.isArray(v.combina) ? v.combina.filter((x): x is string => typeof x === 'string' && !!x.trim()).map((x) => x.trim().slice(0, 30)).slice(0, 6) : [],
    tom: hex(v.tom, base.tom),
  };
  if (typeof v.foto === 'string' && v.foto) c.foto = v.foto.slice(0, 64);
  return c;
}

/** Lê a configuração da entrada de qualquer origem sem nunca lançar. */
export function entradaDe(v: unknown): ConfigEntrada | undefined {
  if (!isObj(v)) return undefined;
  // os 3 capítulos de exemplo antigos, sem nenhuma mudança, saem (eram de uma loja de temperos)
  const antigos = Array.isArray(v.capitulos) && v.capitulos.length > 0 && v.capitulos.every(ehCapituloAntigo);
  const caps = Array.isArray(v.capitulos) && !antigos ? v.capitulos.map((c, i) => capituloDe(c, i)).filter((c): c is CapituloEntrada => !!c).slice(0, MAX_CAPITULOS) : ENTRADA_PADRAO.capitulos;
  const frase = txt(v.frase, ENTRADA_PADRAO.frase, 90);
  const texto = txt(v.texto, ENTRADA_PADRAO.texto, 300);
  return {
    frase: frase === FRASE_ANTIGA ? ENTRADA_PADRAO.frase : frase,
    texto: texto === TEXTO_ANTIGO ? ENTRADA_PADRAO.texto : texto,
    escuro: hex(v.escuro, ENTRADA_PADRAO.escuro),
    capitulos: caps,
    fotos: Array.isArray(v.fotos) ? v.fotos.filter((x): x is string => typeof x === 'string' && !!x).slice(0, MAX_FOTOS_LOJA) : [],
  };
}

export function imagensDe(raw: unknown): ImagemSalva[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.flatMap((f) =>
    isObj(f) && typeof f.id === 'string' && typeof f.dados === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(f.dados)
      ? [{ id: f.id, nome: typeof f.nome === 'string' ? f.nome.slice(0, 60) : '', dados: f.dados }]
      : [],
  );
}

export interface EntradaArquivo {
  v: 1;
  frase: string;
  texto: string;
  escuro: string;
  capitulos: { n: string; s: string; t: string; sb: string; c: string[]; tom: string; f?: string }[];
  fotos: string[];
}

/** O que vai para a página pública de entrada. Fotos acima do limite ficam de fora (as primeiras têm prioridade). */
export function montarEntrada(loja: Pick<StoreInfo, 'vitrine'>, imagens: ImagemSalva[] = []): { arquivo: EntradaArquivo; semFoto: number } {
  const e = entradaDe(loja.vitrine?.entrada) ?? ENTRADA_PADRAO;
  const porId = new Map(imagens.map((i) => [i.id, i.dados]));
  let usado = 0;
  let semFoto = 0;
  const pega = (id: string | undefined) => {
    const d = id ? porId.get(id) : undefined;
    if (!d) return undefined;
    if (usado + d.length > LIMITE_FOTOS_ENTRADA) {
      semFoto++;
      return undefined;
    }
    usado += d.length;
    return d;
  };
  const fotos = e.fotos.map(pega).filter((x): x is string => !!x);
  const capitulos = e.capitulos.map((c) => {
    const f = pega(c.foto);
    return { n: c.nome, s: c.sub, t: c.texto, sb: c.sabia, c: c.combina, tom: c.tom, ...(f ? { f } : {}) };
  });
  return { arquivo: { v: 1, frase: e.frase, texto: e.texto, escuro: e.escuro, capitulos, fotos }, semFoto };
}

/** Endereço da página de entrada, ao lado do catálogo. */
export function linkEntrada(baseDoSistema: string, origem?: string): string {
  const base = baseDoSistema.split('#')[0].split('?')[0].replace(/[^/]*$/, '');
  const busca = [LOJA_ID && `loja=${LOJA_ID}`, origem && `o=${origem}`].filter(Boolean).join('&');
  return `${base}loja/${busca ? `?${busca}` : ''}`;
}

/** Ids de imagens que ninguém usa mais (para apagar da nuvem). */
export function imagensSoltas(e: ConfigEntrada | undefined, imagens: ImagemSalva[]): string[] {
  const usadas = new Set([...(e?.fotos ?? []), ...(e?.capitulos ?? []).map((c) => c.foto).filter(Boolean)]);
  return imagens.filter((i) => !usadas.has(i.id)).map((i) => i.id);
}
