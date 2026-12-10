import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { defaultStore } from '../src/core/defaults';
import { PALETAS } from '../src/core/entrada';
import { VITRINE_PADRAO, montarCardapio, vitrineDe } from '../src/core/vitrine';
import type { ListState } from '../src/types';

interface Status { aberto: boolean; texto: string }
interface Lib {
  statusRestaurante(h: unknown, agora: Date): Status | null;
  temaRestaurante(c: Record<string, string>, tema: string): { escuro: boolean; v: Record<string, string> };
  contraste(a: string, b: string): number;
}
const m = { exports: {} as unknown };
new Function('module', readFileSync('public/cardapio/lib.js', 'utf8'))(m);
const L = m.exports as Lib;

// dom = 0 … sáb = 6. 2026-12-07 é segunda.
const H = [null, ['18:00', '23:00'], ['18:00', '23:00'], ['18:00', '23:00'], ['18:00', '23:00'], ['18:00', '02:00'], ['18:00', '02:00']];
const em = (dia: number, hora: string) => new Date(`2026-12-${String(6 + dia).padStart(2, '0')}T${hora}:00`);

describe('modo restaurante: aberto agora', () => {
  it('sem horários não inventa nada', () => {
    expect(L.statusRestaurante(undefined, new Date())).toBeNull();
    expect(L.statusRestaurante([], new Date())).toBeNull();
    expect(L.statusRestaurante([null, null, null, null, null, null, null], new Date())).toBeNull();
    expect(L.statusRestaurante([['x', 'y'], null, null, null, null, null, null], new Date())).toBeNull();
  });
  it('aberto até o fechamento do dia', () => {
    expect(L.statusRestaurante(H, em(3, '19:30'))).toEqual({ aberto: true, texto: 'Aberto até 23h' });
    expect(L.statusRestaurante(H, em(3, '23:00'))?.aberto).toBe(false);
  });
  it('antes de abrir e depois de fechar', () => {
    expect(L.statusRestaurante(H, em(3, '10:00'))).toEqual({ aberto: false, texto: 'Fechado · abre às 18h' });
    expect(L.statusRestaurante(H, em(3, '23:30'))).toEqual({ aberto: false, texto: 'Fechado · abre amanhã às 18h' });
    // domingo fechado: sábado de madrugada já passou, abre segunda
    expect(L.statusRestaurante(H, em(7, '12:00'))).toEqual({ aberto: false, texto: 'Fechado · abre amanhã às 18h' });
  });
  it('horário que passa da meia-noite', () => {
    expect(L.statusRestaurante(H, em(5, '23:50'))).toEqual({ aberto: true, texto: 'Aberto até 2h' });
    expect(L.statusRestaurante(H, em(6, '01:30'))).toEqual({ aberto: true, texto: 'Aberto até 2h' });
    expect(L.statusRestaurante(H, em(7, '01:59'))?.aberto).toBe(true); // domingo 1h59, ainda é a noite de sábado
    expect(L.statusRestaurante(H, em(7, '02:00'))?.aberto).toBe(false);
  });
  it('fechado vários dias diz o dia da semana', () => {
    const so = [null, null, null, null, null, ['18:00', '23:00'], null];
    expect(L.statusRestaurante(so, em(1, '12:00'))?.texto).toBe('Fechado · abre sexta às 18h');
  });
});

describe('modo restaurante: cores', () => {
  const textos: [string, string][] = [
    ['--r-texto', '--r-bg'], ['--r-texto', '--r-sup'], ['--r-texto', '--r-sup2'],
    ['--r-texto2', '--r-bg'], ['--r-texto2', '--r-sup'], ['--r-texto2', '--r-sup2'],
    ['--r-acao-t', '--r-acao'], ['--r-dest-t', '--r-dest'], ['--r-selo-t', '--r-selo'],
    ['--r-ok', '--r-sup'], ['--r-fechado', '--r-sup'], ['--r-acao-tx', '--r-sup'],
  ];
  it('JottaV (ketchup e mostarda): escuro com destaque vermelho e botão mostarda; claro ao contrário', () => {
    const cores = { p: '#C8231C', d: '#F3B229', f: '#F6EEDD', k: '#1C1210' };
    const e = L.temaRestaurante(cores, 'escuro').v, c = L.temaRestaurante(cores, 'claro').v;
    expect([e['--r-bg'], e['--r-dest'], e['--r-acao']]).toEqual(['#1C1210', '#C8231C', '#F3B229']);
    expect([c['--r-bg'], c['--r-dest'], c['--r-acao']]).toEqual(['#F6EEDD', '#F3B229', '#C8231C']);
  });
  it('todo texto passa no contraste AA, com qualquer par de cores, nos dois temas', () => {
    const pares = [...PALETAS.map((p) => ({ p: p.primaria, d: p.destaque, f: p.fundo, k: p.escuro })), { p: '#888888', d: '#7F7F7F', f: '#999999', k: '#555555' }, { p: '#FFFF00', d: '#00FFFF', f: '', k: '' }];
    for (const cores of pares)
      for (const tema of ['escuro', 'claro']) {
        const v = L.temaRestaurante(cores, tema).v;
        for (const [t, f] of textos) expect(L.contraste(v[t], v[f]), `${cores.p}/${cores.d} ${tema}: ${t} sobre ${f}`).toBeGreaterThanOrEqual(4.5);
      }
  });
});

describe('modo restaurante: publicação', () => {
  const lista: ListState = { nome: 'L', categorias: ['Lanches'], produtos: [{ id: 'x', nome: 'Smash', categoria: 'Lanches', unidade: 'un', custo: 900, custosAdicionais: 0, venda: 1899, propQtd: 1, propUnidade: 'un' } as never] };
  it('empório não ganha campo novo', () => {
    const a = montarCardapio(lista, { ...defaultStore(), vitrine: { ...VITRINE_PADRAO } }, null).arquivo.loja;
    expect(a.estilo).toBeUndefined();
    expect(a.tema).toBeUndefined();
  });
  it('restaurante publica estilo, tema e o par de cores', () => {
    const vitrine = { ...VITRINE_PADRAO, visual: { estilo: 'restaurante' as const, tema: 'claro' as const, principal: '#C8231C', destaque: '#F3B229', papel: '#F6EEDD', escuro: '#1C1210' } };
    const a = montarCardapio(lista, { ...defaultStore(), vitrine }, null).arquivo.loja;
    expect(a.estilo).toBe('restaurante');
    expect(a.tema).toBe('claro');
    expect(a.cores).toMatchObject({ p: '#C8231C', d: '#F3B229', f: '#F6EEDD', k: '#1C1210' });
    const sem = montarCardapio(lista, { ...defaultStore(), vitrine: { ...VITRINE_PADRAO, visual: { estilo: 'restaurante' as const } } }, null).arquivo.loja;
    expect(sem.tema).toBe('escuro');
  });
  it('lê estilo e tema guardados e descarta valores estranhos', () => {
    expect(vitrineDe({ vitrine: { visual: { estilo: 'restaurante', tema: 'claro' } } as never }).visual).toEqual({ estilo: 'restaurante', tema: 'claro' });
    expect(vitrineDe({ vitrine: { visual: { estilo: 'x', tema: 'y' } } as never }).visual).toBeUndefined();
  });
});
