/** R1: o que o papel não pode nem sai do aparelho, e uma recusa da nuvem nunca segura as vendas. */
import { beforeEach, describe, expect, it } from 'vitest';
import { podeGravar } from '../src/core/permissoes';
import { definirLoja, dividir, nuvemVazia, type Estado, type Nuvem, type Op } from '../src/nuvem/modelo';
import { desfazerOps, enviarSeparando, filtrarPorPapel } from '../src/nuvem/papelNuvem';
import { defaultSettings, defaultStore } from '../src/core/defaults';
import type { Product, Venda } from '../src/types';

const DIA = '2026-12-09';
// uma vez só: as configurações padrão têm datas do momento
const CFG = defaultSettings();
const LOJA = defaultStore();
const prod = (id: string, extra: Partial<Product> = {}) => ({ id, nome: id, categoria: 'A', unidade: 'un', custo: 100, venda: 200, estoque: 10, ...extra }) as unknown as Product;
const venda = (id: string, extra: Partial<Venda> = {}): Venda => ({ id, quando: `${DIA}T15:00:00.000Z`, itens: [], desconto: 0, total: 500, pagamento: 'pix', pagamentoLabel: 'Pix', taxa: 0, cliente: '', ...extra });
const estado = (vendas: Venda[], loja = LOJA, produtos = [prod('p1')]): Estado => ({ lista: { nome: 'L', categorias: ['A'], produtos }, loja, config: { ...CFG, vendas } });

/** Nuvem de mentira que confere as regras (podeGravar) e recusa o lote inteiro, como o Firestore. */
function nuvemComRegras(papel: 'caixa' | 'dono', inicial: Nuvem) {
  const docs = new Map<string, Record<string, unknown>>();
  const chave = (c: string[]) => c.join('/');
  if (inicial.raiz) docs.set('lojas/loja', inicial.raiz as unknown as Record<string, unknown>);
  for (const [d, v] of inicial.dias) docs.set(`lojas/loja/vendasDia/${d}`, { dia: d, v });
  for (const [id, p] of inicial.produtos) docs.set(`lojas/loja/produtos/${id}`, p as unknown as Record<string, unknown>);
  const lotes: Op[][] = [];
  const gravar = async (ops: Op[]) => {
    lotes.push(ops);
    for (const op of ops) if (!podeGravar(papel, op, docs.get(chave(op.caminho)))) throw Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' });
    for (const op of ops) {
      const k = chave(op.caminho);
      const atual = docs.get(k) ?? {};
      if (op.caminho[2] === 'vendasDia') docs.set(k, { ...atual, dia: op.dados!.dia, v: { ...((atual.v as object) ?? {}), ...(op.dados!.v as object) } });
      else docs.set(k, op.campos ? { ...atual, ...op.dados } : op.dados!);
    }
  };
  const vendasDoDia = () => Object.keys((docs.get(`lojas/loja/vendasDia/${DIA}`)?.v as object) ?? {});
  return { gravar, lotes, vendasDoDia };
}

describe('caixa: o que não pode nem é enviado', () => {
  beforeEach(() => definirLoja('loja'));

  it('mudar o estilo da página da loja é tirado do lote; a venda segue', () => {
    const base = dividir(estado([]));
    const loja = { ...LOJA, nomeFantasia: 'Outro nome' };
    const atual = dividir(estado([venda('v1')], loja));
    const { ops, recusadas, permitido } = filtrarPorPapel('caixa', base, atual);
    expect(recusadas.map((o) => o.caminho[2])).toEqual(['meta']);
    expect(ops.map((o) => o.caminho[2])).toEqual(['vendasDia']);
    // a tela volta ao que a nuvem tem na loja, e fica com a venda
    expect(permitido.loja).toEqual(base.loja);
    expect(Object.keys(permitido.dias.get(DIA)!)).toEqual(['v1']);
  });

  it('custo e preço de produto não saem; o estoque da venda sai', () => {
    const base = dividir(estado([]));
    const atual = dividir(estado([venda('v1')], LOJA, [prod('p1', { custo: 1, estoque: 9 })]));
    const { ops, recusadas, permitido } = filtrarPorPapel('caixa', base, atual);
    expect(recusadas).toHaveLength(1);
    expect(ops.some((o) => o.caminho[2] === 'vendasDia')).toBe(true);
    expect(permitido.produtos.get('p1')!.custo).toBe(100);
  });

  it('na raiz, guarda vendas pausadas e larga o resto da configuração', () => {
    const base = dividir(estado([]));
    const e = estado([]);
    e.config = { ...e.config, vendasPausadas: [{ id: 'x', quando: DIA, cliente: '', linhas: [] }], prazoFiado: 99 };
    const { ops, recusadas, permitido } = filtrarPorPapel('caixa', base, dividir(e));
    expect(recusadas).toHaveLength(1);
    expect(ops).toHaveLength(1);
    expect((permitido.raiz!.config as { vendasPausadas?: unknown[] }).vendasPausadas).toHaveLength(1);
    expect(permitido.raiz!.config.prazoFiado).toBe(base.raiz!.config.prazoFiado);
  });

  it('cancelar venda vai sozinho, com `c`, e só ganha `cancelada`', () => {
    const base = dividir(estado([venda('v1')]));
    const atual = dividir(estado([venda('v1', { cancelada: `${DIA}T16:00:00Z` }), venda('v2')]));
    const { ops, recusadas } = filtrarPorPapel('caixa', base, atual);
    expect(recusadas).toEqual([]);
    const c = ops.find((o) => o.dados && 'c' in o.dados)!;
    expect(c.dados!.c).toBe('v1');
    expect(Object.keys(c.dados!.v as object)).toEqual(['v1']);
  });

  it('caixa não muda o valor de uma venda já feita', () => {
    const base = dividir(estado([venda('v1')]));
    const atual = dividir(estado([venda('v1', { total: 1 })]));
    const { ops, recusadas } = filtrarPorPapel('caixa', base, atual);
    expect(ops).toEqual([]);
    expect(recusadas).toHaveLength(1);
  });

  it('dono manda tudo', () => {
    const base = dividir(estado([]));
    const atual = dividir(estado([venda('v1')], { ...LOJA, nomeFantasia: 'X' }));
    expect(filtrarPorPapel('dono', base, atual).recusadas).toEqual([]);
  });
});

describe('recusa não bloqueia vendas', () => {
  beforeEach(() => definirLoja('loja'));

  it('a nuvem recusa a mudança na loja; a venda chega mesmo assim', async () => {
    const base = dividir(estado([]));
    const n = nuvemComRegras('caixa', base);
    // sem o filtro (ex.: o papel mudou depois de abrir): o lote vai com a gravação proibida
    const loja = { ...LOJA, nomeFantasia: 'Outro' };
    const ops = filtrarPorPapel('dono', base, dividir(estado([venda('v1')], loja))).ops;
    const { recusadas } = await enviarSeparando(n.gravar, ops);
    expect(recusadas.map((o) => o.caminho[2])).toEqual(['meta']);
    expect(n.vendasDoDia()).toEqual(['v1']);
  });

  it('depois de uma recusa, a próxima venda também chega', async () => {
    const base = dividir(estado([]));
    const n = nuvemComRegras('caixa', base);
    const proibida = filtrarPorPapel('dono', base, dividir(estado([], { ...LOJA, nomeFantasia: 'X' }))).ops;
    expect((await enviarSeparando(n.gravar, proibida)).recusadas).toHaveLength(1);
    const ops = filtrarPorPapel('caixa', base, dividir(estado([venda('v2')]))).ops;
    expect((await enviarSeparando(n.gravar, ops)).recusadas).toEqual([]);
    expect(n.vendasDoDia()).toEqual(['v2']);
  });

  it('erro de internet não vira recusa (sobe para quem chamou)', async () => {
    const ops: Op[] = [{ caminho: ['lojas', 'loja', 'vendasDia', DIA], dados: { dia: DIA, v: {} } }];
    await expect(enviarSeparando(async () => Promise.reject(Object.assign(new Error('x'), { code: 'unavailable' })), ops)).rejects.toThrow();
  });

  it('desfazer volta só a parte recusada', () => {
    const antes = dividir(estado([]));
    const agora = dividir(estado([venda('v1')], { ...LOJA, nomeFantasia: 'X' }));
    const meta: Op = { caminho: ['lojas', 'loja', 'meta', 'loja'], dados: {} };
    const r = desfazerOps(agora, antes, [meta]);
    expect(r.loja).toEqual(antes.loja);
    expect(r.dias.get(DIA)).toBeTruthy();
    expect(desfazerOps(nuvemVazia(), nuvemVazia(), [])).toEqual(nuvemVazia());
  });
});
