import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Suspense, useEffect, useState } from 'react';
import { useApp } from '../state/store';
import { Icon } from '../ui/icons';
import { OrbiteiLogo } from '../components/OrbiteiLogo';
import { useSaveBackup, useSaveExcel } from '../export/useSave';
import { NuvemBox } from '../nuvem/NuvemBox';
import { useNuvem } from '../nuvem/NuvemProvider';
import { pode, type Acao } from '../core/permissoes';
import type { Papel } from '../core/lojas';
import { usePedidos } from '../nuvem/PedidosProvider';
import { saldo } from '../core/contas';
import { ehOminis } from '../core/lojas';
import { diaLocal } from '../core/vendas';

interface ItemNav {
  to: string;
  label: string;
  icon: string;
  end?: boolean;
  /** o que o papel precisa poder para ver (sem: todos veem) */
  acao?: Acao;
}
/** Menu em grupos: o que se usa no balcão primeiro. */
const GRUPOS: { titulo: string; itens: ItemNav[] }[] = [
  { titulo: '', itens: [{ to: '/', label: 'Início', icon: 'home', end: true }] },
  {
    titulo: 'Vender',
    itens: [
      { to: '/vendas', label: 'Vendas (PDV)', icon: 'cart' },
      { to: '/pedidos', label: 'Pedidos', icon: 'sacola' },
      { to: '/orcamento', label: 'Orçamento', icon: 'file', acao: 'orcamentos' },
      { to: '/clientes', label: 'Clientes', icon: 'user' },
      { to: '/contas', label: 'Contas e fiado', icon: 'calc' },
    ],
  },
  {
    titulo: 'Estoque',
    itens: [
      { to: '/produtos', label: 'Produtos', icon: 'box' },
      { to: '/lotes', label: 'Lotes de compra', icon: 'truck', acao: 'lotes' },
      { to: '/compras', label: 'Lista de compras', icon: 'list' },
      { to: '/etiquetas', label: 'Etiquetas', icon: 'label', acao: 'produtos' },
      { to: '/balanca', label: 'Balança', icon: 'scale', acao: 'config' },
      { to: '/categorias', label: 'Categorias', icon: 'tag', acao: 'produtos' },
    ],
  },
  {
    titulo: 'Loja',
    itens: [
      { to: '/loja', label: 'Minha loja', icon: 'store', acao: 'loja' },
      { to: '/equipe', label: 'Equipe', icon: 'user', acao: 'loja' },
      { to: '/pagina', label: 'Página da loja', icon: 'pagina', acao: 'loja' },
      { to: '/kits', label: 'Kits e ofertas', icon: 'tag', acao: 'loja' },
      { to: '/posta-ai', label: 'Posta Aí', icon: 'sparkle', acao: 'loja' },
      { to: '/precificacao', label: 'Precificação', icon: 'calc', acao: 'custos' },
    ],
  },
  {
    titulo: 'Números e arquivos',
    itens: [
      { to: '/relatorios', label: 'Relatórios', icon: 'chart', acao: 'relatorios' },
      { to: '/pdf', label: 'Gerar PDF', icon: 'pdf', acao: 'custos' },
      { to: '/importar', label: 'Importar arquivo', icon: 'upload', acao: 'importar' },
      { to: '/excel', label: 'Salvar em Excel', icon: 'sheet', acao: 'custos' },
    ],
  },
];
/** Barra de baixo no celular: o essencial a um toque. */
const BARRA: ItemNav[] = [
  { to: '/', label: 'Início', icon: 'home', end: true },
  { to: '/vendas', label: 'PDV', icon: 'cart' },
  { to: '/pedidos', label: 'Pedidos', icon: 'sacola' },
  { to: '/produtos', label: 'Produtos', icon: 'box' },
];

/** Telas que o papel não abre (o menu já as esconde; o endereço digitado também não abre). */
function telaProibida(papel: Papel, caminho: string): boolean {
  const item = GRUPOS.flatMap((g) => g.itens).find((n) => n.to !== '/' && (caminho === n.to || caminho.startsWith(`${n.to}/`)));
  return !!item?.acao && !pode(papel, item.acao);
}

export default function Layout() {
  const { state } = useApp();
  const save = useSaveExcel();
  const backup = useSaveBackup();
  const { pathname } = useLocation();
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    window.scrollTo(0, 0);
    setMenu(false);
  }, [pathname]);
  useEffect(() => {
    if (!menu) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [menu]);
  const total = state.lista.produtos.length;
  const nuvem = useNuvem();
  const naNuvem = nuvem.fase === 'conectado';
  const papel = nuvem.papel;
  const nomeLista = !state.lista.nome || state.lista.nome === 'Minha lista de preços' ? 'Loja' : state.lista.nome;
  // com a nuvem ligada tudo se salva sozinho: o Excel sai daqui (continua em "Salvar em Excel", no menu)
  const arquivos = (
    <span className="savebox-arq">
      {!naNuvem && (
        <button type="button" className="btn btn-light" onClick={save} disabled={total === 0 && !state.sujo}>
          <Icon name="save" /> Salvar em Excel
        </button>
      )}
      {pode(papel, 'custos') && <button type="button" className="btn btn-ghost-light savebox-backup" onClick={backup} disabled={total === 0 && !state.sujo} title="Baixa um arquivo .txt com tudo o que está no sistema agora">
        <Icon name="download" /> Backup (.txt)
      </button>}
    </span>
  );
  const ominis = ehOminis(nuvem.email);
  const grupos = GRUPOS.map((g) => ({ ...g, itens: g.itens.filter((n) => !n.acao || pode(papel, n.acao)) })).filter((g) => g.itens.length);
  const proibida = telaProibida(papel, pathname);
  const { novos } = usePedidos();
  const hoje = diaLocal(new Date());
  const vencidas = (state.config.contas ?? []).filter((c) => c.tipo === 'pagar' && saldo(c) > 0 && c.vencimento <= hoje).length;

  const selo = (to: string) =>
    to === '/produtos' && total > 0 ? (
      <em className="nav-count">{total}</em>
    ) : to === '/pedidos' && novos > 0 ? (
      <em className="nav-count nav-alerta">{novos}</em>
    ) : to === '/contas' && vencidas > 0 ? (
      <em className="nav-count nav-alerta" title="Contas a pagar vencidas ou vencendo hoje">
        {vencidas}
      </em>
    ) : null;

  return (
    <div className="shell">
      <aside className="sidebar">
        <NavLink to="/" className="brand brand-orbitei" aria-label="Orbitei: início">
          <OrbiteiLogo />
        </NavLink>
        {nuvem.loja && naNuvem && (
          <div className="sidebar-loja">
            <strong>{nuvem.loja.nome}</strong>
            <button type="button" className="sidebar-trocar" onClick={nuvem.trocarLoja} title="Abrir outra loja ou cadastrar uma nova">
              <Icon name="store" size={16} /> <span>Trocar loja</span>
            </button>
          </div>
        )}
        <nav className={`nav ${menu ? 'aberto' : ''}`} aria-label="Principal" id="menu-principal">
          {grupos.map((g) => (
            <div key={g.titulo || 'inicio'} className="nav-grupo">
              {g.titulo && <span className="nav-titulo">{g.titulo}</span>}
              {g.itens.map((n) => (
                <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                  <Icon name={n.icon} />
                  <span>{n.label}</span>
                  {selo(n.to)}
                </NavLink>
              ))}
            </div>
          ))}
          {ominis && (
            <div className="nav-grupo">
              <span className="nav-titulo">Ominis</span>
              <NavLink to="/ominis" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <Icon name="columns" />
                <span>Ominis</span>
              </NavLink>
            </div>
          )}
          {/* celular: conta, nuvem e arquivos ficam no fim do menu, para o topo ocupar uma linha só */}
          {menu && (
            <div className="savebox nav-conta">
              <NuvemBox />
              {arquivos}
            </div>
          )}
        </nav>
        <div className="savebox">
          {!naNuvem && (
            <span className="savebox-name" title={nomeLista}>
              {nomeLista}
            </span>
          )}
          <NuvemBox />
          {arquivos}
        </div>
      </aside>
      <main className="main" id="conteudo">
        <Suspense fallback={<div className="page" aria-busy="true"><p className="muted">Abrindo…</p></div>}>
          {proibida ? (
            <div className="page narrow">
              <div className="card">
                <h1>Esta tela não é do seu papel</h1>
                <p>
                  Seu papel nesta loja ({papel}) não abre esta tela. Se precisar dela, peça ao dono da loja.
                </p>
                <p>
                  <NavLink to="/vendas" className="btn btn-primary">
                    Ir para Vendas (PDV)
                  </NavLink>
                </p>
              </div>
            </div>
          ) : (
            <Outlet />
          )}
        </Suspense>
      </main>
      <nav className="barra-baixo" aria-label="Atalhos">
        {BARRA.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `barra-item ${isActive && !menu ? 'active' : ''}`}>
            <Icon name={n.icon} />
            <span>{n.label}</span>
            {selo(n.to)}
          </NavLink>
        ))}
        <button type="button" className={`barra-item ${menu ? 'active' : ''}`} aria-expanded={menu} aria-controls="menu-principal" onClick={() => setMenu((m) => !m)}>
          <Icon name={menu ? 'x' : 'menu'} />
          <span>{menu ? 'Fechar' : 'Menu'}</span>
          {!menu && vencidas > 0 && <em className="nav-count nav-alerta">{vencidas}</em>}
        </button>
      </nav>
      {menu && <div className="menu-fundo" onClick={() => setMenu(false)} aria-hidden="true" />}
    </div>
  );
}
