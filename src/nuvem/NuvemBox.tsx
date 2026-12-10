import { useApp } from '../state/store';
import { Icon } from '../ui/icons';
import { useNuvem } from './NuvemProvider';
import './entrar.css';

const rotuloTrocar = (lojas: number) => (lojas > 1 ? 'Trocar loja' : 'Cadastrar outra loja');

/** Situação da nuvem e do salvamento, na barra lateral. */
export function NuvemBox() {
  const { state } = useApp();
  const n = useNuvem();
  const total = state.lista.produtos.length;

  let tom: 'clean' | 'dirty' | 'bad' = state.sujo ? 'dirty' : 'clean';
  let texto = state.sujo ? 'Alterações não salvas' : total > 0 ? 'Tudo salvo' : 'Lista vazia';
  if (n.fase === 'conectado') {
    if (!n.online) [tom, texto] = ['dirty', 'Sem internet: guardado aqui, sobe quando voltar'];
    else if (n.enviando) [tom, texto] = ['dirty', 'Enviando para a nuvem…'];
    else [tom, texto] = ['clean', 'Salvo na nuvem'];
  } else if (n.fase === 'sincronizando' || n.fase === 'carregando') [tom, texto] = ['dirty', 'Conectando à nuvem…'];
  else if (n.fase === 'escolher') [tom, texto] = ['dirty', 'Escolha qual lista vale'];
  else if (n.fase === 'erro') [tom, texto] = ['bad', n.erro];
  else if (n.fase === 'negado') [tom, texto] = ['bad', `Confirme o e-mail ${n.email} no Google e entre de novo.`];
  else if (n.fase === 'lojas' || n.fase === 'cadastro') [tom, texto] = ['dirty', 'Escolha a loja'];

  const ligado = n.fase === 'conectado' || n.fase === 'sincronizando' || n.fase === 'escolher' || n.fase === 'erro' || n.fase === 'lojas' || n.fase === 'cadastro';
  return (
    <>
      <span className={`savebox-status ${tom}`} role="status">
        <i aria-hidden="true" />
        <span>{texto}</span>
      </span>
      {n.loja && (n.fase === 'conectado' || n.fase === 'sincronizando') && (
        <span className="savebox-loja">
          <Icon name="store" size={15} /> <strong>{n.loja.nome}</strong>
          <button type="button" className="savebox-sair savebox-trocar" onClick={n.trocarLoja} title="Abrir outra loja ou cadastrar uma nova">
            {rotuloTrocar(n.lojas.length)}
          </button>
        </span>
      )}
      {n.erro && n.fase === 'desligado' && <span className="savebox-msg">{n.erro}</span>}
      {n.fase === 'erro' && (
        <button type="button" className="btn btn-light" onClick={n.tentarDeNovo}>
          <Icon name="cloud" /> Tentar de novo
        </button>
      )}
      {!ligado && (
        <button type="button" className="btn btn-light" onClick={n.entrar} disabled={n.fase === 'carregando'} title="Entre com a conta Google da loja para guardar tudo na nuvem e usar em mais de um aparelho">
          <Icon name="cloud" /> Entrar na nuvem
        </button>
      )}
      {ligado && (
        <button type="button" className="savebox-sair" onClick={n.sair} disabled={n.saindo} title="Sair da nuvem neste aparelho">
          <Icon name="logout" size={15} /> <span>{n.saindo ? 'Enviando antes de sair…' : 'Sair'}</span> <span className="savebox-email">({n.email})</span>
        </button>
      )}
    </>
  );
}

/** No menu do celular: a loja aberta, trocar/cadastrar outra e sair. Só aparece com a nuvem conectada. */
export function NuvemMenu() {
  const n = useNuvem();
  if (!n.loja || n.fase !== 'conectado') return null;
  return (
    <div className="nav-grupo nav-conta">
      <span className="nav-titulo">{n.loja.nome}</span>
      <button type="button" className="nav-item" onClick={n.trocarLoja}>
        <Icon name="store" />
        <span>{rotuloTrocar(n.lojas.length)}</span>
      </button>
      <button type="button" className="nav-item" onClick={n.sair} disabled={n.saindo}>
        <Icon name="logout" />
        <span>{n.saindo ? 'Enviando…' : 'Sair'}</span>
      </button>
    </div>
  );
}
