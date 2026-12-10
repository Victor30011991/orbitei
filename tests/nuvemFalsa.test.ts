/** Nuvem falsa: cada loja com suas chaves e o caixa recusado onde as regras recusam (F16). */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Registro } from '../src/types';

const mem = new Map<string, string>();
beforeAll(() => {
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, String(v)),
    removeItem: (k: string) => void mem.delete(k),
  });
  vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {}, dispatchEvent() {} });
  vi.stubGlobal('StorageEvent', class { constructor(public type: string, public init: object) {} });
  vi.stubGlobal('navigator', { locks: { request: (_n: string, f: () => unknown) => Promise.resolve(f()) } });
});

const carregar = async () => {
  const f = await import('../src/nuvem/servicoFalso');
  const m = await import('../src/nuvem/modelo');
  return { f, m };
};
const como = (email: string) => mem.set('falso.usuario', email);
const DONO = 'dono@x.com';
const CAIXA = 'caixa@x.com';

describe('nuvem falsa', () => {
  beforeEach(() => mem.clear());

  it('catálogo, pedidos, histórico e cópias ficam separados por loja', async () => {
    const { f, m } = await carregar();
    como(DONO);
    expect(await f.criarLoja('loja-a', 'A', DONO)).toBe(true);
    expect(await f.criarLoja('loja-b', 'B', DONO)).toBe(true);
    m.definirLoja('loja-a');
    await f.publicarCardapio('{"a":1}');
    await f.registrar([{ id: 'r1', quando: '2026-12-09T10:00:00Z' } as Registro]);
    await f.salvarCopia({ id: 'c1', quando: '2026-12-09', produtos: 1, tamanho: 1, gz: 'x' });
    m.definirLoja('loja-b');
    expect(await f.lerHistorico()).toEqual([]);
    expect(await f.listarCopias()).toEqual([]);
    expect(mem.get('falso.publico.cardapio.loja-a')).toBe('{"a":1}');
    expect(mem.has('falso.publico.cardapio.loja-b')).toBe(false);
    m.definirLoja('loja-a');
    expect((await f.lerHistorico()).map((r) => r.id)).toEqual(['r1']);
  });

  it('não cadastra link que ainda tem dados de uma loja apagada (F10)', async () => {
    const { f, m } = await carregar();
    como(DONO);
    await f.criarLoja('velha', 'Velha', DONO);
    m.definirLoja('velha');
    await f.gravar([{ caminho: ['lojas', 'velha', 'produtos', 'p1'], dados: { nome: 'P' } }]);
    const db = JSON.parse(mem.get('falso.db')!);
    delete db['acessos/velha'];
    mem.set('falso.db', JSON.stringify(db));
    como('outro@x.com');
    expect(await f.criarLoja('velha', 'Peguei', 'outro@x.com')).toBe(false);
  });

  it('caixa: vende e mexe no estoque; não publica, não muda preço nem custo', async () => {
    const { f, m } = await carregar();
    como(DONO);
    await f.criarLoja('loja-c', 'C', DONO);
    await f.salvarEquipe('loja-c', [DONO, CAIXA], { [DONO]: 'dono', [CAIXA]: 'caixa' });
    m.definirLoja('loja-c');
    await f.gravar([{ caminho: ['lojas', 'loja-c', 'produtos', 'p1'], dados: { nome: 'P', custo: 100, venda: 200, estoque: 5 } }]);
    como(CAIXA);
    await f.gravar([
      { caminho: ['lojas', 'loja-c', 'produtos', 'p1'], dados: { estoque: m.inc(-1) }, campos: [['estoque']] },
      { caminho: ['lojas', 'loja-c', 'vendasDia', '2026-12-09'], dados: { dia: '2026-12-09', v: { v1: { total: 200 } } }, campos: [['dia'], ['v', 'v1']] },
    ]);
    expect(JSON.parse(mem.get('falso.db')!)['lojas/loja-c/produtos/p1'].estoque).toBe(4);
    const negado = { code: 'permission-denied' };
    await expect(f.publicarCardapio('{}')).rejects.toMatchObject(negado);
    await expect(f.gravar([{ caminho: ['lojas', 'loja-c', 'produtos', 'p1'], dados: { custo: 1 }, campos: [['custo']] }])).rejects.toMatchObject(negado);
    await expect(f.gravar([{ caminho: ['lojas', 'loja-c', 'meta', 'loja'], dados: {} }])).rejects.toMatchObject(negado);
    await expect(f.listarCopias()).rejects.toMatchObject(negado);
    // lote com uma gravação proibida: nada é gravado
    await expect(f.gravar([
      { caminho: ['lojas', 'loja-c', 'produtos', 'p1'], dados: { estoque: m.inc(-1) }, campos: [['estoque']] },
      { caminho: ['lojas', 'loja-c', 'produtos', 'p1'], apagar: true },
    ])).rejects.toMatchObject(negado);
    expect(JSON.parse(mem.get('falso.db')!)['lojas/loja-c/produtos/p1'].estoque).toBe(4);
    // outra loja: nem gravar
    m.definirLoja('loja-a');
    await expect(f.gravar([{ caminho: ['lojas', 'loja-a', 'vendasDia', '2026-12-09'], dados: { dia: '2026-12-09', v: {} } }])).rejects.toMatchObject(negado);
  });
});
