import { useEffect, useRef, useState } from 'react';
import type { Acesso } from '../core/lojas';
import { Button, Field, Modal } from '../ui/ui';
import './entrar.css';

const SITE = 'orbitei.com.br/';
const PLANO: Record<Acesso['plano'], string> = { teste: 'Em teste', ativo: 'Ativa', atrasado: 'Pagamento atrasado', pausado: 'Pausada' };

/** Enquanto digita: só letras minúsculas, números e hífen (o hífen fica, mesmo no fim). O acabamento vem no blur/envio. */
export function linkDigitando(v: string): string {
  return v
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 30);
}

/** Depois de entrar: escolher em qual loja trabalhar, ou cadastrar a primeira. */
export function EscolherLoja(p: {
  aberto: boolean;
  cadastro: boolean;
  lojas: Acesso[];
  email: string;
  /** nome da conta Google (pode vir vazio) */
  nome?: string;
  ominis: boolean;
  /** loja aberta agora ('' se nenhuma) */
  aberta?: string;
  abrir: (a: Acesso) => void;
  novaLoja: () => void;
  voltar?: () => void;
  /** fecha a lista e continua na loja aberta (só quando já há uma) */
  cancelar?: () => void;
  cadastrar: (nome: string, link: string) => Promise<string>;
  sugerirLink: (nome: string) => string;
  sair: () => void;
}) {
  const [nome, setNome] = useState('');
  const [link, setLink] = useState('');
  const [mexeuLink, setMexeuLink] = useState(false);
  const [erro, setErro] = useState('');
  const [tentou, setTentou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  // a lista de lojas abre com o foco na primeira loja (e não no X de fechar)
  const primeira = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (p.aberto && !p.cadastro) primeira.current?.focus();
  }, [p.aberto, p.cadastro]);

  useEffect(() => {
    if (!p.cadastro) return;
    // cada cadastro começa do zero (não reaproveita o nome e o link da loja anterior)
    setNome('');
    setLink('');
    setMexeuLink(false);
    setErro('');
    setTentou(false);
  }, [p.cadastro]);

  const mudarNome = (v: string) => {
    setNome(v);
    if (!mexeuLink) setLink(p.sugerirLink(v));
    setErro('');
  };
  const mudarLink = (v: string) => {
    setMexeuLink(true);
    setLink(linkDigitando(v));
    setErro('');
  };

  const criar = async () => {
    setTentou(true);
    if (!nome.trim()) return;
    const final = p.sugerirLink(link || nome);
    setLink(final);
    setEnviando(true);
    try {
      setErro(await p.cadastrar(nome.trim(), final));
    } catch {
      setErro('Não foi possível cadastrar agora. Confira a internet e tente de novo.');
    } finally {
      setEnviando(false);
    }
  };

  const quem = p.nome ? `${p.nome} (${p.email})` : p.email;
  const fechar = p.cancelar ?? p.sair;

  if (p.cadastro) {
    return (
      <Modal
        open={p.aberto}
        title="Cadastrar sua loja"
        onClose={p.voltar ?? p.sair}
        footer={
          <>
            <Button variant="secondary" onClick={p.voltar ?? p.sair}>
              {p.voltar ? 'Voltar' : 'Cancelar'}
            </Button>
            <Button onClick={criar} disabled={enviando}>
              {enviando ? 'Cadastrando…' : 'Cadastrar loja'}
            </Button>
          </>
        }
      >
        <p className="muted">Entrando como {quem}. Você será o dono da loja e poderá chamar sua equipe depois.</p>
        <Field label="Nome da loja" erro={tentou && !nome.trim() ? 'Escreva o nome da loja.' : null}>
          {(id) => <input id={id} value={nome} maxLength={60} autoFocus onChange={(e) => mudarNome(e.target.value)} placeholder="Ex.: JottaV Burguer" />}
        </Field>
        <Field className="campo-link" label="Link da loja" erro={erro || null} hint={<>Seus clientes vão abrir: <strong>{SITE + (link || 'sualoja')}</strong></>}>
          {(id) => <input id={id} value={link} maxLength={30} onChange={(e) => mudarLink(e.target.value)} onBlur={() => link && setLink(p.sugerirLink(link))} placeholder="sualoja" inputMode="url" autoCapitalize="none" spellCheck={false} />}
        </Field>
      </Modal>
    );
  }

  return (
    <Modal
      open={p.aberto}
      title={p.ominis ? 'Lojas do Orbitei' : 'Escolha a loja'}
      onClose={fechar}
      wide={p.ominis}
      footer={
        <>
          <Button variant="secondary" onClick={fechar}>
            {p.cancelar ? 'Cancelar' : 'Sair'}
          </Button>
          <Button variant="secondary" onClick={p.novaLoja}>
            Cadastrar outra loja
          </Button>
        </>
      }
    >
      <p className="muted">{p.ominis ? 'Você está na equipe Ominis: vê todas as lojas e entra em qualquer uma.' : `Entrando como ${quem}.`}</p>
      <ul className="lista-lojas">
        {p.lojas.map((l, i) => (
          <li key={l.id}>
            <button ref={i === 0 ? primeira : undefined} type="button" className="btn btn-light lista-lojas-item" onClick={() => p.abrir(l)} aria-current={l.id === p.aberta ? 'true' : undefined}>
              <span className="lista-lojas-nome">{l.nome}</span>
              <span className="lista-lojas-info">{SITE + l.id}</span>
              {p.ominis && <span className="lista-lojas-info">{PLANO[l.plano] ?? l.plano} · dono: {l.dono}</span>}
              {l.id === p.aberta && <span className="lista-lojas-info">Você está nesta loja</span>}
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
