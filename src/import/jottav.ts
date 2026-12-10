/**
 * Importador do JottaV Burguer (site antigo: data/cardapio.json e data/config.json) para o Orbitei.
 *
 * Função pura: recebe os JSONs já lidos e devolve produtos, categorias, dados da loja e os extras
 * de restaurante que o Orbitei ainda não usa (adicionais, combos, monte o seu, bairros…).
 * Lê só campos conhecidos (lista branca): senha, hash, tokens e o repositório do GitHub nunca saem daqui.
 */
import type {
  AdicionalRestaurante,
  BairroRestaurante,
  BotaoCartao,
  ComboRestaurante,
  EntregaCardapio,
  ExtrasRestaurante,
  FotoRestaurante,
  FuncionamentoRestaurante,
  GrupoRestaurante,
  HorarioDia,
  ImportRecord,
  MonteSeuRestaurante,
  OpcoesItemRestaurante,
  Product,
  PromocaoRestaurante,
  StoreInfo,
  TurnoRestaurante,
  Vitrine,
} from '../types';
import { norm } from '../core/normalize';
import { normalizarInstagram, normalizarWhatsapp } from '../core/vitrine';

/** Onde o site antigo está publicado: caminhos relativos de foto viram endereços completos daqui. */
export const SITE_JOTTAV = 'https://jottavburguer.pages.dev';
/** Seção de adicionais no cardapio.json (não vira produto: vira adicional). */
const SECAO_ADICIONAIS = 'adicionais-extras';
/** No site antigo, estas categorias mostram os adicionais quando o item não diz nada. */
const CATS_ADICIONAIS_PADRAO = ['hamburgueres-artesanais', 'acompanhamentos'];
/** "Combine e ganhe" sem categorias escolhidas usa estas (igual ao site antigo). */
const CATS_COMBINE_PADRAO = ['hamburgueres-artesanais', 'acompanhamentos', 'bebidas'];
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const txt = (v: unknown, max = 500): string => (typeof v === 'string' ? v.trim().slice(0, max) : typeof v === 'number' ? String(v) : '');
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
/** Reais (18.99 ou "18,99") → centavos. Inválido ou negativo = null. */
export function centavos(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(/\s/g, '').replace(',', '.')) : NaN;
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}
const hora = (v: unknown): string => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v.trim()) ? v.trim() : '');

/** Endereço completo da foto. Caminho relativo (ex.: smash.jpeg ou imagens/smash.jpeg) aponta para o site antigo. */
export function urlFoto(caminho: string): { url: string; relativa: boolean } | null {
  const c = caminho.trim();
  if (!c) return null;
  if (/^https?:\/\//i.test(c)) return { url: c, relativa: false };
  if (/^(data|javascript):/i.test(c)) return null;
  const limpo = c.replace(/^\.?\/+/, '');
  const comPasta = limpo.startsWith('imagens/') ? limpo : `imagens/${limpo}`;
  return { url: `${SITE_JOTTAV}/${comPasta.split('/').map(encodeURIComponent).join('/')}`, relativa: true };
}

export interface ResultadoJottaV {
  produtos: Product[];
  /** na ordem do cardápio antigo */
  categorias: string[];
  /** ids dos produtos desligados ou esgotados no site antigo (entram ocultos no catálogo) */
  ocultos: string[];
  /** dados da loja (só o que veio no config.json) */
  loja: Partial<Pick<StoreInfo, 'nomeFantasia' | 'endereco'>> & { vitrine: Partial<Vitrine> };
  restaurante: ExtrasRestaurante;
  /** o que foi trazido e o que ainda não é usado pelo Orbitei */
  relatorio: string[];
}

/** Lê o cardapio.json (e o config.json, se vier) do JottaV. Lança erro com mensagem clara se o arquivo não for do JottaV. */
export function importarJottaV(cardapio: unknown, config?: unknown, agora: Date = new Date()): ResultadoJottaV {
  const secoes = Array.isArray(cardapio) ? cardapio : isObj(cardapio) && Array.isArray(cardapio.categorias) ? cardapio.categorias : null;
  if (!secoes || !secoes.some((s) => isObj(s) && Array.isArray(s.itens))) {
    throw new Error('Este arquivo não parece o cardapio.json do JottaV: esperava uma lista de categorias com itens.');
  }
  const cfg: Obj = isObj(config) ? config : {};
  const relatorio: string[] = [];

  const produtos: Product[] = [];
  const categorias: string[] = [];
  const ocultos: string[] = [];
  const fotos: FotoRestaurante[] = [];
  const opcoes: OpcoesItemRestaurante[] = [];
  const destaques: ExtrasRestaurante['destaques'] = [];
  const adicionais: AdicionalRestaurante[] = [];
  const nomeCat = new Map<string, string>(); // id da seção → nome
  const combosCru: { produto: Product; descricao: string }[] = [];
  const idsUsados = new Set<string>();
  let semPreco = 0;

  const novoId = (base: unknown, i: number) => {
    const raiz = `jv-${txt(base, 40).replace(/[^\w-]/g, '') || `item${i}`}`;
    let id = raiz;
    for (let n = 2; idsUsados.has(id); n++) id = `${raiz}-${n}`;
    idsUsados.add(id);
    return id;
  };

  secoes.forEach((s) => {
    if (!isObj(s)) return;
    const secId = txt(s.id, 80);
    const nome = txt(s.nome, 80) || secId || 'Outros';
    nomeCat.set(secId, nome);
    const itens = lista(s.itens)
      .filter(isObj)
      .map((it, i) => ({ it, ordem: typeof it.ordem === 'number' ? it.ordem : i }))
      .sort((a, b) => a.ordem - b.ordem)
      .map((x) => x.it);

    if (secId === SECAO_ADICIONAIS) {
      itens.forEach((it, i) => {
        const preco = centavos(it.preco);
        adicionais.push({
          id: novoId(it.id, i),
          nome: txt(it.nome, 80),
          preco: preco ?? 0,
          max: typeof it.max === 'number' && it.max >= 1 ? Math.min(Math.round(it.max), 20) : 5,
          ativo: it.ativo !== false,
          disponivel: it.disponivel !== false,
        });
      });
      return;
    }

    if (!categorias.includes(nome)) categorias.push(nome);
    itens.forEach((it, i) => {
      const id = novoId(it.id, i);
      const preco = centavos(it.preco);
      if (preco == null) semPreco++;
      const descricao = txt(it.descricao, 300);
      const p: Product = {
        id,
        nome: txt(it.nome, 120) || `Item ${i + 1}`,
        categoria: nome,
        unidade: 'un',
        custo: null,
        custosAdicionais: 0,
        venda: preco,
        propQtd: null,
        propUnidade: null,
        observacoes: '',
        ...(descricao ? { ingredientes: descricao } : {}),
      };
      produtos.push(p);
      if (it.ativo === false || it.disponivel === false) ocultos.push(id);
      const foto = urlFoto(txt(it.imagem, 300));
      if (foto) fotos.push({ produtoId: id, ...foto });
      if (it.destaque === true || txt(it.badge)) destaques.push({ produtoId: id, selo: txt(it.badge, 40) });

      const grupos = gruposDe(it.grupos);
      const remover = lista(it.remover).map((r) => txt(r, 60)).filter(Boolean);
      const usaAdicionais = it.usa_adicionais === 'sim' ? true : it.usa_adicionais === 'nao' ? false : CATS_ADICIONAIS_PADRAO.includes(secId);
      if (grupos.length || remover.length || usaAdicionais) opcoes.push({ produtoId: id, grupos, remover, usaAdicionais });

      if (/combo/i.test(secId) || /^combo\b/i.test(p.nome)) combosCru.push({ produto: p, descricao });
    });
  });

  // combos: produtos com preço próprio; o que vem em cada um é lido da descrição ("1 Smash Original + batata frita + …")
  const combos: ComboRestaurante[] = combosCru.map(({ produto, descricao }) => ({
    produtoId: produto.id,
    nome: produto.nome,
    preco: produto.venda ?? 0,
    partes: partesDoCombo(descricao, produtos.filter((p) => !combosCru.some((c) => c.produto.id === p.id))),
  }));

  // monte sua batata: base = "batata frita" dos acompanhamentos, com os adicionais
  const batata = isObj(cfg.batata) ? cfg.batata : {};
  const acomp = nomeCat.get('acompanhamentos');
  const doAcomp = produtos.filter((p) => p.categoria === acomp);
  const base = doAcomp.find((p) => norm(p.nome).includes('batata frita') && !ocultos.includes(p.id)) ?? doAcomp.find((p) => !ocultos.includes(p.id));
  const monteSeu: MonteSeuRestaurante[] = acomp
    ? [{ nome: 'Monte sua Batata', ativo: batata.ativo !== false, baseId: base?.id ?? null, adicionais: adicionais.filter((a) => a.ativo).map((a) => a.id) }]
    : [];

  // combine e ganhe
  const cc = isObj(cfg.combo) ? cfg.combo : null;
  const pct = (cc && typeof cc.desconto === 'number' ? cc.desconto : typeof cfg.combo_desconto === 'number' ? cfg.combo_desconto : 10) as number;
  const catsCombine = (cc && lista(cc.categorias).length ? lista(cc.categorias).map((c) => txt(c, 80)) : CATS_COMBINE_PADRAO).filter((c) => nomeCat.has(c));
  const combine = { ativo: !cc || cc.ativo !== false, desconto: Math.max(0, Math.min(90, Math.round(pct))), categorias: catsCombine.map((c) => nomeCat.get(c)!) };

  // loja
  const neg = isObj(cfg.negocio) ? cfg.negocio : isObj(cfg.estabelecimento) ? cfg.estabelecimento : {};
  const vitrine: Partial<Vitrine> = {};
  const loja: ResultadoJottaV['loja'] = { vitrine };
  if (txt(neg.nome)) loja.nomeFantasia = txt(neg.nome, 80);
  const cidade = [txt(neg.cidade, 60), txt(neg.estado, 2)].filter(Boolean).join(' - ');
  if (cidade) loja.endereco = cidade;
  if (txt(neg.slogan)) vitrine.slogan = txt(neg.slogan, 160);
  const zap = normalizarWhatsapp(txt(neg.whatsapp, 30));
  if (zap) vitrine.whatsapp = zap;
  const insta = normalizarInstagram(txt(neg.instagram, 200));
  if (insta) vitrine.instagram = insta;
  if (ocultos.length) vitrine.ocultos = [...ocultos];

  const pags = lista(cfg.pagamento).filter(isObj);
  if (pags.length) {
    const ativo = (re: RegExp) => pags.some((p) => p.ativo !== false && re.test(txt(p.valor)));
    vitrine.pagamentos = { pix: ativo(/pix/i), cartao: ativo(/cart|credito|debito/i), dinheiro: ativo(/dinheiro/i) };
  }

  const landing = isObj(cfg.landing) ? cfg.landing : {};
  const botoes: BotaoCartao[] = lista(landing.botoes)
    .filter(isObj)
    .flatMap((b, i) => {
      const tipo = txt(b.tipo);
      if (tipo !== 'instagram' && tipo !== 'whatsapp' && tipo !== 'cardapio') return [];
      // o próprio catálogo e os números da loja já são do Orbitei: o link antigo não vem
      return [{ id: `jv-botao-${i}`, tipo, rotulo: txt(b.texto, 40) || tipo, valor: '', ativo: b.ativo !== false } as BotaoCartao];
    });
  if (botoes.length) vitrine.botoes = botoes;

  // funcionamento
  const funcionamento = funcionamentoDe(cfg.funcionamento);
  if (funcionamento?.usarHorario) {
    vitrine.horarios = funcionamento.dias.map((t): HorarioDia => (t[0] ? { aberto: true, abre: t[0].abre, fecha: t[0].fecha } : { aberto: false, abre: '18:00', fecha: '23:00' }));
    const com2 = funcionamento.dias.flatMap((t, d) => (t.length > 1 ? [DIAS[d]] : []));
    if (com2.length) relatorio.push(`Horário: o 2º turno de ${com2.join(', ')} ficou guardado, mas o catálogo do Orbitei ainda usa só um turno por dia.`);
    const virada = funcionamento.dias.flatMap((t, d) => (t.some((x) => x.fecha <= x.abre) ? [DIAS[d]] : []));
    if (virada.length) relatorio.push(`Horário: ${virada.join(', ')} fecha depois da meia-noite. Confira no catálogo.`);
    if (funcionamento.pausa) relatorio.push('O site antigo estava pausado ("fechado agora"). O Orbitei ainda não tem pausa manual.');
  } else relatorio.push('Horário de funcionamento: não veio no config.json (o site antigo mostrava sempre aberto).');

  // entrega
  const e = isObj(cfg.entrega) ? cfg.entrega : null;
  const bairros: BairroRestaurante[] = lista(e?.bairros)
    .filter(isObj)
    .map((b) => ({ nome: txt(b.nome, 80), taxa: centavos(b.taxa) ?? 0, ativo: b.ativo !== false }))
    .filter((b) => b.nome);
  const modo = e?.modo_taxa === 'fixa' ? 'fixa' : e?.modo_taxa === 'bairro' ? 'bairro' : 'combinar';
  if (e) {
    const ent: EntregaCardapio = {
      ativa: e.entrega !== false,
      taxa: modo === 'fixa' ? 'fixa' : 'combinar',
      valor: modo === 'fixa' ? centavos(e.taxa_fixa) ?? 0 : 0,
      retirada: e.retirada !== false,
    };
    const gratis = centavos(e.gratis_acima);
    if (gratis) ent.gratisAcima = gratis;
    const minimo = centavos(e.pedido_minimo);
    if (minimo) ent.minimo = minimo;
    vitrine.entrega = ent;
    if (modo === 'bairro') relatorio.push(`Taxa por bairro (${bairros.length} bairros) ficou guardada; até o Orbitei ter essa opção, o catálogo mostra a taxa "a combinar".`);
    if (minimo && e.minimo_so_entrega === false) relatorio.push('Pedido mínimo valia também para retirada no site antigo; no Orbitei vale só para entrega.');
  } else relatorio.push('Entrega, taxa por bairro e pedido mínimo: não vieram no config.json (o site antigo usava taxa "a combinar").');

  const pr = isObj(cfg.promocao) ? cfg.promocao : null;
  const val = isObj(pr?.validade) ? pr!.validade : {};
  const promocao: PromocaoRestaurante | null = pr
    ? {
        ativa: pr.ativa === true,
        titulo: txt(pr.titulo, 80),
        desconto: typeof pr.desconto === 'number' ? Math.max(0, Math.min(90, pr.desconto)) : 0,
        categorias: lista(pr.categorias).map((c) => nomeCat.get(txt(c, 80)) ?? txt(c, 80)).filter(Boolean),
        tipo: txt(val.tipo, 20),
        horarioInicio: hora(val.horario_inicio),
        horarioFim: hora(val.horario_fim),
        dataInicio: txt(val.data_inicio, 10),
        dataFim: txt(val.data_fim, 10),
      }
    : null;

  const msg = isObj(cfg.whatsapp_msg) ? cfg.whatsapp_msg : isObj(cfg.whatsapp) ? cfg.whatsapp : {};
  const mensagem = Object.fromEntries(Object.entries(msg).filter(([k, v]) => k !== 'numero' && typeof v === 'string').map(([k, v]) => [k, txt(v, 300)]));

  const entregaExtra: ExtrasRestaurante['entrega'] = {
    modo,
    outroBairro: e?.bairro_nao_listado === 'nao_entrega' ? 'nao-entrega' : 'combinar',
    minimoSoEntrega: e?.minimo_so_entrega !== false,
    aviso: txt(e?.aviso_taxa ?? (isObj(cfg.pedido) ? cfg.pedido.aviso_taxa : ''), 300),
  };

  const restaurante: ExtrasRestaurante = {
    origem: 'jottav',
    importadoEm: agora.toISOString(),
    adicionais,
    opcoes,
    combos,
    monteSeu,
    bairros,
    entrega: entregaExtra,
    combine: cfg.combo !== undefined || cfg.combo_desconto !== undefined ? combine : null,
    funcionamento,
    promocao,
    fotos,
    logo: urlFoto(txt(neg.logo, 300)),
    destaques,
    mensagem,
  };

  // relatório do que ainda não é usado
  const n = (x: number, um: string, varios: string) => `${x} ${x === 1 ? um : varios}`;
  relatorio.unshift(
    `${n(produtos.length, 'produto', 'produtos')} em ${n(categorias.length, 'categoria', 'categorias')}${ocultos.length ? `, ${ocultos.length} oculto${ocultos.length === 1 ? '' : 's'} (desligado ou esgotado no site antigo)` : ''}.`,
  );
  if (semPreco) relatorio.push(`${n(semPreco, 'produto ficou', 'produtos ficaram')} sem preço e não aparece${semPreco === 1 ? '' : 'm'} no catálogo.`);
  if (adicionais.length) relatorio.push(`${n(adicionais.length, 'adicional guardado', 'adicionais guardados')} (ainda não aparecem no catálogo).`);
  const comGrupos = opcoes.filter((o) => o.grupos.length || o.remover.length).length;
  if (comGrupos) relatorio.push(`${n(comGrupos, 'produto com', 'produtos com')} grupos de escolha ou "retirar ingrediente" guardados.`);
  if (combos.length) relatorio.push(`${n(combos.length, 'combo entrou', 'combos entraram')} como produto com preço próprio; o que vem em cada um ficou guardado.`);
  if (restaurante.combine) relatorio.push(`"Combine e ganhe ${combine.desconto}%" guardado${combine.ativo ? '' : ' (estava desligado)'}.`);
  if (monteSeu.length) relatorio.push(`"Monte sua Batata" guardado${monteSeu[0].ativo ? '' : ' (estava desligado)'}.`);
  if (promocao) relatorio.push(`Promoção do dia (${promocao.desconto}%) guardada${promocao.ativa ? '' : ' (estava desligada)'}.`);
  if (destaques.length) relatorio.push(`${n(destaques.length, 'destaque guardado', 'destaques guardados')} (o catálogo ainda não tem carrossel de destaques).`);
  const rel = fotos.filter((f) => f.relativa).length;
  if (fotos.length)
    relatorio.push(`${n(fotos.length, 'foto ficou', 'fotos ficaram')} com o endereço de origem${rel ? ` (${rel} do site antigo, ${SITE_JOTTAV})` : ''}. O catálogo só mostra foto enviada no Orbitei: envie as fotos de novo.`);
  return { produtos, categorias, ocultos, loja, restaurante, relatorio };
}

function gruposDe(v: unknown): GrupoRestaurante[] {
  return lista(v)
    .filter(isObj)
    .map((g) => ({
      nome: txt(g.nome, 80),
      min: Number(g.min) > 0 ? 1 : 0,
      max: Math.max(1, Math.min(20, Math.round(Number(g.max) || 1))),
      opcoes: lista(g.opcoes)
        .filter(isObj)
        .map((o) => ({ nome: txt(o.nome, 80), preco: centavos(o.preco) ?? 0, disponivel: o.disponivel !== false }))
        .filter((o) => o.nome),
    }))
    .filter((g) => g.nome && g.opcoes.length);
}

function funcionamentoDe(v: unknown): FuncionamentoRestaurante | null {
  if (!isObj(v)) return null;
  const dias = isObj(v.dias) ? v.dias : {};
  const turnos: TurnoRestaurante[][] = DIAS.map((_, d) =>
    lista(dias[String(d)])
      .filter(isObj)
      .map((t) => ({ abre: hora(t.abre), fecha: hora(t.fecha) }))
      .filter((t) => t.abre && t.fecha),
  );
  return {
    usarHorario: v.usar_horario === true || (v.usar_horario === undefined && Object.keys(dias).length > 0),
    pausa: v.pausa_manual === true,
    mensagemPausa: txt(v.mensagem_pausa, 200),
    aceitaForaHorario: v.aceita_fora_horario === true,
    dias: turnos,
  };
}

/** "2 Smash Duplo + batata frita + refrigerante 1L" → partes, ligando ao produto quando o nome bate. */
export function partesDoCombo(descricao: string, produtos: Pick<Product, 'id' | 'nome'>[]): ComboRestaurante['partes'] {
  return descricao
    .replace(/\.$/, '')
    .split('+')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const m = /^(\d+)\s*x?\s+(.+)$/i.exec(s);
      const qtd = m ? Number(m[1]) : 1;
      const nome = (m ? m[2] : s).trim();
      const alvo = produtos.find((p) => norm(p.nome) === norm(nome));
      return { qtd, nome, ...(alvo ? { produtoId: alvo.id } : {}) };
    });
}

export interface AplicacaoJottaV {
  produtos: Product[];
  categorias: string[];
  registro: ImportRecord;
  /** só o que estava vazio na loja */
  lojaPatch: Partial<StoreInfo>;
  restaurante: ExtrasRestaurante;
  /** produtos que já existiam (mesmo nome e categoria) e ficaram como estavam */
  repetidos: string[];
}

/**
 * Junta a importação ao que a loja já tem, sem apagar nem sobrescrever nada:
 * produto com o mesmo nome e categoria fica como está; dados da loja só entram onde estão vazios.
 */
export function aplicarJottaV(atual: { produtos: Product[]; categorias: string[]; loja: StoreInfo }, r: ResultadoJottaV, agora: Date = new Date()): AplicacaoJottaV {
  const chave = (p: Pick<Product, 'nome' | 'categoria'>) => `${norm(p.nome)}|${norm(p.categoria)}`;
  const existentes = new Set(atual.produtos.map(chave));
  const ids = new Set(atual.produtos.map((p) => p.id));
  const novos: Product[] = [];
  const repetidos: string[] = [];
  const trocaId = new Map<string, string>(); // id importado → id que ficou na loja
  for (const p of r.produtos) {
    const igual = atual.produtos.find((x) => chave(x) === chave(p));
    if (igual || existentes.has(chave(p))) {
      repetidos.push(p.nome);
      if (igual) trocaId.set(p.id, igual.id);
      continue;
    }
    let id = p.id;
    for (let n = 2; ids.has(id); n++) id = `${p.id}-${n}`;
    ids.add(id);
    existentes.add(chave(p));
    trocaId.set(p.id, id);
    novos.push(id === p.id ? p : { ...p, id });
  }
  const catsNovas = r.categorias.filter((c) => !atual.categorias.some((x) => norm(x) === norm(c)));
  const troca = (id: string) => trocaId.get(id) ?? id;

  const v = atual.loja.vitrine ?? ({} as Partial<Vitrine>);
  const rv = r.loja.vitrine;
  const vitrine: Partial<Vitrine> = { ...v };
  for (const k of ['slogan', 'whatsapp', 'instagram'] as const) if (rv[k] && !v[k]) vitrine[k] = rv[k];
  for (const k of ['pagamentos', 'horarios', 'entrega', 'botoes'] as const) if (rv[k] && !v[k]) (vitrine as Record<string, unknown>)[k] = rv[k];
  const ocultosNovos = r.ocultos.filter((id) => novos.some((p) => p.id === troca(id))).map(troca);
  if (ocultosNovos.length) vitrine.ocultos = [...new Set([...(v.ocultos ?? []), ...ocultosNovos])];
  const lojaPatch: Partial<StoreInfo> = { vitrine: vitrine as Vitrine };
  if (r.loja.nomeFantasia && (!atual.loja.nomeFantasia.trim() || atual.loja.nomeFantasia === 'Minha loja')) lojaPatch.nomeFantasia = r.loja.nomeFantasia;
  if (r.loja.endereco && !atual.loja.endereco.trim()) lojaPatch.endereco = r.loja.endereco;

  // os extras apontam para os ids que ficaram na loja
  const x = r.restaurante;
  const restaurante: ExtrasRestaurante = {
    ...x,
    opcoes: x.opcoes.map((o) => ({ ...o, produtoId: troca(o.produtoId) })),
    combos: x.combos.map((c) => ({ ...c, produtoId: troca(c.produtoId), partes: c.partes.map((p) => (p.produtoId ? { ...p, produtoId: troca(p.produtoId) } : p)) })),
    monteSeu: x.monteSeu.map((m) => ({ ...m, baseId: m.baseId ? troca(m.baseId) : null })),
    fotos: x.fotos.map((f) => ({ ...f, produtoId: troca(f.produtoId) })),
    destaques: x.destaques.map((d) => ({ ...d, produtoId: troca(d.produtoId) })),
  };

  const resumo = `${novos.length} produto${novos.length === 1 ? '' : 's'} do JottaV adicionado${novos.length === 1 ? '' : 's'}${repetidos.length ? `, ${repetidos.length} já existia${repetidos.length === 1 ? '' : 'm'}` : ''}`;
  return {
    produtos: [...atual.produtos, ...novos],
    categorias: [...atual.categorias, ...catsNovas],
    registro: { adicionados: novos.map((p) => p.id), atualizados: [], categoriasAdicionadas: catsNovas, quando: agora.getTime(), resumo },
    lojaPatch,
    restaurante,
    repetidos,
  };
}

/** Reconhece qual arquivo do JottaV é: cardápio (lista de categorias) ou configuração (tem "negocio"). */
export function tipoArquivoJottaV(dados: unknown): 'cardapio' | 'config' | null {
  if (Array.isArray(dados) && dados.some((s) => isObj(s) && Array.isArray(s.itens))) return 'cardapio';
  if (isObj(dados) && (isObj(dados.negocio) || isObj(dados.estabelecimento) || isObj(dados.landing))) return 'config';
  return null;
}
