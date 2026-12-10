import { describe, expect, it } from 'vitest';
import { convidar, MAX_EQUIPE, membros, normalizarEmail, podeGerir, problemaNoEmail, remover, trocarPapel, type Equipe, type Mudanca, type Resultado } from '../src/core/equipe';
import { novoAcesso } from '../src/core/lojas';

const DONO = 'samara778@gmail.com';
const loja = (): Equipe => novoAcesso('jottav', 'JottaV', DONO);
const ok = (r: Resultado): Mudanca => {
  if (!r.ok) throw new Error(r.erro);
  return r.valor;
};

describe('e-mail da equipe', () => {
  it('normaliza para minúsculas e sem espaços', () => {
    expect(normalizarEmail('  Ana.Paula@Gmail.COM ')).toBe('ana.paula@gmail.com');
  });
  it('recusa e-mails ruins', () => {
    expect(problemaNoEmail('')).toMatch(/Escreva/);
    for (const e of ['ana', 'ana@', '@gmail.com', 'ana@gmail', 'ana gomes@gmail.com', 'ana@@gmail.com', 'ana..x@gmail.com']) expect(problemaNoEmail(e)).not.toBe('');
    expect(problemaNoEmail('Ana+loja@empresa.com.br')).toBe('');
  });
});

describe('convidar', () => {
  it('entra com o papel escolhido, em minúsculas', () => {
    const v = ok(convidar(loja(), ' Outro@Gmail.com', 'caixa'));
    expect(v.equipe).toEqual([DONO, 'outro@gmail.com']);
    expect(v.papeis).toEqual({ [DONO]: 'dono', 'outro@gmail.com': 'caixa' });
  });
  it('não repete quem já está, nem cria outro dono', () => {
    const a = { ...loja(), ...ok(convidar(loja(), 'outro@gmail.com', 'gerente')) };
    expect(convidar(a, 'OUTRO@gmail.com', 'caixa')).toMatchObject({ ok: false, erro: expect.stringMatching(/já está/) });
    expect(convidar(a, 'novo@gmail.com', 'dono')).toMatchObject({ ok: false });
    expect(convidar(a, 'nao-e-email', 'caixa')).toMatchObject({ ok: false });
  });
  it(`para em ${MAX_EQUIPE} pessoas, contando o dono`, () => {
    let a = loja();
    for (let i = 1; i < MAX_EQUIPE; i++) a = { ...a, ...ok(convidar(a, `p${i}@gmail.com`, 'caixa')) };
    expect(a.equipe).toHaveLength(MAX_EQUIPE);
    expect(convidar(a, 'mais@gmail.com', 'caixa')).toMatchObject({ ok: false, erro: expect.stringMatching(/máximo/) });
  });
});

describe('trocar papel e remover', () => {
  const comOutro = () => ({ ...loja(), ...ok(convidar(loja(), 'outro@gmail.com', 'caixa')) });
  it('troca o papel de quem está na equipe', () => {
    expect(ok(trocarPapel(comOutro(), 'outro@gmail.com', 'gerente')).papeis['outro@gmail.com']).toBe('gerente');
  });
  it('o dono não muda o próprio papel nem sai', () => {
    expect(trocarPapel(comOutro(), DONO, 'caixa').ok).toBe(false);
    expect(remover(comOutro(), DONO.toUpperCase()).ok).toBe(false);
    expect(trocarPapel(comOutro(), 'outro@gmail.com', 'dono').ok).toBe(false);
  });
  it('remove a pessoa e o papel dela', () => {
    const v = ok(remover(comOutro(), 'outro@gmail.com'));
    expect(v).toEqual({ equipe: [DONO], papeis: { [DONO]: 'dono' } });
    expect(remover({ ...loja(), ...v }, 'outro@gmail.com').ok).toBe(false);
  });
  it('papéis ficam só para quem está na equipe, e o dono sempre dentro', () => {
    const torto: Equipe = { dono: DONO, equipe: ['x@gmail.com', 'x@gmail.com'], papeis: { 'x@gmail.com': 'gerente', 'saiu@gmail.com': 'caixa' } };
    const v = ok(convidar(torto, 'y@gmail.com', 'caixa'));
    expect(v.equipe).toEqual([DONO, 'x@gmail.com', 'y@gmail.com']);
    expect(Object.keys(v.papeis).sort()).toEqual([...v.equipe].sort());
    expect(v.papeis[DONO]).toBe('dono');
  });
});

describe('quem gerencia e a lista', () => {
  it('só o dono e a Ominis gerenciam', () => {
    const a = comGerente();
    expect(podeGerir(a, DONO)).toBe(true);
    expect(podeGerir(a, 'J.Victor.Baros.Live@gmail.com')).toBe(true);
    expect(podeGerir(a, 'ger@gmail.com')).toBe(false);
  });
  it('dono primeiro, depois gerentes e caixas', () => {
    expect(membros(comGerente()).map((m) => m.papel)).toEqual(['dono', 'gerente', 'caixa']);
  });
});

function comGerente(): Equipe {
  let a = loja();
  a = { ...a, ...ok(convidar(a, 'aaa@gmail.com', 'caixa')) };
  return { ...a, ...ok(convidar(a, 'ger@gmail.com', 'gerente')) };
}
