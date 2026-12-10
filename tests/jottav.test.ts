import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SITE_JOTTAV, aplicarJottaV, centavos, importarJottaV, partesDoCombo, tipoArquivoJottaV, urlFoto } from '../src/import/jottav';
import { defaultStore } from '../src/core/defaults';
import { montarCardapio } from '../src/core/vitrine';
import { undoImport } from '../src/import/plan';
import type { Product } from '../src/types';

const cardapio = JSON.parse(readFileSync('tests/fixtures/jottav-cardapio.json', 'utf8'));
const config = JSON.parse(readFileSync('tests/fixtures/jottav-config.json', 'utf8'));
const QUANDO = new Date('2026-12-09T12:00:00Z');
const r = importarJottaV(cardapio, config, QUANDO);
const porNome = (nome: string) => r.produtos.find((p) => p.nome === nome)!;

describe('importar do JottaV: produtos', () => {
  it('converte reais em centavos sem erro de arredondamento', () => {
    expect(centavos(18.99)).toBe(1899);
    expect(centavos(154.9)).toBe(15490);
    expect(centavos('9,00')).toBe(900);
    expect(centavos(-1)).toBeNull();
    expect(centavos('abc')).toBeNull();
    expect(porNome('Smash Original').venda).toBe(1899);
    expect(porNome('Combo Premium Família').venda).toBe(15490);
    expect(porNome('Pepsi 1L').venda).toBe(900);
    expect(porNome('Calabresa Básico').venda).toBe(1500);
  });

  it('não perde item: todo item vira produto ou adicional', () => {
    const total = cardapio.reduce((n: number, s: { itens: unknown[] }) => n + s.itens.length, 0);
    expect(r.produtos.length + r.restaurante.adicionais.length).toBe(total);
    expect(r.produtos).toHaveLength(8);
    expect(r.restaurante.adicionais.map((a) => a.nome)).toEqual(['Requeijão', 'Bacon', 'Molho Barbecue']);
    // adicionais não viram produto avulso
    expect(r.produtos.some((p) => p.nome === 'Bacon')).toBe(false);
  });

  it('categorias na ordem do cardápio, itens pela ordem, sem custo e por unidade', () => {
    expect(r.categorias).toEqual(['Hambúrgueres Artesanais', 'Combos', 'Acompanhamentos', 'Bebidas']);
    expect(r.produtos.filter((p) => p.categoria === 'Hambúrgueres Artesanais').map((p) => p.nome)).toEqual(['Smash Original', 'Smash Duplo', 'Calabresa Básico']);
    for (const p of r.produtos) {
      expect(p.custo).toBeNull();
      expect(p.unidade).toBe('un');
    }
    expect(porNome('Smash Original').ingredientes).toBe('Pão, carne 80g e queijo.');
  });

  it('desligado ou esgotado entra oculto', () => {
    expect([...r.ocultos].sort()).toEqual([porNome('Pepsi 1L').id, porNome('Calabresa Básico').id].sort());
    expect(r.loja.vitrine.ocultos).toEqual(r.ocultos);
  });

  it('fotos guardam a URL de origem e marcam as do site antigo', () => {
    expect(urlFoto('smash.jpeg')).toEqual({ url: `${SITE_JOTTAV}/imagens/smash.jpeg`, relativa: true });
    expect(urlFoto('imagens/a b.png')).toEqual({ url: `${SITE_JOTTAV}/imagens/a%20b.png`, relativa: true });
    expect(urlFoto('https://x.com/a.jpg')).toEqual({ url: 'https://x.com/a.jpg', relativa: false });
    expect(urlFoto('javascript:alert(1)')).toBeNull();
    const f = new Map(r.restaurante.fotos.map((x) => [x.produtoId, x]));
    expect(f.get(porNome('Smash Original').id)).toMatchObject({ url: 'https://jottavburguer.pages.dev/imagens/smash_original.jpeg', relativa: true });
    expect(f.get(porNome('Calabresa Básico').id)).toMatchObject({ url: 'https://exemplo.com/fotos/calabresa.jpeg', relativa: false });
    expect(f.has(porNome('Batata Frita').id)).toBe(false);
    expect(r.restaurante.logo).toEqual({ url: `${SITE_JOTTAV}/imagens/logo_exemplo.png`, relativa: true });
  });
});

describe('importar do JottaV: extras de restaurante', () => {
  const x = r.restaurante;
  it('adicionais com preço, máximo e disponibilidade', () => {
    expect(x.adicionais[1]).toMatchObject({ nome: 'Bacon', preco: 400, max: 2, disponivel: false, ativo: true });
    expect(x.adicionais[2]).toMatchObject({ nome: 'Molho Barbecue', preco: 250, ativo: false });
  });

  it('grupos, retirar ingrediente e quem usa adicionais', () => {
    const o = x.opcoes.find((y) => y.produtoId === porNome('Smash Original').id)!;
    expect(o.grupos[0]).toEqual({ nome: 'Ponto da carne', min: 1, max: 1, opcoes: [{ nome: 'Ao ponto', preco: 0, disponivel: true }, { nome: 'Bem passada', preco: 0, disponivel: false }] });
    expect(o.remover).toEqual(['Cebola', 'Tomate']);
    expect(o.usaAdicionais).toBe(true);
    expect(x.opcoes.some((y) => y.produtoId === porNome('Calabresa Básico').id)).toBe(false); // usa_adicionais: nao
    expect(x.opcoes.find((y) => y.produtoId === porNome('Batata Frita').id)?.usaAdicionais).toBe(true);
  });

  it('combos ligados aos produtos', () => {
    expect(x.combos).toHaveLength(2);
    const c = x.combos.find((y) => y.nome === 'Combo Premium Família')!;
    expect(c.preco).toBe(15490);
    expect(c.partes).toEqual([
      { qtd: 4, nome: 'Smash Duplo', produtoId: porNome('Smash Duplo').id },
      { qtd: 1, nome: 'Batata Frita', produtoId: porNome('Batata Frita').id },
      { qtd: 1, nome: 'refrigerante 1L' },
    ]);
    expect(partesDoCombo('2x Coca + batata', [])).toEqual([{ qtd: 2, nome: 'Coca' }, { qtd: 1, nome: 'batata' }]);
  });

  it('monte sua batata, combine e ganhe, promoção e destaques', () => {
    expect(x.monteSeu).toEqual([{ nome: 'Monte sua Batata', ativo: true, baseId: porNome('Batata Frita').id, adicionais: [x.adicionais[0].id, x.adicionais[1].id] }]);
    expect(x.combine).toEqual({ ativo: true, desconto: 15, categorias: ['Hambúrgueres Artesanais', 'Bebidas'] });
    expect(x.promocao).toMatchObject({ ativa: false, desconto: 20, categorias: ['Bebidas'], horarioInicio: '11:00' });
    expect(x.destaques).toEqual([{ produtoId: porNome('Smash Original').id, selo: 'Mais pedido' }]);
  });

  it('bairros, entrega, pedido mínimo e horários', () => {
    expect(x.bairros).toEqual([
      { nome: 'Centro', taxa: 500, ativo: true },
      { nome: 'Bairro Novo', taxa: 750, ativo: false },
    ]);
    expect(x.entrega).toEqual({ modo: 'bairro', outroBairro: 'nao-entrega', minimoSoEntrega: true, aviso: 'Taxa confirmada pelo WhatsApp.' });
    expect(r.loja.vitrine.entrega).toEqual({ ativa: true, taxa: 'combinar', valor: 0, retirada: true, gratisAcima: 10000, minimo: 2500 });
    const h = r.loja.vitrine.horarios!;
    expect(h).toHaveLength(7);
    expect(h[0].aberto).toBe(false);
    expect(h[5]).toEqual({ aberto: true, abre: '18:00', fecha: '23:00' });
    expect(h[6]).toEqual({ aberto: true, abre: '11:00', fecha: '14:00' });
    expect(x.funcionamento!.dias[6]).toEqual([{ abre: '11:00', fecha: '14:00' }, { abre: '18:00', fecha: '01:00' }]);
    expect(r.relatorio.join(' ')).toMatch(/2º turno de sábado/);
    expect(r.relatorio.join(' ')).toMatch(/Taxa por bairro \(2 bairros\)/);
  });

  it('dados da loja, pagamento e botões', () => {
    expect(r.loja.nomeFantasia).toBe('Lanchonete Exemplo');
    expect(r.loja.endereco).toBe('Cidade Exemplo - PI');
    expect(r.loja.vitrine).toMatchObject({ whatsapp: '5500900000000', instagram: 'https://www.instagram.com/lanchonete_exemplo/', pagamentos: { pix: true, cartao: false, dinheiro: true } });
    expect(r.loja.vitrine.botoes!.map((b) => b.tipo)).toEqual(['instagram', 'whatsapp', 'cardapio']);
    expect(x.mensagem).toEqual({ header: 'PEDIDO - EXEMPLO', label_total: 'TOTAL DO PEDIDO:' });
  });

  it('sem o config.json: produtos entram e o relatório avisa o que faltou', () => {
    const s = importarJottaV(cardapio, undefined, QUANDO);
    expect(s.produtos).toHaveLength(8);
    expect(s.restaurante.combine).toBeNull();
    expect(s.loja.vitrine.horarios).toBeUndefined();
    expect(s.relatorio.join(' ')).toMatch(/Horário de funcionamento: não veio/);
    expect(s.relatorio.join(' ')).toMatch(/Entrega, taxa por bairro e pedido mínimo: não vieram/);
  });

  it('arquivo errado dá erro claro', () => {
    expect(() => importarJottaV({ negocio: {} })).toThrow(/cardapio\.json do JottaV/);
    expect(tipoArquivoJottaV(cardapio)).toBe('cardapio');
    expect(tipoArquivoJottaV(config)).toBe('config');
    expect(tipoArquivoJottaV({ a: 1 })).toBeNull();
  });
});

describe('importar do JottaV: segurança', () => {
  it('senha, hash, token e repositório nunca vão para a saída', () => {
    const saida = JSON.stringify(importarJottaV(cardapio, config, QUANDO));
    for (const segredo of ['HASH-FALSO-DE-TESTE', 'SENHA-FALSA-DE-TESTE', 'TOKEN-FALSO-DE-TESTE', 'dono-falso', 'repo-falso']) expect(saida).not.toContain(segredo);
    expect(saida).not.toMatch(/"(senha|senha_hash|hash|token|github|admin|password|secret)"/i);
  });

  it('catálogo publicado mostra preço, sem custo', () => {
    const app = aplicarJottaV({ produtos: [], categorias: [], loja: defaultStore() }, r, QUANDO);
    const loja = { ...defaultStore(), ...app.lojaPatch };
    const pub = montarCardapio({ nome: 'x', produtos: app.produtos, categorias: app.categorias }, loja, null, QUANDO);
    const nomes = pub.arquivo.categorias.flatMap((c) => c.itens.map((i) => i.n));
    expect(nomes).toContain('Smash Original');
    expect(nomes).not.toContain('Pepsi 1L'); // oculto
    const json = JSON.stringify(pub.arquivo);
    expect(json).not.toMatch(/custo|lucro|margem/i);
    expect(json).toContain('1899');
  });
});

describe('aplicar a importação do JottaV', () => {
  const existente: Product = { id: 'P1', nome: 'Smash Original', categoria: 'Hambúrgueres Artesanais', unidade: 'un', custo: 800, custosAdicionais: 0, venda: 2000, propQtd: null, propUnidade: null, observacoes: '' };

  it('não sobrescreve produto que já existe nem dado da loja preenchido', () => {
    const loja = { ...defaultStore(), nomeFantasia: 'JottaV Burguer', vitrine: { whatsapp: '5511999999999' } as never };
    const a = aplicarJottaV({ produtos: [existente], categorias: ['Hambúrgueres Artesanais'], loja }, r, QUANDO);
    expect(a.repetidos).toEqual(['Smash Original']);
    expect(a.produtos).toHaveLength(8);
    expect(a.produtos.find((p) => p.id === 'P1')!.venda).toBe(2000);
    expect(a.lojaPatch.nomeFantasia).toBeUndefined();
    expect(a.lojaPatch.vitrine!.whatsapp).toBe('5511999999999');
    expect(a.lojaPatch.endereco).toBe('Cidade Exemplo - PI');
    // extras passam a apontar para o produto que já estava na loja
    expect(a.restaurante.opcoes.some((o) => o.produtoId === 'P1')).toBe(true);
    expect(a.restaurante.monteSeu[0].baseId).toBe(r.restaurante.monteSeu[0].baseId);
    expect(a.registro.categoriasAdicionadas).toEqual(['Combos', 'Acompanhamentos', 'Bebidas']);
  });

  it('importar duas vezes não duplica, e desfazer tira só o que entrou', () => {
    const a = aplicarJottaV({ produtos: [], categorias: [], loja: defaultStore() }, r, QUANDO);
    const b = aplicarJottaV({ produtos: a.produtos, categorias: a.categorias, loja: { ...defaultStore(), ...a.lojaPatch } }, r, QUANDO);
    expect(b.produtos).toHaveLength(8);
    expect(b.registro.adicionados).toEqual([]);
    const volta = undoImport(a.produtos, a.categorias, a.registro);
    expect(volta.produtos).toEqual([]);
    expect(volta.categorias).toEqual([]);
  });
});
