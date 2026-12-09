import { useEffect, useState } from 'react';
import type { Acesso } from '../core/lojas';
import { Button, Field, Modal } from '../ui/ui';

const SITE = 'orbitei.com.br/';
const PLANO: Record<Acesso['plano'], string> = { teste: 'Em teste', ativo: 'Ativa', atrasado: 'Pagamento atrasado', pausado: 'Pausada' };

/** Depois de entrar: escolher em qual loja trabalhar, ou cadastrar a primeira. */
export function EscolherLoja(p: {
  aberto: boolean;
  cadastro: boolean;
  lojas: Acesso[];
  email: string;
  ominis: boolean;
  abrir: (a: Acesso) => void;
  novaLoja: () => void;
  voltar?: () => void;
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

  useEffect(() => {
    if (!p.cadastro) return;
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
    setLink(p.sugerirLink(v));
    setErro('');
  };

  const criar = async () => {
    setTentou(true);
    if (!nome.trim()) return;
    setEnviando(true);
    try {
      setErro(await p.cadastrar(nome.trim(), link));
    } catch {
      setErro('Não foi possível cadastrar agora. Confira a internet e tente de novo.');
    } finally {
      setEnviando(false);
    }
  };

  if (p.cadastro) {
    return (
      <Modal
        open={p.aberto}
        title="Cadastrar sua loja"
        onClose={p.voltar ?? p.sair}
        footer={
          <>
            <Button variant="secondary" onClick={p.voltar ?? p.sair}>
              {p.voltar ? 'Voltar' : 'Sair'}
            </Button>
            <Button onClick={criar} disabled={enviando}>
              {enviando ? 'Cadastrando…' : 'Cadastrar loja'}
            </Button>
          </>
        }
      >
        <p className="muted">Entrando como {p.email}. Você será o dono da loja e poderá chamar sua equipe depois.</p>
        <Field label="Nome da loja" erro={tentou && !nome.trim() ? 'Escreva o nome da loja.' : null}>
          {(id) => <input id={id} value={nome} maxLength={60} autoFocus onChange={(e) => mudarNome(e.target.value)} placeholder="Ex.: JottaV Burguer" />}
        </Field>
        <Field label="Link da loja" erro={erro || null} hint={<>Seus clientes vão abrir: <strong>{SITE + (link || 'sualoja')}</strong></>}>
          {(id) => <input id={id} value={link} maxLength={30} onChange={(e) => mudarLink(e.target.value)} placeholder="sualoja" inputMode="url" autoCapitalize="none" spellCheck={false} />}
        </Field>
      </Modal>
    );
  }

  return (
    <Modal
      open={p.aberto}
      title={p.ominis ? 'Lojas do Orbitei' : 'Escolha a loja'}
      onClose={p.sair}
      wide={p.ominis}
      footer={
        <>
          <Button variant="secondary" onClick={p.sair}>
            Sair
          </Button>
          <Button variant="secondary" onClick={p.novaLoja}>
            Cadastrar outra loja
          </Button>
        </>
      }
    >
      {p.ominis && <p className="muted">Você está na equipe Ominis: vê todas as lojas e entra em qualquer uma.</p>}
      <ul className="lista-lojas">
        {p.lojas.map((l) => (
          <li key={l.id}>
            <button type="button" className="btn btn-light lista-lojas-item" onClick={() => p.abrir(l)}>
              <strong>{l.nome}</strong>
              <span className="muted">{SITE + l.id}</span>
              {p.ominis && <span className="muted">{PLANO[l.plano] ?? l.plano} · dono: {l.dono}</span>}
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
