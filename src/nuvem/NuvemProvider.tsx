import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useApp } from '../state/store';
import { montarCardapio } from '../core/vitrine';
import { montarEntrada } from '../core/entrada';
import { cfgOrcamento, dadosPix } from '../core/orcamentos';
import { registrosDe } from '../core/historico';
import { criarBackup } from '../core/backup';
import { compactar } from '../core/compactar';
import { Button, Modal } from '../ui/ui';
import { defaultSettings, defaultStore } from '../core/defaults';
import { ehOminis, linkDe, papelDe, problemaNoLink, sugestoes, type Acesso } from '../core/lojas';
import { pode, type Acao } from '../core/permissoes';
import type { Papel } from '../core/lojas';
import { desfazerOps, ehRecusa, enviarSeparando, filtrarPorPapel, oQueE } from './papelNuvem';
import { EscolherLoja } from './EscolherLoja';
import { mensagemLogin } from '../core/errosLogin';
import { Entrar } from './Entrar';
import { COLECOES, aplicarOps, definirLoja, dividir, igual, inicioJanela, juntar, nuvemVazia, type Nuvem, type Op } from './modelo';
import type { Parte } from './servico';

type Servico = typeof import('./servico');

/** Nome curto de quem está usando, para gravar em vendas, caixa e histórico: o primeiro nome da conta Google, ou o começo do e-mail. */
export const nomeDe = (email: string, nome = '') => nome.trim().split(/\s+/)[0] || (email ? email.split('@')[0] : '');
/** A nuvem existe neste site (Firebase configurado ou nuvem de teste). Sem ela, o sistema abre direto, só neste aparelho. */
const NUVEM_LIGADA = !!(import.meta.env.VITE_NUVEM_FALSA || import.meta.env.VITE_FB_PROJECT_ID);
const MARCA = 'orbitei.nuvem';
/** Loja cujos dados estão guardados neste aparelho. */
const LOJA_AQUI = 'orbitei.loja';

export type Fase = 'desligado' | 'carregando' | 'confirmar' | 'lojas' | 'cadastro' | 'sincronizando' | 'escolher' | 'conectado' | 'negado' | 'erro';

interface NuvemCtx {
  fase: Fase;
  email: string;
  /** nome da conta Google de quem entrou (pode vir vazio) */
  nome: string;
  online: boolean;
  /** gravações esperando a confirmação da internet */
  enviando: boolean;
  erro: string;
  /** ligação com o Firebase (null até alguém entrar) */
  servico: Servico | null;
  /** loja aberta (null até escolher) */
  loja: Acesso | null;
  /** lojas em que esta pessoa pode entrar */
  lojas: Acesso[];
  /** abre a lista de lojas para trocar de loja */
  trocarLoja: () => void;
  /** abre outra loja direto (painel da Ominis) */
  abrirLoja: (a: Acesso) => void;
  entrar: () => void;
  sair: () => void;
  tentarDeNovo: () => void;
  /** lê de novo as lojas (e a loja aberta) depois de mudar a equipe */
  recarregarLojas: () => Promise<void>;
  /** saindo: esperando as últimas alterações chegarem à nuvem */
  saindo: boolean;
  /** papel de quem está usando na loja aberta (fora da nuvem: dono) */
  papel: Papel;
}

const Ctx = createContext<NuvemCtx | null>(null);

const lerMarca = () => {
  try {
    return localStorage.getItem(MARCA) === '1';
  } catch {
    return false;
  }
};
const lerLojaAqui = () => {
  try {
    return localStorage.getItem(LOJA_AQUI) ?? '';
  } catch {
    return '';
  }
};
const guardarLojaAqui = (id: string) => {
  try {
    localStorage.setItem(LOJA_AQUI, id);
  } catch {
    /* sem armazenamento: pergunta de novo da próxima vez */
  }
};
const marcar = (v: boolean) => {
  try {
    if (v) localStorage.setItem(MARCA, '1');
    else localStorage.removeItem(MARCA);
  } catch {
    /* navegador sem armazenamento: só não entra sozinho da próxima vez */
  }
};

type Recebido = Record<string, boolean>;
const plural = (n: number) => `${n} produto${n === 1 ? '' : 's'}`;
const nadaRecebido = (): Recebido => Object.fromEntries(['raiz', 'loja', 'produtos', 'dias', ...COLECOES].map((k) => [k, false]));

export function NuvemProvider({ children }: { children: ReactNode }) {
  const { state, act } = useApp();
  const [fase, setFase] = useState<Fase>(() => (lerMarca() ? 'carregando' : 'desligado'));
  const [email, setEmail] = useState('');
  const [nome, setNome] = useState('');
  const nomeRef = useRef('');
  nomeRef.current = nome;
  const [saindo, setSaindo] = useState(false);
  /** quis sair, mas ainda há alterações que não chegaram à nuvem */
  const [avisoSair, setAvisoSair] = useState(false);
  const [erro, setErro] = useState('');
  const [pendentes, setPendentes] = useState(0);
  /** gravações mandadas que a nuvem ainda não confirmou (para dizer quantas se perdem ao sair sem internet) */
  const noAr = useRef(new Set<Op>());
  /** a nuvem não aceitou algo deste papel: o que foi desfeito na tela */
  const [recusa, setRecusa] = useState<{ papel: string; partes: string[]; vendas: number; nuvem?: boolean } | null>(null);
  const recarregarRef = useRef<(() => Promise<void>) | null>(null);
  /** voltando depois de um erro, na mesma loja: junta o que ficou aqui com o que está na nuvem, sem perguntar */
  const retomar = useRef<Nuvem | null>(null);
  /** confirmação de "Sair mesmo assim" (quantas alterações se perdem) */
  const [perder, setPerder] = useState(0);
  const [loja, setLoja] = useState<Acesso | null>(null);
  const [lojas, setLojas] = useState<Acesso[]>([]);
  /** a loja aberta é outra que não a guardada neste aparelho: o que está na tela não é dela */
  const trocou = useRef(false);
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));

  const svc = useRef<Servico | null>(null);
  const [servico, setServico] = useState<Servico | null>(null);
  const base = useRef<Nuvem>(nuvemVazia());
  const recebido = useRef<Recebido>(nadaRecebido());
  const raizDoServidor = useRef(false);
  const pararOuvir = useRef<(() => void) | null>(null);
  const pararLogin = useRef<(() => void) | null>(null);
  const ultimoCardapio = useRef('');
  const ultimaEntrada = useRef('');
  const stateRef = useRef(state);
  stateRef.current = state;
  const faseRef = useRef(fase);
  const lojaRef = useRef<Acesso | null>(null);
  lojaRef.current = loja;
  const emailRef = useRef('');
  emailRef.current = email;

  const ir = useCallback((f: Fase) => {
    faseRef.current = f;
    setFase(f);
  }, []);

  const falhar = useCallback(
    (e: unknown) => {
      const code = (e as { code?: string }).code ?? '';
      setErro(
        code === 'permission-denied'
          ? 'Sua conta não tem permissão para abrir esta loja agora. Peça ao dono da loja para conferir a equipe. Os dados continuam neste aparelho.'
          : 'Não foi possível falar com a nuvem. Os dados continuam neste aparelho.',
      );
      ir('erro');
    },
    [ir],
  );

  /** Papel de quem está usando a loja aberta (sem loja: dono, o sistema é todo dele). */
  const papelAgora = useCallback((): Papel | '' => (lojaRef.current ? papelDe(lojaRef.current, emailRef.current) : 'dono'), []);

  /** Põe na tela um retrato (só as partes da nuvem; o resto do estado fica). */
  const mostrar = useCallback(
    (n: Nuvem) => {
      const novo = juntar(n, stateRef.current);
      stateRef.current = { ...stateRef.current, ...novo, sujo: false, intacto: false };
      act.nuvem(novo);
    },
    [act],
  );

  /**
   * A nuvem recusou gravações (o papel mudou, por exemplo). Nada trava:
   * vendas novas continuam aqui e serão mandadas de novo; o resto volta ao que estava na tela.
   */
  const recusou = useCallback(
    (antes: Nuvem, ops: Op[]) => {
      const ehVendaNova = (o: Op) => o.caminho[2] === 'vendasDia' && !(o.dados && 'c' in o.dados);
      const vendas = ops.filter(ehVendaNova);
      const outras = ops.filter((o) => !ehVendaNova(o));
      if (outras.length) {
        base.current = desfazerOps(base.current, antes, outras);
        mostrar(desfazerOps(dividir(stateRef.current), antes, outras));
      }
      // a venda nunca some da tela: a base volta a não ter a venda, e ela sobe de novo na próxima vez
      if (vendas.length) base.current = desfazerOps(base.current, antes, vendas);
      setRecusa({ papel: '', nuvem: true, partes: [...new Set(outras.map(oQueE))], vendas: vendas.reduce((n, o) => n + Object.keys((o.dados?.v ?? {}) as object).length, 0) });
      // o papel pode ter mudado com a tela aberta: lê de novo (o menu e as telas passam a seguir o papel novo)
      recarregarRef.current?.().catch(() => undefined);
    },
    [mostrar],
  );

  /** Envia o que mudou neste aparelho desde a última vez. */
  const enviar = useCallback(() => {
    const s = svc.current;
    if (!s) return;
    const papel = papelAgora();
    // o que o papel não pode mudar nem sai daqui: a tela volta e avisa
    const { ops, recusadas, permitido } = filtrarPorPapel(papel, base.current, dividir(stateRef.current));
    if (recusadas.length) {
      mostrar(permitido);
      setRecusa({ papel, partes: [...new Set(recusadas.map(oQueE))], vendas: 0 });
    }
    if (!ops.length) return;
    const regs = registrosDe(base.current, permitido, nomeDe(emailRef.current, nomeRef.current));
    if (regs.length) s.registrar(regs).catch(() => undefined);
    const antes = base.current;
    base.current = permitido;
    setPendentes((n) => n + 1);
    for (const o of ops) noAr.current.add(o);
    // vendas num lote próprio; se a nuvem recusar algo, só aquilo fica de fora
    enviarSeparando(s.gravar, ops)
      .then(({ recusadas: r }) => r.length && recusou(antes, r))
      .catch(falhar)
      .finally(() => {
        for (const o of ops) noAr.current.delete(o);
        setPendentes((n) => n - 1);
      });
    // o aparelho guarda a fila mesmo se a página fechar: já pode considerar salvo
    act.salvo();
  }, [act, falhar, mostrar, papelAgora, recusou]);

  /** Mostra na tela o que está na nuvem. */
  const aplicar = useCallback(() => {
    const atual = stateRef.current;
    if (igual(dividir(atual), base.current)) return;
    const novo = juntar(base.current, atual);
    // a tela só redesenha depois; até lá, outras respostas da nuvem já precisam enxergar o estado novo
    stateRef.current = { ...atual, ...novo, sujo: false, intacto: false };
    act.nuvem(novo);
  }, [act]);

  const receber = useCallback(
    (p: Parte, servidor: boolean) => {
      // antes de trocar a tela pelo que chegou, manda o que ainda estava esperando para subir
      if (faseRef.current === 'conectado') enviar();
      base.current = (COLECOES as readonly string[]).includes(p.parte) ? { ...base.current, col: { ...base.current.col, [p.parte]: p.valor } } : { ...base.current, [p.parte]: p.valor };
      recebido.current[p.parte] = true;
      if (p.parte === 'raiz' && servidor) raizDoServidor.current = true;

      if (faseRef.current === 'conectado') return aplicar();
      if (faseRef.current !== 'sincronizando') return;
      if (!Object.values(recebido.current).every(Boolean)) return;
      if (base.current.raiz && trocou.current) {
        // outra loja: a tela passa a mostrar só o que é dela
        trocou.current = false;
        ir('conectado');
        aplicar();
      } else if (!base.current.raiz && raizDoServidor.current && trocou.current) {
        // loja nova: começa vazia, com o nome cadastrado
        trocou.current = false;
        const novo = { lista: { nome: 'Minha lista de preços', produtos: [], categorias: [] }, loja: { ...defaultStore(), nomeFantasia: lojaRef.current?.nome || defaultStore().nomeFantasia }, config: defaultSettings() };
        stateRef.current = { ...stateRef.current, ...novo, sujo: false, intacto: false };
        act.nuvem(novo);
        ir('conectado');
        enviar();
      } else if (base.current.raiz && retomar.current) {
        // voltou depois de um erro, na mesma loja: o que ficou aqui (vendas inclusive) vai por cima do que está na nuvem
        const velha = retomar.current;
        retomar.current = null;
        const { ops } = filtrarPorPapel(papelAgora(), velha, dividir(stateRef.current));
        ir('conectado');
        mostrar(aplicarOps(base.current, ops));
        enviar();
      } else if (base.current.raiz) {
        if (stateRef.current.intacto) {
          ir('conectado');
          aplicar();
        } else ir('escolher');
      } else if (raizDoServidor.current) {
        // nuvem vazia (primeira vez): sobe tudo o que está neste aparelho
        ir('conectado');
        enviar();
      }
    },
    [aplicar, enviar, ir, act, mostrar, papelAgora],
  );

  const ouvir = useCallback(() => {
    pararOuvir.current?.();
    base.current = nuvemVazia();
    recebido.current = nadaRecebido();
    raizDoServidor.current = false;
    ultimoCardapio.current = '';
    ultimaEntrada.current = '';
    setErro('');
    ir('sincronizando');
    pararOuvir.current = svc.current!.ouvir(inicioJanela(), receber, falhar);
  }, [falhar, ir, receber]);

  /** Abre uma loja: daqui para frente tudo é lido e gravado nela. */
  const abrir = useCallback(
    (a: Acesso) => {
      const aqui = lerLojaAqui();
      // aparelho que já tinha outra loja: não mistura. Aparelho novo com lista feita antes de entrar: aproveita.
      trocou.current = aqui ? aqui !== a.id : stateRef.current.intacto;
      definirLoja(a.id);
      guardarLojaAqui(a.id);
      lojaRef.current = a;
      setLoja(a);
      ouvir();
    },
    [ouvir],
  );

  const carregarLojas = useCallback(
    async (s: Servico, mail: string, mostrar = false) => {
      ir('carregando');
      const lista = await s.minhasLojas(mail, ehOminis(mail));
      setLojas(lista);
      if (!lista.length) return ir('cadastro');
      // trocar de loja: mostra sempre a lista (também para cadastrar outra)
      if (mostrar) return ir('lojas');
      const aqui = lerLojaAqui();
      const mesma = lista.find((l) => l.id === aqui);
      // quem só tem uma loja (ou já usava uma neste aparelho) entra direto
      if (mesma && !ehOminis(mail)) return abrir(mesma);
      if (lista.length === 1 && !ehOminis(mail)) return abrir(lista[0]);
      ir('lojas');
    },
    [abrir, ir],
  );

  const iniciar = useCallback(async () => {
    if (pararLogin.current) return svc.current!;
    if (!import.meta.env.VITE_NUVEM_FALSA && !import.meta.env.VITE_FB_PROJECT_ID) {
      throw new Error('A nuvem do Orbitei ainda não foi ligada. O sistema funciona neste aparelho; para sincronizar, configure o Firebase (docs/PLANO.md).');
    }
    // VITE_NUVEM_FALSA só existe nos testes automáticos; no site, sempre o Firebase de verdade
    const s = (svc.current ??= import.meta.env.VITE_NUVEM_FALSA ? ((await import('./servicoFalso')) as unknown as Servico) : await import('./servico'));
    setServico(s);
    if (pararLogin.current) return s;
    pararLogin.current = s.aoMudarUsuario((u) => {
      pararOuvir.current?.();
      pararOuvir.current = null;
      if (!u) {
        if (faseRef.current !== 'negado') ir('desligado');
        marcar(false);
        return;
      }
      setEmail(u.email);
      setNome(u.nome ?? '');
      if (!u.verificado) {
        // conta de e-mail e senha ainda sem confirmar: espera o clique no link do e-mail
        marcar(true);
        ir('confirmar');
        return;
      }
      marcar(true);
      carregarLojas(s, u.email).catch(falhar);
    });
    return s;
  }, [ir, carregarLojas, falhar]);

  // quem já entrou antes volta conectado sozinho
  useEffect(() => {
    if (lerMarca()) iniciar().catch(falhar);
    return () => {
      pararLogin.current?.();
      pararLogin.current = null;
      pararOuvir.current?.();
      pararOuvir.current = null;
    };
  }, [iniciar, falhar]);

  // alterações feitas aqui sobem sozinhas, um instante depois
  useEffect(() => {
    if (fase !== 'conectado') return;
    const t = setTimeout(enviar, 700);
    return () => clearTimeout(t);
  }, [state.lista, state.loja, state.config, fase, enviar]);

  // ao fechar ou trocar de aba, envia na hora
  useEffect(() => {
    const h = () => faseRef.current === 'conectado' && enviar();
    const vis = () => document.visibilityState === 'hidden' && h();
    window.addEventListener('pagehide', h);
    document.addEventListener('visibilitychange', vis);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('pagehide', h);
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, [enviar]);

  // uma vez por semana, guarda uma cópia compactada de tudo na própria nuvem (as 8 mais novas)
  useEffect(() => {
    if (fase !== 'conectado') return;
    const t = setTimeout(async () => {
      const s = svc.current;
      const st = stateRef.current;
      const ultima = st.config.ultimaCopia ? Date.parse(st.config.ultimaCopia) : 0;
      if (!s || !st.lista.produtos.length || Date.now() - ultima < 7 * 86400000) return;
      try {
        const texto = criarBackup(st.lista, st.loja, st.config);
        const gz = await compactar(texto);
        if (!gz || gz.length > 900_000) return;
        const quando = new Date().toISOString();
        await s.salvarCopia({ id: quando.slice(0, 10), quando, produtos: st.lista.produtos.length, tamanho: gz.length, gz });
        act.config((c) => ({ ...c, ultimaCopia: quando }));
        const todas = await s.listarCopias();
        await Promise.all(todas.slice(8).map((c) => s.apagarCopia(c.id)));
      } catch {
        /* tenta de novo na próxima abertura */
      }
    }, 8000);
    return () => clearTimeout(t);
  }, [fase, act]);

  // o catálogo do cliente se atualiza sozinho (só nome, categoria e preço)
  useEffect(() => {
    if (fase !== 'conectado' || !podePublicar(lojaRef.current, emailRef.current)) return;
    const t = setTimeout(() => {
      const { arquivo } = montarCardapio(state.lista, state.loja, state.loja.logo, new Date(), { vendas: state.config.vendas, lotes: state.config.lotes, pix: dadosPix(cfgOrcamento(state.config.orcamentoCfg)), fidelidade: state.config.fidelidade });
      const chave = JSON.stringify({ ...arquivo, gerado: '' });
      if (chave === ultimoCardapio.current) return;
      ultimoCardapio.current = chave;
      svc.current?.publicarCardapio(JSON.stringify(arquivo)).catch((e) => {
        // papel sem permissão de publicar: não trava nada (vendas seguem); só não publica
        if (ehRecusa(e)) return;
        ultimoCardapio.current = '';
        falhar(e);
      });
    }, 2500);
    return () => clearTimeout(t);
  }, [state.lista, state.loja, state.config.vendas, state.config.lotes, state.config.orcamentoCfg, state.config.fidelidade, fase, falhar]);

  // a página de entrada (link da bio) também se atualiza sozinha
  useEffect(() => {
    if (fase !== 'conectado' || !podePublicar(lojaRef.current, emailRef.current)) return;
    const t = setTimeout(() => {
      const json = JSON.stringify(montarEntrada(state.loja, state.config.imagens).arquivo);
      if (json === ultimaEntrada.current) return;
      ultimaEntrada.current = json;
      svc.current?.publicarEntrada(json).catch((e) => {
        if (ehRecusa(e)) return;
        ultimaEntrada.current = '';
        falhar(e);
      });
    }, 3000);
    return () => clearTimeout(t);
  }, [state.loja, state.config.imagens, fase, falhar]);

  const entrar = useCallback(() => {
    setErro('');
    ir('carregando');
    iniciar()
      .then((s) => s.entrar())
      .catch(() => {
        setErro('Não foi possível entrar. Confira a internet e tente de novo.');
        ir('desligado');
      })
      .finally(() => {
        if (faseRef.current === 'carregando') ir('desligado');
      });
  }, [iniciar, ir]);

  /** Login por e-mail: devolve a mensagem de erro ('' quando deu certo). */
  const comServico = useCallback(
    async (f: (s: Servico) => Promise<unknown>): Promise<string> => {
      setErro('');
      try {
        await f(await iniciar());
        return '';
      } catch (e) {
        return mensagemLogin((e as { code?: string }).code ?? '');
      }
    },
    [iniciar],
  );
  const acoesLogin = useMemo(
    () => ({
      entrarEmail: (email: string, senha: string) => comServico((s) => s.entrarComEmail(email, senha)),
      criarConta: (email: string, senha: string, nome: string) => comServico((s) => s.criarConta(email, senha, nome)),
      recuperar: (email: string) => comServico((s) => s.recuperarSenha(email)),
      reenviar: () => comServico((s) => s.reenviarConfirmacao()),
      conferir: async () => {
        const s = await iniciar();
        const ok = await s.conferirConfirmacao();
        if (ok && emailRef.current) carregarLojas(s, emailRef.current).catch(falhar);
        return ok;
      },
    }),
    [comServico, iniciar, carregarLojas, falhar],
  );

  /** Abre a lista de lojas sem largar a aberta: se desistir, volta para ela como estava. */
  const trocarLoja = useCallback(() => {
    if (faseRef.current === 'conectado') enviar();
    if (svc.current && emailRef.current) carregarLojas(svc.current, emailRef.current, true).catch(falhar);
  }, [enviar, carregarLojas, falhar]);

  /** Fecha a lista de lojas e continua na loja que já estava aberta. */
  const voltarParaLoja = useCallback(() => {
    if (!lojaRef.current) return;
    ir('conectado');
    aplicar();
  }, [aplicar, ir]);

  /** Escolheu na lista: a mesma loja só fecha a lista; outra é aberta do zero. */
  const escolherLoja = useCallback(
    (a: Acesso) => {
      if (lojaRef.current?.id === a.id && pararOuvir.current) return voltarParaLoja();
      abrir(a);
    },
    [abrir, voltarParaLoja],
  );

  /** Painel da Ominis: manda o que falta e abre a loja escolhida. */
  const abrirLoja = useCallback(
    (a: Acesso) => {
      if (faseRef.current === 'conectado') enviar();
      abrir(a);
    },
    [enviar, abrir],
  );

  /** Cadastra a loja e já entra nela. Devolve o motivo quando não deu. */
  const cadastrar = useCallback(
    async (nome: string, link: string): Promise<string> => {
      const s = svc.current;
      if (!s) return 'Entre de novo para cadastrar a loja.';
      const p = problemaNoLink(link);
      if (p) return p;
      const ok = await s.criarLoja(link, nome, emailRef.current);
      if (!ok) return `O link ${link} já está em uso. Tente: ${sugestoes(link, nome).join(', ')}.`;
      const lista = await s.minhasLojas(emailRef.current, ehOminis(emailRef.current));
      setLojas(lista);
      const nova = lista.find((l) => l.id === link);
      if (nova) abrir(nova);
      return '';
    },
    [abrir],
  );

  /** Tela limpa: nada da loja (produtos, custos, margens) fica à vista depois de sair. */
  const limpar = useCallback(() => {
    const vazio = { lista: { nome: 'Minha lista de preços', produtos: [], categorias: [] }, loja: defaultStore(), config: defaultSettings() };
    stateRef.current = { ...stateRef.current, ...vazio, sujo: false, intacto: true, ultimaImportacao: null };
    act.nuvem(vazio);
    // volta a contar como "nada digitado", para a próxima entrada abrir a loja sem perguntar qual lista vale
    act.novaLista();
    base.current = nuvemVazia();
    ultimoCardapio.current = '';
    ultimaEntrada.current = '';
  }, [act]);

  /**
   * Sai da nuvem neste aparelho. Antes, manda o que falta e espera chegar;
   * se ainda houver alteração presa (sem internet), avisa e não apaga nada.
   */
  const sair = useCallback(async (forcar = false) => {
    const s = svc.current;
    if (faseRef.current === 'conectado' && !forcar) enviar();
    if (s && lojaRef.current && !forcar) {
      setSaindo(true);
      const chegou = await Promise.race([
        s.esperarEnvios().then(
          () => true,
          () => false,
        ),
        new Promise<boolean>((r) => setTimeout(() => r(false), navigator.onLine ? 10000 : 600)),
      ]);
      setSaindo(false);
      if (!chegou) {
        setAvisoSair(true);
        return;
      }
    }
    setAvisoSair(false);
    setPerder(0);
    pararOuvir.current?.();
    pararOuvir.current = null;
    lojaRef.current = null;
    setLoja(null);
    setLojas([]);
    definirLoja('');
    marcar(false);
    ir('desligado');
    limpar();
    if (forcar) {
      // aparelho emprestado: tira daqui também a fila que não chegou, e começa do zero
      await s?.sair().catch(() => undefined);
      await s?.descartarFila().catch(() => undefined);
      window.location.reload();
      return;
    }
    void s?.sair();
  }, [enviar, ir, limpar]);

  /** Quantas alterações se perdem se sair agora: as mandadas sem resposta e as que ainda nem saíram. */
  const naoChegaram = useCallback(() => {
    const falta = filtrarPorPapel(papelAgora(), base.current, dividir(stateRef.current)).ops;
    const todas = [...noAr.current, ...falta];
    const vendas = todas.filter((o) => o.caminho[2] === 'vendasDia').reduce((n, o) => n + Object.keys((o.dados?.v ?? {}) as object).length, 0);
    return { total: todas.length, vendas };
  }, [papelAgora]);

  const tentarDeNovo = useCallback(() => {
    if (svc.current && email && loja) {
      // a mesma loja: nada de perguntar "qual lista vale"; o que ficou aqui segue para a nuvem
      if (!stateRef.current.intacto) retomar.current = base.current;
      ouvir();
    }
    else if (svc.current && email) carregarLojas(svc.current, email).catch(falhar);
    else entrar();
  }, [email, entrar, ouvir, loja, carregarLojas, falhar]);

  const recarregarLojas = useCallback(async () => {
    const s = svc.current;
    if (!s || !emailRef.current) return;
    const lista = await s.minhasLojas(emailRef.current, ehOminis(emailRef.current));
    setLojas(lista);
    const aberta = lojaRef.current && lista.find((l) => l.id === lojaRef.current!.id);
    if (aberta) {
      lojaRef.current = aberta;
      setLoja(aberta);
    }
  }, []);

  recarregarRef.current = recarregarLojas;

  const escolher = (origem: 'nuvem' | 'aparelho') => {
    ir('conectado');
    if (origem === 'aparelho') return enviar();
    // vendas feitas aqui que a nuvem ainda não tem nunca se perdem: entram por cima da lista da nuvem
    const locais = stateRef.current.config.vendas ?? [];
    aplicar();
    const naNuvem = new Set([...base.current.dias.values()].flatMap((d) => Object.keys(d)));
    for (const v of locais.filter((x) => !naNuvem.has(x.id)).reverse()) {
      if (v.cancelada) act.config((c) => ({ ...c, vendas: [v, ...(c.vendas ?? [])] }));
      else act.registrarVenda(v);
    }
  };

  const value = useMemo<NuvemCtx>(
    () => ({ fase, email, nome, online, enviando: pendentes > 0, erro, servico, loja, lojas, trocarLoja, abrirLoja, entrar, sair: () => void sair(), tentarDeNovo, recarregarLojas, saindo, papel: (loja ? papelDe(loja, email) : 'dono') || 'caixa' }),
    [fase, email, nome, online, pendentes, erro, servico, loja, lojas, trocarLoja, abrirLoja, entrar, sair, tentarDeNovo, recarregarLojas, saindo],
  );

  const nuvemTem = base.current.produtos.size;
  // com a nuvem no site, quem não entrou (ou ainda não abriu uma loja) vê a tela Entrar, e não o sistema
  const naPorta = NUVEM_LIGADA && !loja && (fase === 'desligado' || fase === 'negado' || fase === 'confirmar' || fase === 'carregando' || fase === 'lojas' || fase === 'cadastro' || fase === 'erro');
  return (
    <Ctx.Provider value={value}>
      {naPorta ? <Entrar fase={fase} email={email} erro={erro} entrar={entrar} tentarDeNovo={tentarDeNovo} sair={() => void sair()} {...acoesLogin} /> : children}
      <EscolherLoja
        aberto={fase === 'lojas' || fase === 'cadastro'}
        cadastro={fase === 'cadastro'}
        lojas={lojas}
        email={email}
        nome={nome}
        ominis={ehOminis(email)}
        aberta={loja?.id ?? ''}
        abrir={escolherLoja}
        novaLoja={() => ir('cadastro')}
        voltar={lojas.length ? () => ir('lojas') : undefined}
        cancelar={loja ? voltarParaLoja : undefined}
        cadastrar={cadastrar}
        sugerirLink={linkDe}
        sair={() => void sair()}
      />
      <Modal
        open={avisoSair}
        title={perder ? 'Sair e perder as alterações?' : 'Ainda falta enviar'}
        onClose={() => {
          setAvisoSair(false);
          setPerder(0);
        }}
        footer={
          perder ? (
            <>
              <Button variant="secondary" onClick={() => setPerder(0)}>
                Voltar
              </Button>
              <Button variant="danger" onClick={() => void sair(true)}>
                Sair e perder {perder === 1 ? '1 alteração' : `${perder} alterações`}
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={() => setPerder(Math.max(1, naoChegaram().total))}>
                Sair mesmo assim
              </Button>
              <Button variant="secondary" onClick={() => setAvisoSair(false)}>
                Continuar conectado
              </Button>
              <Button onClick={() => void sair()} disabled={saindo}>
                {saindo ? 'Enviando…' : 'Tentar sair de novo'}
              </Button>
            </>
          )
        }
      >
        {perder ? (
          (() => {
            const { vendas } = naoChegaram();
            return (
              <>
                <p>
                  <strong>{perder === 1 ? '1 alteração' : `${perder} alterações`}</strong>
                  {vendas ? ` (${vendas === 1 ? '1 venda' : `${vendas} vendas`} entre elas)` : ''} ainda não {perder === 1 ? 'chegou' : 'chegaram'} à nuvem e {perder === 1 ? 'será perdida' : 'serão perdidas'}.
                </p>
                <p className="muted">A loja fecha neste aparelho e nada dela fica guardado aqui. Use só se o aparelho não for seu ou se não der para esperar a internet voltar.</p>
              </>
            );
          })()
        ) : (
          <>
            <p>Algumas alterações ainda não chegaram à nuvem{online ? '' : ', porque o aparelho está sem internet'}.</p>
            <p className="muted">O melhor é conectar à internet e sair depois: assim nada se perde. Se sair agora, elas serão apagadas.</p>
          </>
        )}
      </Modal>
      <Modal
        open={!!recusa}
        title="Alteração desfeita"
        onClose={() => setRecusa(null)}
        footer={<Button onClick={() => setRecusa(null)}>Entendi</Button>}
      >
        {recusa && recusa.nuvem && recusa.partes.length > 0 && (
          <p>
            A nuvem não aceitou esta mudança: {recusa.partes.join(', ')}. Seu papel nesta loja pode ter mudado. A alteração foi desfeita nesta tela.
          </p>
        )}
        {recusa && !recusa.nuvem && recusa.partes.length > 0 && (
          <p>
            Seu papel ({recusa.papel || 'sem acesso'}) não pode mudar isto: {recusa.partes.join(', ')}. A alteração foi desfeita nesta tela.
          </p>
        )}
        {recusa && recusa.vendas > 0 && (
          <p>
            A nuvem ainda não aceitou {recusa.vendas === 1 ? '1 venda' : `${recusa.vendas} vendas`}. {recusa.vendas === 1 ? 'Ela continua guardada' : 'Elas continuam guardadas'} neste aparelho e {recusa.vendas === 1 ? 'será enviada' : 'serão enviadas'} de novo. Peça ao dono da loja para conferir seu papel em Equipe.
          </p>
        )}
        <p className="muted">As vendas continuam indo para a nuvem normalmente. Se precisar mudar isto, peça ao dono ou ao gerente da loja.</p>
      </Modal>
      <Modal
        open={fase === 'escolher'}
        title="Qual lista vale?"
        onClose={() => escolher('nuvem')}
        footer={
          <>
            <Button variant="secondary" onClick={() => escolher('aparelho')}>
              Usar a deste aparelho
            </Button>
            <Button onClick={() => escolher('nuvem')}>Usar a da nuvem</Button>
          </>
        }
      >
        <p>
          A nuvem já tem dados ({plural(nuvemTem)}) e esta tela também ({plural(state.lista.produtos.length)}).
        </p>
        <p>
          <strong>Usar a da nuvem</strong> troca o que está nesta tela pelo que vocês já têm guardado. É o mais comum.
        </p>
        <p className="muted">
          <strong>Usar a deste aparelho</strong> substitui o que está na nuvem pelo que está aqui (produtos que não estão aqui são apagados de lá). Use só se esta tela for a versão mais nova.
        </p>
      </Modal>
    </Ctx.Provider>
  );
}

/** Nome de quem está usando (vazio fora da nuvem). */
export function useQuem(): string {
  const n = useNuvem();
  return n.fase === 'conectado' ? nomeDe(n.email, n.nome) : '';
}

export function useNuvem() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useNuvem fora do NuvemProvider');
  return c;
}

/** Caixa não publica catálogo nem página (as regras recusam): quem publica é o dono ou o gerente. */
function podePublicar(loja: Acesso | null, email: string): boolean {
  return !loja || pode(papelDe(loja, email), 'publicar');
}

/** Papel de quem está usando a loja aberta (fora da nuvem, o sistema é todo de quem usa: dono). */
export function usePapel(): Papel {
  return useNuvem().papel;
}
/** Pode fazer isto na loja aberta? (src/core/permissoes.ts) */
export function usePode(acao: Acao): boolean {
  return pode(usePapel(), acao);
}
