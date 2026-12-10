import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { problemaEmail, problemaSenha } from '../core/errosLogin';
import type { Fase } from './NuvemProvider';
import './entrar.css';

const LOGO = `${import.meta.env.BASE_URL}inicio/img/logo-escuro.svg`;

type Modo = 'entrar' | 'criar' | 'esqueci';

/** "G" oficial do Google, nas quatro cores (as diretrizes da marca pedem o G colorido sobre fundo claro). */
function LogoGoogle() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

function Campo(p: { rotulo: string; tipo: string; valor: string; mudar: (v: string) => void; erro: string; auto: string; dica?: string; foco?: boolean; extra?: ReactNode }) {
  const id = useId();
  return (
    <div className="entrar-campo">
      <div className="entrar-campo-topo">
        <label htmlFor={id}>{p.rotulo}</label>
        {p.extra}
      </div>
      <input
        id={id}
        type={p.tipo}
        value={p.valor}
        autoComplete={p.auto}
        autoFocus={p.foco}
        onChange={(e) => p.mudar(e.target.value)}
        aria-invalid={!!p.erro}
        aria-describedby={p.erro ? `${id}-e` : p.dica ? `${id}-d` : undefined}
        spellCheck={false}
        autoCapitalize="none"
      />
      {p.erro ? (
        <span id={`${id}-e`} className="entrar-campo-erro">
          {p.erro}
        </span>
      ) : (
        p.dica && (
          <span id={`${id}-d`} className="entrar-campo-dica">
            {p.dica}
          </span>
        )
      )}
    </div>
  );
}

/**
 * Porta de entrada do sistema quando a nuvem existe e ninguém entrou.
 * Entra-se com e-mail e senha ou com a conta Google. Cadastrar a loja vem depois de entrar.
 */
export function Entrar(p: {
  fase: Fase;
  email: string;
  erro: string;
  entrar: () => void;
  tentarDeNovo: () => void;
  sair: () => void;
  entrarEmail: (email: string, senha: string) => Promise<string>;
  criarConta: (email: string, senha: string, nome: string) => Promise<string>;
  recuperar: (email: string) => Promise<string>;
  reenviar: () => Promise<string>;
  conferir: () => Promise<boolean>;
}) {
  const [modo, setModo] = useState<Modo>('entrar');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [verSenha, setVerSenha] = useState(false);
  const [tentou, setTentou] = useState(false);
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');
  const [enviando, setEnviando] = useState(false);

  const abrindo = p.fase === 'carregando' || p.fase === 'lojas' || p.fase === 'cadastro';
  const ocupado = enviando || abrindo;

  useEffect(() => {
    setErro('');
    setOk('');
    setTentou(false);
  }, [modo]);

  const eEmail = tentou ? problemaEmail(email) : '';
  const eSenha = tentou && modo !== 'esqueci' ? problemaSenha(senha, modo === 'criar') : '';

  const enviar = async (ev: FormEvent) => {
    ev.preventDefault();
    setTentou(true);
    setErro('');
    setOk('');
    if (problemaEmail(email) || (modo !== 'esqueci' && problemaSenha(senha, modo === 'criar'))) return;
    setEnviando(true);
    const msg = modo === 'entrar' ? await p.entrarEmail(email, senha) : modo === 'criar' ? await p.criarConta(email, senha, nome) : await p.recuperar(email);
    setEnviando(false);
    if (msg) return setErro(msg);
    if (modo === 'esqueci') setOk(`Se ${email.trim()} tiver conta, chega em instantes um e-mail com o link para criar a senha nova. Olhe também o spam.`);
  };

  const conferir = async () => {
    setEnviando(true);
    setErro('');
    const confirmado = await p.conferir().catch(() => false);
    setEnviando(false);
    if (!confirmado) setErro('Ainda não aparece confirmado. Abra o e-mail do Orbitei, clique no link e volte aqui.');
  };

  const reenviar = async () => {
    setEnviando(true);
    const msg = await p.reenviar();
    setEnviando(false);
    if (msg) setErro(msg);
    else setOk('Mandamos de novo. Olhe a caixa de entrada e o spam.');
  };

  const avisoGeral =
    p.fase === 'erro' ? p.erro || 'Não foi possível falar com a nuvem. Confira a internet e tente de novo.' : p.fase === 'desligado' ? p.erro : '';

  const marca = (
    <section className="entrar-marca" aria-label="Orbitei">
      <img src={LOGO} alt="Orbitei" className="entrar-logo" />
      <div className="entrar-chamada">
        <h1>Sua loja em órbita.</h1>
        <p>Catálogo, pedidos e vendas da sua loja num lugar só. Entre na sua conta ou crie a primeira em um minuto.</p>
      </div>
      <span className="entrar-assina">Um sistema Ominis</span>
    </section>
  );

  // conta criada com e-mail e senha: falta clicar no link do e-mail
  if (p.fase === 'confirmar') {
    return (
      <div className="entrar">
        {marca}
        <main className="entrar-lado">
          <div className="entrar-caixa">
            <h2>Confirme seu e-mail</h2>
            <p className="entrar-dica">
              Mandamos um link para <strong>{p.email}</strong>. Abra o e-mail, clique no link e volte aqui. Isso protege a sua loja.
            </p>
            {erro && (
              <p role="alert" className="entrar-erro">
                {erro}
              </p>
            )}
            {ok && (
              <p role="status" className="entrar-ok">
                {ok}
              </p>
            )}
            <button type="button" className="entrar-principal" onClick={conferir} disabled={ocupado} aria-busy={ocupado}>
              {enviando ? 'Conferindo…' : 'Já confirmei'}
            </button>
            <button type="button" className="entrar-secundario" onClick={reenviar} disabled={ocupado}>
              Mandar o e-mail de novo
            </button>
            <p className="entrar-criar">
              Não é você?{' '}
              <button type="button" className="entrar-link" onClick={p.sair}>
                Usar outra conta
              </button>
            </p>
          </div>
          <p className="entrar-rodape">Um sistema Ominis</p>
        </main>
      </div>
    );
  }

  const titulo = modo === 'entrar' ? 'Entrar' : modo === 'criar' ? 'Criar conta' : 'Criar senha nova';
  const dica =
    modo === 'entrar'
      ? 'Use o e-mail e a senha da sua conta, ou entre com o Google.'
      : modo === 'criar'
        ? 'Depois de criar a conta, você cadastra a sua loja.'
        : 'Escreva o e-mail da sua conta. Mandamos um link para criar a senha nova.';
  const botao = modo === 'entrar' ? 'Entrar' : modo === 'criar' ? 'Criar conta' : 'Mandar link';

  return (
    <div className="entrar">
      {marca}
      <main className="entrar-lado">
        <div className="entrar-caixa">
          <h2>{titulo}</h2>
          <p className="entrar-dica">{dica}</p>
          {(erro || avisoGeral) && (
            <p role="alert" className="entrar-erro">
              {erro || avisoGeral}
            </p>
          )}
          {ok && (
            <p role="status" className="entrar-ok">
              {ok}
            </p>
          )}
          {abrindo && !erro && (
            <p role="status" className="entrar-ok">
              Abrindo a sua loja…
            </p>
          )}
          {p.fase === 'erro' ? (
            <button type="button" className="entrar-principal" onClick={p.tentarDeNovo}>
              Tentar de novo
            </button>
          ) : (
            <form className="entrar-form" onSubmit={enviar} noValidate>
              {modo === 'criar' && <Campo rotulo="Seu nome" tipo="text" valor={nome} mudar={setNome} erro="" auto="name" foco />}
              <Campo rotulo="E-mail" tipo="email" valor={email} mudar={setEmail} erro={eEmail} auto="email" foco={modo !== 'criar'} />
              {modo !== 'esqueci' && (
                <Campo
                  rotulo="Senha"
                  tipo={verSenha ? 'text' : 'password'}
                  valor={senha}
                  mudar={setSenha}
                  erro={eSenha}
                  auto={modo === 'criar' ? 'new-password' : 'current-password'}
                  dica={modo === 'criar' ? 'Pelo menos 8 caracteres.' : undefined}
                  extra={
                    <button type="button" className="entrar-ver" onClick={() => setVerSenha((v) => !v)} aria-pressed={verSenha}>
                      {verSenha ? 'Esconder' : 'Mostrar'}
                    </button>
                  }
                />
              )}
              {modo === 'entrar' && (
                <button type="button" className="entrar-link entrar-esqueci" onClick={() => setModo('esqueci')}>
                  Esqueci a senha
                </button>
              )}
              <button type="submit" className="entrar-principal" disabled={ocupado} aria-busy={ocupado}>
                {enviando ? 'Um momento…' : botao}
              </button>
            </form>
          )}

          {modo !== 'esqueci' && p.fase !== 'erro' && (
            <>
              <div className="entrar-ou" role="separator">
                <span>ou</span>
              </div>
              <button type="button" className="entrar-google" onClick={p.entrar} disabled={ocupado}>
                <LogoGoogle />
                Continuar com o Google
              </button>
            </>
          )}

          <p className="entrar-criar">
            {modo === 'entrar' ? (
              <>
                Ainda não tem conta?{' '}
                <button type="button" className="entrar-link" onClick={() => setModo('criar')}>
                  Criar conta
                </button>
              </>
            ) : (
              <>
                {modo === 'criar' ? 'Já tem conta?' : 'Lembrou a senha?'}{' '}
                <button type="button" className="entrar-link" onClick={() => setModo('entrar')}>
                  Entrar
                </button>
              </>
            )}
          </p>
        </div>
        <p className="entrar-rodape">Um sistema Ominis</p>
      </main>
    </div>
  );
}
