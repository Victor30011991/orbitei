import { describe, expect, it } from 'vitest';
import type { Acesso } from '../src/core/lojas';
import { buscarLojas, comPlano, contarPlanos, dataBR, filtrarLojas, linkCatalogo, nomePlano, tamanhoEquipe } from '../src/core/ominis';

const loja = (id: string, nome: string, dono: string, plano: Acesso['plano'], equipe: string[] = [dono]): Acesso => ({
  id, nome, dono, equipe, papeis: { [dono]: 'dono' }, plano, criado: '2026-12-01T10:00:00.000Z',
});
const LOJAS = [
  loja('temperei', 'Temperei', 'samara778@gmail.com', 'ativo', ['samara778@gmail.com', 'a@x.com']),
  loja('jottav', 'JottaV Burguer', 'jv@gmail.com', 'teste'),
  loja('emporio-zica', 'Empório Dona Zica', 'zica@gmail.com', 'atrasado'),
  loja('cafe-bom', 'Café Bom', 'cafe@gmail.com', 'teste'),
];

describe('painel Ominis', () => {
  it('busca por nome sem acento, por link e por dono', () => {
    expect(buscarLojas(LOJAS, 'emporio').map((l) => l.id)).toEqual(['emporio-zica']);
    expect(buscarLojas(LOJAS, 'CAFÉ').map((l) => l.id)).toEqual(['cafe-bom']);
    expect(buscarLojas(LOJAS, 'jottav').map((l) => l.id)).toEqual(['jottav']);
    expect(buscarLojas(LOJAS, 'orbitei.com.br/temperei').map((l) => l.id)).toEqual(['temperei']);
    expect(buscarLojas(LOJAS, 'samara778').map((l) => l.id)).toEqual(['temperei']);
    expect(buscarLojas(LOJAS, '   ')).toHaveLength(4);
    expect(buscarLojas(LOJAS, 'nada-disso')).toEqual([]);
  });
  it('filtra por plano e ordena por nome', () => {
    expect(filtrarLojas(LOJAS, '', 'todos').map((l) => l.id)).toEqual(['cafe-bom', 'emporio-zica', 'jottav', 'temperei']);
    expect(filtrarLojas(LOJAS, '', 'teste').map((l) => l.id)).toEqual(['cafe-bom', 'jottav']);
    expect(filtrarLojas(LOJAS, 'gmail', 'atrasado').map((l) => l.id)).toEqual(['emporio-zica']);
    expect(filtrarLojas(LOJAS, '', 'pausado')).toEqual([]);
  });
  it('conta total e cada plano', () => {
    expect(contarPlanos(LOJAS)).toEqual({ total: 4, teste: 2, ativo: 1, atrasado: 1, pausado: 0 });
    expect(contarPlanos([])).toEqual({ total: 0, teste: 0, ativo: 0, atrasado: 0, pausado: 0 });
  });
  it('muda o plano só da loja certa', () => {
    const nova = comPlano(LOJAS, 'jottav', 'ativo');
    expect(nova.find((l) => l.id === 'jottav')!.plano).toBe('ativo');
    expect(contarPlanos(nova)).toMatchObject({ teste: 1, ativo: 2 });
    expect(LOJAS.find((l) => l.id === 'jottav')!.plano).toBe('teste');
  });
  it('formata data, equipe, plano e link do catálogo', () => {
    expect(dataBR('2026-12-09T13:00:00.000Z')).toBe('09/12/2026');
    expect(dataBR('')).toBe('');
    expect(tamanhoEquipe(LOJAS[0])).toBe(2);
    expect(nomePlano('atrasado')).toBe('Atrasada');
    expect(linkCatalogo('https://orbitei.com.br/#/ominis', 'jottav')).toBe('https://orbitei.com.br/cardapio/?loja=jottav');
    expect(linkCatalogo('http://localhost:4202/index.html?x=1#/ominis', 'temperei')).toBe('http://localhost:4202/cardapio/?loja=temperei');
  });
});
