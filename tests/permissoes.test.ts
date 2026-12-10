import { describe, expect, it } from 'vitest';
import { ACOES_CAIXA, pode, podeGravar, type Acao } from '../src/core/permissoes';
import { del, inc } from '../src/nuvem/modelo';

const TODAS: Acao[] = ['vender', 'caixa', 'clientes', 'contas', 'pedidos', 'listaCompras', 'produtos', 'custos', 'lotes', 'orcamentos', 'loja', 'publicar', 'config', 'importar', 'copias', 'relatorios', 'apagar', 'equipe', 'nomeLoja'];
const L = (...p: string[]) => ['lojas', 'x', ...p];

describe('pode(papel, ação)', () => {
  it('dono faz tudo; gerente tudo menos equipe e nome da loja', () => {
    for (const a of TODAS) expect(pode('dono', a)).toBe(true);
    for (const a of TODAS) expect(pode('gerente', a)).toBe(a !== 'equipe' && a !== 'nomeLoja');
  });
  it('caixa: só PDV, caixa, clientes, contas, pedidos e lista de compras', () => {
    for (const a of TODAS) expect(pode('caixa', a)).toBe(ACOES_CAIXA.includes(a));
    for (const a of ['publicar', 'custos', 'lotes', 'produtos', 'loja', 'config', 'copias', 'apagar'] as Acao[]) expect(pode('caixa', a)).toBe(false);
  });
  it('sem papel não faz nada', () => {
    for (const a of TODAS) expect(pode('', a)).toBe(false);
  });
});

describe('podeGravar: o mesmo que firestore.rules', () => {
  const raiz = { nome: 'L', categorias: [], ordem: [], config: { taxa: 1, vendasPausadas: [] } };
  it('dono e gerente gravam tudo da loja', () => {
    for (const p of ['dono', 'gerente'] as const) {
      expect(podeGravar(p, { caminho: L('publico', 'cardapio'), dados: { json: '' } })).toBe(true);
      expect(podeGravar(p, { caminho: L('lotes', 'a'), apagar: true }, {})).toBe(true);
      expect(podeGravar(p, { caminho: L('meta', 'loja'), dados: {} })).toBe(true);
    }
  });
  it('ninguém grava fora de lojas/ nem sem papel', () => {
    expect(podeGravar('dono', { caminho: ['acessos', 'x'], dados: {} })).toBe(false);
    expect(podeGravar('', { caminho: L('vendasDia', '2026-12-09'), dados: { dia: '2026-12-09', v: {} } })).toBe(false);
  });
  it('caixa: raiz só vendas pausadas e lista de compras', () => {
    const ok = { caminho: L(), dados: { config: { ...raiz.config, vendasPausadas: [{ id: 'p' }], compras: ['a'] } }, campos: [['config']] };
    expect(podeGravar('caixa', ok, raiz)).toBe(true);
    expect(podeGravar('caixa', { ...ok, dados: { config: { ...raiz.config, taxa: 0 } } }, raiz)).toBe(false);
    expect(podeGravar('caixa', { caminho: L(), dados: { nome: 'outro' }, campos: [['nome']] }, raiz)).toBe(false);
    expect(podeGravar('caixa', { caminho: L(), dados: raiz }, raiz)).toBe(false);
  });
  it('caixa: produto só o estoque (por incremento), nunca preço, custo, criar ou apagar', () => {
    const atual = { nome: 'A', custo: 100, estoque: 3 };
    expect(podeGravar('caixa', { caminho: L('produtos', 'a'), dados: { estoque: inc(-1) }, campos: [['estoque']] }, atual)).toBe(true);
    expect(podeGravar('caixa', { caminho: L('produtos', 'a'), dados: { custo: 1 }, campos: [['custo']] }, atual)).toBe(false);
    expect(podeGravar('caixa', { caminho: L('produtos', 'a'), dados: { estoque: inc(-1), venda: 1 }, campos: [['estoque'], ['venda']] }, atual)).toBe(false);
    expect(podeGravar('caixa', { caminho: L('produtos', 'b'), dados: { nome: 'B' } })).toBe(false);
    expect(podeGravar('caixa', { caminho: L('produtos', 'a'), apagar: true }, atual)).toBe(false);
  });
  it('caixa: vendas do dia, sem apagar venda', () => {
    const d = '2026-12-09';
    expect(podeGravar('caixa', { caminho: L('vendasDia', d), dados: { dia: d, v: { v1: { total: 1 } } }, campos: [['dia'], ['v', 'v1']] })).toBe(true);
    expect(podeGravar('caixa', { caminho: L('vendasDia', d), dados: { dia: d, v: { v1: del() } }, campos: [['dia'], ['v', 'v1']] }, {})).toBe(false);
    expect(podeGravar('caixa', { caminho: L('vendasDia', d), dados: { dia: '2020-01-01', v: {} } })).toBe(false);
    expect(podeGravar('caixa', { caminho: L('vendasDia', d), apagar: true }, {})).toBe(false);
  });
  it('caixa: clientes, contas e caixa (sem apagar); histórico só acrescenta', () => {
    for (const c of ['clientes', 'contas', 'caixas']) {
      expect(podeGravar('caixa', { caminho: L(c, 'a'), dados: { id: 'a' } })).toBe(true);
      expect(podeGravar('caixa', { caminho: L(c, 'a'), apagar: true }, {})).toBe(false);
    }
    expect(podeGravar('caixa', { caminho: L('historico', 'h1'), dados: {} })).toBe(true);
    expect(podeGravar('caixa', { caminho: L('historico', 'h1'), dados: {} }, { velho: 1 })).toBe(false);
  });
  it('caixa: pedido só situação e venda pausada', () => {
    const atual = { situacao: 'novo', total: 10 };
    expect(podeGravar('caixa', { caminho: L('pedidos', 'p'), dados: { situacao: 'pronto' } }, atual)).toBe(true);
    expect(podeGravar('caixa', { caminho: L('pedidos', 'p'), dados: { situacao: 'entregue', vendaPausada: 'v' } }, atual)).toBe(true);
    expect(podeGravar('caixa', { caminho: L('pedidos', 'p'), dados: { situacao: 'sumiu' } }, atual)).toBe(false);
    expect(podeGravar('caixa', { caminho: L('pedidos', 'p'), dados: { total: 0 } }, atual)).toBe(false);
  });
  it('caixa nunca: público, página da loja, lotes, cópias, orçamentos, imagens', () => {
    for (const c of [['publico', 'cardapio'], ['publico', 'entrada'], ['meta', 'loja'], ['lotes', 'a'], ['copias', 'a'], ['orcamentos', 'a'], ['imagens', 'a'], ['fontes', 'a']]) {
      expect(podeGravar('caixa', { caminho: L(...c), dados: {} })).toBe(false);
    }
  });
});
