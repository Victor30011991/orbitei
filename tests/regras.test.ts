/**
 * Teste "de mesa" das regras do Firestore (sem emulador: a rede está bloqueada).
 * Confere a estrutura do arquivo e as frases das regras críticas. Mudou a regra? Atualize aqui de propósito.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RESERVADOS } from '../src/core/lojas';

const R = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
/** só o código (sem comentários) e com espaços normalizados */
const codigo = R.split('\n').map((l) => l.replace(/\/\/.*$/, '')).join('\n');
const plano = codigo.replace(/\s+/g, ' ');
/** do `{` em `de` até a chave que fecha (ignora chaves dentro de 'textos', como em regex {4}) */
function ate(de: number): string {
  let n = 0;
  let aspas = false;
  for (let j = de; j < plano.length; j++) {
    const c = plano[j];
    if (c === "'") aspas = !aspas;
    else if (!aspas && c === '{') n++;
    else if (!aspas && c === '}' && --n === 0) return plano.slice(de + 1, j);
  }
  throw new Error('bloco sem fim');
}
/** trecho de um `match` (do `match X {` até a chave que fecha) */
function bloco(cab: string): string {
  const i = plano.indexOf(`match ${cab} {`);
  expect(i, `match ${cab}`).toBeGreaterThanOrEqual(0);
  return ate(i + `match ${cab} `.length);
}
/** corpo de uma função */
const funcao = (nome: string) => {
  const m = new RegExp(`function ${nome}\\([^)]*\\) \\{`).exec(plano);
  expect(m, `function ${nome}`).not.toBeNull();
  return ate(m!.index + m![0].length - 1);
};
const funcoes = () => [...plano.matchAll(/function (\w+)\(/g)].map((m) => [m[1], funcao(m[1])] as const);

describe('firestore.rules: sintaxe básica', () => {
  it('versão 2, chaves, parênteses e colchetes fechando', () => {
    expect(R.startsWith("rules_version = '2';")).toBe(true);
    for (const [a, b] of [['{', '}'], ['(', ')'], ['[', ']']]) expect(codigo.split(a).length, a).toBe(codigo.split(b).length);
  });
  it('aspas simples fechando em toda linha', () => {
    for (const l of codigo.split('\n')) expect((l.match(/'/g) ?? []).length % 2, l).toBe(0);
  });
  it('toda função tem return e termina em ;', () => {
    const fs = funcoes();
    expect(fs.length).toBeGreaterThan(10);
    for (const [nome, corpo] of fs) expect(corpo.trim(), nome).toMatch(/^(let \w+ = [^;]+; )*return [^;]+;$/);
  });
  it('toda regra allow termina em ; e não usa = solto', () => {
    const allows = plano.match(/allow [^;]+;/g) ?? [];
    expect(allows.length).toBeGreaterThan(12);
    for (const a of allows) {
      expect(a, a).toMatch(/^allow (read|write|create|update|delete)(, (read|write|create|update|delete))*: if /);
      expect(a.replace(/[=!<>]=/g, ''), a).not.toMatch(/[^=!<>]=[^=]/);
    }
  });
  it('nada aberto para todos além de ler o público', () => {
    expect(plano.match(/if true/g)).toHaveLength(1);
    expect(bloco('/publico/{doc}')).toContain('allow read: if true;');
  });
});

describe('F8: papéis', () => {
  it('gestor = Ominis ou equipe com papel dono/gerente (sem papel = caixa)', () => {
    expect(funcao('gestor')).toContain("acesso(loja).papeis.get(email(), 'caixa') in ['dono', 'gerente']");
  });
  it('tudo da loja: a equipe lê, só gestor grava (cópias só gestor lê)', () => {
    const b = bloco('/{col}/{resto=**}');
    expect(b).toContain("allow read: if ominis() || (membro(loja) && (col != 'copias' || gestor(loja)));");
    expect(b).toContain('allow write: if gestor(loja);');
    expect(plano).not.toMatch(/allow (read, )?write: if membro\(loja\)/);
  });
  it('raiz: caixa só muda config.vendasPausadas e config.compras', () => {
    expect(plano).toContain('allow update: if gestor(loja) || (membro(loja) && raizDoCaixa());');
    expect(funcao('raizDoCaixa')).toContain("affectedKeys().hasOnly(['config'])");
    expect(funcao('raizDoCaixa')).toContain("config.diff(resource.data.config).affectedKeys().hasOnly(['vendasPausadas', 'compras'])");
  });
  it('produtos: caixa só o estoque', () => {
    expect(bloco('/produtos/{id}')).toContain('allow update: if membro(loja) && soEstoque();');
    expect(funcao('soEstoque')).toContain("affectedKeys().hasOnly(['estoque'])");
  });
  it('vendasDia: formato do dia e sem apagar vendas', () => {
    const b = bloco('/vendasDia/{dia}');
    expect(b).toContain('allow create: if membro(loja) && diaDeVendas(dia);');
    expect(b).toContain('removedKeys().size() == 0');
    expect(funcao('diaDeVendas')).toContain("keys().hasOnly(['dia', 'v', 'c'])");
    expect(b).toContain('&& soAcrescentaOuCancela();');
    expect(funcao('soAcrescentaOuCancela')).toContain('changedKeys()');
    expect(funcao('soAcrescentaOuCancela')).toContain("affectedKeys().hasOnly(['cancelada'])");
  });
  it('caixa cria e altera só clientes, contas e caixas; histórico só acrescenta', () => {
    expect(bloco('/{col}/{id}')).toContain("allow create, update: if membro(loja) && col in ['clientes', 'contas', 'caixas'];");
    expect(bloco('/historico/{id}')).toContain('allow create: if membro(loja);');
  });
  it('pedidos: equipe muda só situação e venda pausada', () => {
    expect(bloco('/pedidos/{id}')).toContain('allow update: if membro(loja) && situacaoDoPedido();');
    expect(funcao('situacaoDoPedido')).toContain("affectedKeys().hasOnly(['situacao', 'vendaPausada'])");
  });
  it('público, meta, lotes e cópias não aparecem em nenhuma regra do caixa', () => {
    for (const c of ['publico', 'meta', 'lotes', 'copias', 'orcamentos']) expect(bloco('/{col}/{id}')).not.toContain(`'${c}'`);
  });
});

describe('F9: pedidos', () => {
  const b = () => bloco('/pedidos/{id}');
  it('loja existe e não está pausada', () => {
    expect(b()).toContain("allow create: if existe(loja) && acesso(loja).plano != 'pausado'");
  });
  it('criado perto de request.time (até 2 h)', () => {
    expect(b()).toContain('criadoAgora(request.resource.data.criado)');
    expect(funcao('criadoAgora')).toContain('criadoMs(c) > request.time.toMillis() - 7200000');
    expect(funcao('criadoAgora')).toContain('criadoMs(c) < request.time.toMillis() + 7200000');
    expect(funcao('criadoMs')).toContain('timestamp.date(int(d[0]), int(d[1]), int(d[2])).toMillis()');
  });
  it('itens: lista de 1 a 40, cada um conferido', () => {
    expect(b()).toContain('itensOk(request.resource.data.itens)');
    const f = funcao('itensOk');
    expect(f).toContain('l is list && l.size() > 0 && l.size() <= 40');
    for (let i = 0; i < 40; i++) expect(f).toContain(`(l.size() <= ${i} || itemOk(l[${i}]))`);
    const it = funcao('itemOk');
    expect(it).toContain("x.keys().hasOnly(['i', 'n', 'g', 't', 'u'])");
    for (const s of ['x.n.size() <= 120', 'x.g is int', 'x.t is int', "x.get('i', '').size() <= 64", "x.get('u', '').size() <= 40"]) expect(it).toContain(s);
  });
  it('o pedido que o catálogo gera passa no formato (campos e tamanhos)', () => {
    const mod = { exports: {} as { pedidoNuvem: (d: unknown) => { fields: Record<string, unknown> } } };
    new Function('module', readFileSync(new URL('../public/cardapio/lib.js', import.meta.url), 'utf8'))(mod);
    const L = mod.exports;
    const p = L.pedidoNuvem({ itens: [{ i: 'abc', n: 'X-Burguer', g: 2, total: 3000, ud: 'un' }], nome: 'Ana', telefone: '1', endereco: 'Rua', obs: '', modo: 'entrega' });
    expect(Object.keys(p.fields).sort()).toEqual(['criado', 'endereco', 'itens', 'nome', 'obs', 'origem', 'situacao', 'telefone', 'total']);
    const criado = (p.fields.criado as { stringValue: string }).stringValue;
    expect(criado).toMatch(/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,9})?Z$/);
    const item = (p.fields.itens as { arrayValue: { values: { mapValue: { fields: Record<string, Record<string, string>> } }[] } }).arrayValue.values[0].mapValue.fields;
    expect(Object.keys(item).every((k) => ['i', 'n', 'g', 't', 'u'].includes(k))).toBe(true);
    expect(item.g.integerValue).toBe('2');
    expect(item.t.integerValue).toBe('3000');
  });
});

describe('F10 e F11: acessos', () => {
  const b = () => bloco('/acessos/{loja}');
  it('não cadastra link com dados de loja antiga', () => {
    expect(b()).toContain('!exists(/databases/$(database)/documents/lojas/$(loja))');
    expect(b()).toContain('!exists(/databases/$(database)/documents/lojas/$(loja)/meta/loja)');
    expect(b()).toContain('!exists(/databases/$(database)/documents/lojas/$(loja)/publico/cardapio)');
  });
  it('links reservados iguais aos do sistema', () => {
    const m = /!\(loja in \[([^\]]+)\]\)/.exec(b());
    expect(m![1].split(',').map((x) => x.trim().replace(/'/g, ''))).toEqual(RESERVADOS);
  });
  it('dono muda nome (1 a 60), equipe e papéis; dono, plano e criado só a Ominis', () => {
    expect(b()).toContain("affectedKeys().hasOnly(['equipe', 'papeis', 'nome'])");
    expect(b()).toContain('request.resource.data.nome.size() > 0 && request.resource.data.nome.size() <= 60');
    expect(b()).toContain('allow update: if ominis() || (logado() && resource.data.dono == email()');
    expect(b()).toContain('allow delete: if ominis();');
  });
});
