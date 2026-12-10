import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

interface Lib {
  LIMITE_ITENS: number;
  linhasNoPedido(c: Record<string, number>, linhasDe?: (k: string) => number): number;
  cabeNoPedido(c: Record<string, number>, chave: string, linhasDe?: (k: string) => number): boolean;
  pedidoNuvem(d: Record<string, unknown>): { fields: { itens: { arrayValue: { values: unknown[] } } } };
}
const m = { exports: {} as unknown };
new Function('module', readFileSync('public/cardapio/lib.js', 'utf8'))(m);
const L = m.exports as Lib;

const cheio = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => ['i:' + i, 1]));

describe('limite de 40 produtos diferentes no pedido', () => {
  it('o limite é 40, o mesmo que a nuvem grava', () => {
    expect(L.LIMITE_ITENS).toBe(40);
    const itens = Array.from({ length: 45 }, (_, i) => ({ i: 'p' + i, n: 'P' + i, g: 1, total: 100 }));
    expect(L.pedidoNuvem({ itens, nome: 'A', telefone: '1', endereco: '', obs: '', modo: 'retirada' }).fields.itens.arrayValue.values).toHaveLength(40);
  });

  it('deixa pôr o 40º e recusa o 41º', () => {
    expect(L.cabeNoPedido(cheio(39), 'i:novo')).toBe(true);
    expect(L.cabeNoPedido(cheio(40), 'i:novo')).toBe(false);
  });

  it('o que já está no pedido sempre pode aumentar', () => {
    expect(L.cabeNoPedido(cheio(40), 'i:3')).toBe(true);
    expect(L.cabeNoPedido(cheio(45), 'i:3')).toBe(true);
  });

  it('kit conta as partes dele (vira um produto por parte na loja)', () => {
    const partes = (k: string) => (k.startsWith('k:') ? 3 : 1);
    const c = { ...cheio(36), 'k:mix': 1 };
    expect(L.linhasNoPedido(c, partes)).toBe(39);
    expect(L.cabeNoPedido(c, 'i:novo', partes)).toBe(true);
    expect(L.cabeNoPedido(c, 'k:outro', partes)).toBe(false);
    expect(L.cabeNoPedido(cheio(37), 'k:outro', partes)).toBe(true);
  });

  it('ignora chaves zeradas', () => {
    expect(L.linhasNoPedido({ 'i:a': 0, 'i:b': 2 })).toBe(1);
  });
});
