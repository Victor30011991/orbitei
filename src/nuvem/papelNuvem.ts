/**
 * O que cada papel pode mandar para a nuvem, antes de mandar (R1).
 * Tudo puro, para testar:
 *   - filtrarPorPapel: tira do lote o que o papel não pode gravar (a tela desfaz e avisa);
 *   - enviarSeparando: manda as vendas num lote próprio e, se a nuvem recusar um lote, manda uma a uma,
 *     separando só a recusada. Uma recusa nunca segura as vendas.
 *   - desfazerOps: volta, no retrato, as partes de gravações recusadas.
 */
import type { Papel } from '../core/lojas';
import { CONFIG_CAIXA, podeGravar } from '../core/permissoes';
import { aplicarOps, igual, planejarEscritas, type Nuvem, type Op, type Raiz } from './modelo';

/** O documento como a nuvem tem agora (no formato que as regras enxergam). */
export function docDe(n: Nuvem, caminho: string[]): Record<string, unknown> | undefined {
  const [, , col, id] = caminho;
  if (caminho.length === 2) return (n.raiz ?? undefined) as Record<string, unknown> | undefined;
  if (col === 'meta') return (n.loja ?? undefined) as Record<string, unknown> | undefined;
  if (col === 'produtos') return n.produtos.get(id) as unknown as Record<string, unknown> | undefined;
  if (col === 'vendasDia') {
    const d = n.dias.get(id);
    return d ? { dia: id, v: d } : undefined;
  }
  return (n.col as Record<string, Map<string, unknown>>)[col]?.get(id) as Record<string, unknown> | undefined;
}

/** Que parte da tela a gravação mexe, em palavras do lojista. */
export function oQueE(op: Op): string {
  const [, , col] = op.caminho;
  if (op.caminho.length === 2) return 'as configurações da loja';
  if (col === 'meta') return 'os dados e a página da loja';
  if (col === 'produtos') return 'produtos, preços e custos';
  if (col === 'vendasDia') return 'vendas já registradas';
  if (col === 'lotes') return 'lotes de compra';
  if (col === 'orcamentos') return 'orçamentos';
  if (col === 'clientes' || col === 'contas') return op.apagar ? 'apagar registros' : col;
  return 'esta parte do sistema';
}

/**
 * Prepara o lote para o papel: separa cada cancelamento de venda numa gravação própria (com `c`, como as regras pedem)
 * e tira o que o papel não pode gravar. Na raiz, guarda o que o caixa pode (vendas pausadas e lista de compras).
 * Devolve as gravações permitidas, as tiradas e o retrato que a nuvem terá (é o que a tela deve mostrar).
 */
export function filtrarPorPapel(papel: Papel | '', base: Nuvem, atual: Nuvem): { ops: Op[]; recusadas: Op[]; permitido: Nuvem } {
  const todas = planejarEscritas(base, atual);
  if (papel === 'dono' || papel === 'gerente') return { ops: todas, recusadas: [], permitido: atual };
  const ops: Op[] = [];
  const recusadas: Op[] = [];
  for (const op of todas) {
    for (const parte of separarCancelamentos(op, base)) {
      if (podeGravar(papel, parte, docDe(base, parte.caminho))) {
        ops.push(parte);
        continue;
      }
      // raiz: aproveita o que o caixa pode mudar dentro de config
      const so = parte.caminho.length === 2 ? soConfigDoCaixa(parte.caminho, base, atual) : null;
      if (so && podeGravar(papel, so, docDe(base, so.caminho))) ops.push(so);
      recusadas.push(parte);
    }
  }
  return { ops, recusadas, permitido: recusadas.length ? aplicarOps(base, ops) : atual };
}

/** Vendas de um dia: as novas num lote; cada venda já existente que mudou (cancelamento) numa gravação própria com `c`. */
function separarCancelamentos(op: Op, base: Nuvem): Op[] {
  const [, , col, dia] = op.caminho;
  if (col !== 'vendasDia' || op.apagar || !op.dados) return [op];
  const v = (op.dados.v ?? {}) as Record<string, unknown>;
  const antes = base.dias.get(dia) ?? {};
  const novas = Object.keys(v).filter((id) => !(id in antes));
  const mudadas = Object.keys(v).filter((id) => id in antes);
  if (!mudadas.length) return [op];
  const r: Op[] = [];
  if (novas.length) r.push({ caminho: op.caminho, dados: { dia, v: Object.fromEntries(novas.map((id) => [id, v[id]])) }, campos: [['dia'], ...novas.map((id) => ['v', id])] });
  for (const id of mudadas) r.push({ caminho: op.caminho, dados: { dia, v: { [id]: v[id] }, c: id }, campos: [['dia'], ['v', id], ['c']] });
  return r;
}

function soConfigDoCaixa(caminho: string[], base: Nuvem, atual: Nuvem): Op | null {
  if (!base.raiz || !atual.raiz) return null;
  const antes = base.raiz.config as Record<string, unknown>;
  const depois = atual.raiz.config as Record<string, unknown>;
  const config: Record<string, unknown> = { ...antes };
  for (const k of CONFIG_CAIXA) {
    if (depois[k] === undefined) delete config[k];
    else config[k] = depois[k];
  }
  if (igual(config, antes)) return null;
  return { caminho, dados: { config }, campos: [['config']] };
}

/** Recusa de permissão (Firestore e nuvem falsa). */
export const ehRecusa = (e: unknown) => (e as { code?: string })?.code === 'permission-denied';

/**
 * Manda as gravações: vendas (e o estoque que elas movem) num lote, o resto em outro.
 * Cancelamentos (com `c`) vão um por vez. Se a nuvem recusar um lote, manda cada gravação sozinha;
 * as recusadas voltam na lista, as outras chegam. Outros erros (sem internet etc.) sobem.
 */
export async function enviarSeparando(gravar: (ops: Op[]) => Promise<void>, ops: Op[]): Promise<{ recusadas: Op[] }> {
  const ehVenda = (o: Op) => o.caminho[2] === 'vendasDia' || o.caminho[2] === 'caixas';
  const sozinhas = ops.filter((o) => o.dados && 'c' in o.dados);
  const resto = ops.filter((o) => !sozinhas.includes(o));
  const lotes = [resto.filter(ehVenda), resto.filter((o) => !ehVenda(o)), ...sozinhas.map((o) => [o])].filter((l) => l.length);
  const recusadas: Op[] = [];
  await Promise.all(
    lotes.map(async (lote) => {
      try {
        await gravar(lote);
      } catch (e) {
        if (!ehRecusa(e) || lote.length === 1) {
          if (ehRecusa(e)) recusadas.push(...lote);
          else throw e;
          return;
        }
        for (const op of lote) {
          try {
            await gravar([op]);
          } catch (e2) {
            if (!ehRecusa(e2)) throw e2;
            recusadas.push(op);
          }
        }
      }
    }),
  );
  return { recusadas };
}

/** Volta, no retrato `n`, as partes mexidas pelas gravações recusadas, como estavam em `antes`. */
export function desfazerOps(n: Nuvem, antes: Nuvem, ops: Op[]): Nuvem {
  const r: Nuvem = { ...n, produtos: new Map(n.produtos), dias: new Map(n.dias), col: { ...n.col } };
  for (const op of ops) {
    const [, , col, id] = op.caminho;
    if (op.caminho.length === 2) {
      if (!antes.raiz || !op.campos || !r.raiz) r.raiz = antes.raiz;
      else {
        const x = { ...r.raiz } as Record<string, unknown>;
        for (const [k] of op.campos) x[k] = (antes.raiz as unknown as Record<string, unknown>)[k];
        r.raiz = x as unknown as Raiz;
      }
    } else if (col === 'meta') r.loja = antes.loja;
    else if (col === 'produtos') {
      const p = antes.produtos.get(id);
      if (p) r.produtos.set(id, p);
      else r.produtos.delete(id);
    } else if (col === 'vendasDia') {
      const dia = { ...(r.dias.get(id) ?? {}) };
      const velho = antes.dias.get(id) ?? {};
      for (const vid of Object.keys((op.dados?.v ?? {}) as object)) {
        if (velho[vid]) dia[vid] = velho[vid];
        else delete dia[vid];
      }
      if (Object.keys(dia).length) r.dias.set(id, dia);
      else r.dias.delete(id);
    } else if (col in r.col) {
      const k = col as keyof Nuvem['col'];
      const m = new Map(r.col[k]);
      const x = antes.col[k].get(id);
      if (x) m.set(id, x);
      else m.delete(id);
      r.col = { ...r.col, [k]: m };
    }
  }
  return r;
}
