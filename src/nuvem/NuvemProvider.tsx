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
import { pode } from '../core/permissoes';
import { EscolherLoja } from './EscolherLoja';
import { Entrar } from './Entrar';
import { COLECOES, definirLoja, dividir, igual, inicioJanela, juntar, nuvemVazia, planejarEscritas, type Nuvem } from './modelo';
import type { Parte } from './servico';

type Servico = typeof import('./servico');

/** Nome curto de quem está usando, para gravar em vendas, caixa e histórico: o primeiro nome da conta Google, ou o começo do e-mail. */
export const nomeDe = (email: string, nome = '') => nome.trim().split(/\s+/)[0] || (email ? email.split('@')[0] : '');
/** A nuvem existe neste site (Firebase configurado ou nuvem de teste). Sem ela, o sistema abre direto, só neste aparelho. */
const NUVEM_LIGADA = !!(import.meta.env.VITE_NUVEM_FALSA || import.meta.env.VITE_FB_PROJECT_ID);
const MARCA = 'orbitei.nuvem';
/** Loja cujos dados estão guardados neste aparelho. */
const LOJA_AQUI = 'orbitei.loja';

export type Fase = 'desligado' | 'carregando' | 'lojas' | 'cadastro' | 'sincronizando' | 'escolher' | 'conectado' | 'negado' | 'erro';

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
          ? 'A nuvem recusou o acesso. Confira se as regras de segurança foram coladas no Firebase.'
          : 'Não foi possível falar com a nuvem. Os dados continuam neste aparelho.',
      );
      ir('erro');
    },
    [ir],
  );

  /** Envia o que mudou neste aparelho desde a última vez. */
  const enviar = useCallback(() => {
    const s = svc.current;
    if (!s) return;
    const atual = dividir(stateRef.current);
    const ops = planejarEscritas(base.current, atual);
    if (!ops.length) return;
    const regs = registrosDe(base.current, atual, nomeDe(emailRef.current, nomeRef.current));
    if (regs.length) s.registrar(regs).catch(() => undefined);
    base.current = atual;
    setPendentes((n) => n + 1);
    s.gravar(ops)
      .catch(falhar)
      .finally(() => setPendentes((n) => n - 1));
    // o aparelho guarda a fila mesmo se a página fechar: já pode considerar salvo
    act.salvo();
  }, [act, falhar]);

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
    [aplicar, enviar, ir, act],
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
        return;
      }
      setEmail(u.email);
      setNome(u.nome ?? '');
      if (!u.verificado) {
        ir('negado');
        marcar(false);
        void s.sair();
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
  const sair = useCallback(async () => {
    const s = svc.current;
    if (faseRef.current === 'conectado') enviar();
    if (s && lojaRef.current) {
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
    pararOuvir.current?.();
    pararOuvir.current = null;
    lojaRef.current = null;
    setLoja(null);
    setLojas([]);
    definirLoja('');
    marcar(false);
    ir('desligado');
    limpar();
    void s?.sair();
  }, [enviar, ir, limpar]);

  const tentarDeNovo = useCallback(() => {
    if (svc.current && email && loja) ouvir();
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

  const escolher = (origem: 'nuvem' | 'aparelho') => {
    ir('conectado');
    if (origem === 'nuvem') aplicar();
    else enviar();
  };

  const value = useMemo<NuvemCtx>(
    () => ({ fase, email, nome, online, enviando: pendentes > 0, erro, servico, loja, lojas, trocarLoja, abrirLoja, entrar, sair: () => void sair(), tentarDeNovo, recarregarLojas, saindo }),
    [fase, email, nome, online, pendentes, erro, servico, loja, lojas, trocarLoja, abrirLoja, entrar, sair, tentarDeNovo, recarregarLojas, saindo],
  );

  const nuvemTem = base.current.produtos.size;
  // com a nuvem no site, quem não entrou (ou ainda não abriu uma loja) vê a tela Entrar, e não o sistema
  const naPorta = NUVEM_LIGADA && !loja && (fase === 'desligado' || fase === 'negado' || fase === 'carregando' || fase === 'lojas' || fase === 'cadastro' || fase === 'erro');
  return (
    <Ctx.Provider value={value}>
      {naPorta ? <Entrar fase={fase} email={email} erro={erro} entrar={entrar} tentarDeNovo={tentarDeNovo} /> : children}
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
        title="Ainda falta enviar"
        onClose={() => setAvisoSair(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setAvisoSair(false)}>
              Continuar conectado
            </Button>
            <Button onClick={() => void sair()} disabled={saindo}>
              {saindo ? 'Enviando…' : 'Tentar sair de novo'}
            </Button>
          </>
        }
      >
        <p>Algumas alterações ainda não chegaram à nuvem{online ? '' : ', porque o aparelho está sem internet'}.</p>
        <p className="muted">Se sair agora, elas se perdem. Por isso nada foi apagado desta tela: conecte à internet e tente sair de novo.</p>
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
