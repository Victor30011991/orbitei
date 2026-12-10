import { describe, expect, it } from 'vitest';
import { mensagemLogin, problemaEmail, problemaSenha } from '../src/core/errosLogin';

describe('login', () => {
  it('erros em português claro', () => {
    expect(mensagemLogin('auth/invalid-credential')).toMatch(/não conferem/);
    expect(mensagemLogin('auth/email-already-in-use')).toMatch(/já tem conta/);
    expect(mensagemLogin('qualquer')).toMatch(/Não foi possível/);
  });
  it('valida e-mail e senha', () => {
    expect(problemaEmail('')).toMatch(/Escreva/);
    expect(problemaEmail('ana@loja')).not.toBe('');
    expect(problemaEmail(' ana@loja.com ')).toBe('');
    expect(problemaSenha('', false)).toMatch(/Escreva/);
    expect(problemaSenha('1234567', true)).toMatch(/8/);
    expect(problemaSenha('1234567', false)).toBe('');
    expect(problemaSenha('12345678', true)).toBe('');
  });
});
