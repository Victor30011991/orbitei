import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ehOminis, linkDe, linkPublico, novoAcesso, papelDe, problemaNoLink, sugestoes } from '../src/core/lojas';
import { definirLoja, dividir, LOJA_ID, nuvemVazia, planejarEscritas } from '../src/nuvem/modelo';
import { defaultSettings, defaultStore } from '../src/core/defaults';

describe('link da loja', () => {
  it('vira link sem acento, espaço nem símbolo', () => {
    expect(linkDe('JottaV Burguer')).toBe('jottav-burguer');
    expect(linkDe('  Empório Dona Zicá!! ')).toBe('emporio-dona-zica');
    expect(linkDe('Pão & Café')).toBe('pao-e-cafe');
  });
  it('recusa links ruins e os do sistema', () => {
    expect(problemaNoLink('jottav')).toBe('');
    expect(problemaNoLink('ab')).not.toBe('');
    expect(problemaNoLink('-loja')).not.toBe('');
    expect(problemaNoLink('loja--x')).not.toBe('');
    expect(problemaNoLink('Loja')).not.toBe('');
    expect(problemaNoLink('cardapio')).toMatch(/sistema/);
    expect(problemaNoLink('admin')).toMatch(/sistema/);
  });
  it('sugere outros quando já existe', () => {
    const s = sugestoes('jottav', 'Burguer');
    expect(s[0]).toBe('jottav-burguer');
    expect(s.every((x) => problemaNoLink(x) === '')).toBe(true);
  });
  it('monta o endereço público', () => {
    expect(linkPublico('https://orbitei.com.br', 'jottav')).toBe('https://orbitei.com.br/jottav');
  });
});

describe('acesso', () => {
  it('quem cadastra vira dono, em teste', () => {
    const a = novoAcesso('jottav', 'JottaV', 'Samara778@gmail.com', new Date('2026-12-09T12:00:00Z'));
    expect(a).toEqual({ nome: 'JottaV', dono: 'samara778@gmail.com', equipe: ['samara778@gmail.com'], papeis: { 'samara778@gmail.com': 'dono' }, plano: 'teste', criado: '2026-12-09T12:00:00.000Z' });
    expect(papelDe(a, 'samara778@gmail.com')).toBe('dono');
    expect(papelDe(a, 'outro@gmail.com')).toBe('');
  });
  it('a Ominis entra em qualquer loja como gerente', () => {
    expect(ehOminis('J.Victor.Baros.Live@gmail.com')).toBe(true);
    expect(papelDe({ equipe: ['x@y.com'], papeis: {} }, 'j.victor.baros.live@gmail.com')).toBe('gerente');
  });
});

describe('cada loja grava só no seu lugar', () => {
  it('o caminho segue a loja aberta', () => {
    const e = { lista: { nome: 'L', produtos: [], categorias: [] }, loja: defaultStore(), config: defaultSettings() };
    definirLoja('jottav');
    expect(LOJA_ID).toBe('jottav');
    expect(planejarEscritas(nuvemVazia(), dividir(e)).every((op) => op.caminho.slice(0, 2).join('/') === 'lojas/jottav')).toBe(true);
    definirLoja('temperei');
    expect(planejarEscritas(nuvemVazia(), dividir(e)).every((op) => op.caminho.slice(0, 2).join('/') === 'lojas/temperei')).toBe(true);
  });
});

describe('links públicos levam a loja junto', () => {
  it('catálogo e página da loja', async () => {
    const { linkCardapio } = await import('../src/core/vitrine');
    definirLoja('');
    expect(linkCardapio('https://a.github.io/s/', 'instagram')).toBe('https://a.github.io/s/cardapio/?o=instagram');
    definirLoja('jottav');
    expect(linkCardapio('https://a.github.io/s/', 'instagram')).toBe('https://a.github.io/s/cardapio/?loja=jottav&o=instagram');
    expect(linkCardapio('https://a.github.io/s/')).toBe('https://a.github.io/s/cardapio/?loja=jottav');
    definirLoja('');
  });
  it('o site lê só a loja do link', () => {
    const m: { exports: Record<string, (...a: unknown[]) => unknown> } = { exports: {} };
    new Function('module', readFileSync('public/cardapio/lib.js', 'utf8'))(m);
    const L = m.exports as unknown as { lojaDoLink: (s: string) => string; nuvemDaLoja: (c: object, l: string) => { doc: (c: string) => string } | null };
    expect(L.lojaDoLink('?loja=jottav&o=instagram')).toBe('jottav');
    expect(L.lojaDoLink('?loja=../x')).toBe('');
    expect(L.nuvemDaLoja({ projeto: '', chave: '' }, 'jottav')).toBeNull();
    expect(L.nuvemDaLoja({ projeto: 'orbitei', chave: 'K' }, 'jottav')?.doc('publico/cardapio')).toBe('https://firestore.googleapis.com/v1/projects/orbitei/databases/(default)/documents/lojas/jottav/publico/cardapio?key=K');
  });
});
