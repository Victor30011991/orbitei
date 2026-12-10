import type { Fase } from './NuvemProvider';
import './entrar.css';

const LOGO = `${import.meta.env.BASE_URL}inicio/img/logo-escuro.svg`;

/**
 * Porta de entrada do sistema quando a nuvem existe e ninguém entrou.
 * O Orbitei não tem senha: entra-se só com a conta Google. Cadastrar loja vem depois de entrar.
 */
export function Entrar(p: { fase: Fase; email: string; erro: string; entrar: () => void; tentarDeNovo: () => void }) {
  const abrindo = p.fase === 'carregando' || p.fase === 'lojas' || p.fase === 'cadastro';
  const aviso =
    p.fase === 'negado'
      ? `Confirme o e-mail ${p.email} na sua conta Google e entre de novo.`
      : p.fase === 'erro'
        ? p.erro || 'Não foi possível falar com a nuvem. Confira a internet e tente de novo.'
        : p.fase === 'desligado'
          ? p.erro
          : '';

  return (
    <div className="entrar">
      <section className="entrar-marca" aria-label="Orbitei">
        <img src={LOGO} alt="Orbitei" className="entrar-logo" />
        <div className="entrar-chamada">
          <h1>Sua loja em órbita.</h1>
          <p>Entre com a conta Google. Se você já tem loja, ela abre do jeito que ficou; se é a primeira vez, você cadastra a sua.</p>
        </div>
        <span className="entrar-assina">Um sistema Ominis</span>
      </section>

      <main className="entrar-lado">
        <div className="entrar-caixa">
          <h2>Entrar</h2>
          <p className="entrar-dica">Use a conta Google da sua loja. Não precisa criar senha.</p>
          {aviso && (
            <p role="alert" className="entrar-erro">
              {aviso}
            </p>
          )}
          {abrindo && !aviso && (
            <p role="status" className="entrar-ok">
              Abrindo a sua loja…
            </p>
          )}
          {p.fase === 'erro' ? (
            <button type="button" className="entrar-google" onClick={p.tentarDeNovo}>
              Tentar de novo
            </button>
          ) : (
            <button type="button" className="entrar-google" onClick={p.entrar} disabled={abrindo} aria-busy={abrindo}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                <path d="M20 12.2c0-.6-.1-1.2-.2-1.7H12v3.3h4.5a4 4 0 0 1-1.7 2.6" />
                <path d="M12 20a8 8 0 1 1 5.4-13.9" />
              </svg>
              Entrar com Google
            </button>
          )}
          <p className="entrar-criar">
            Ainda não tem loja?{' '}
            <button type="button" className="entrar-link" onClick={p.entrar} disabled={abrindo}>
              Criar minha loja
            </button>
          </p>
          <p className="entrar-nota">Depois de entrar, você escolhe a loja ou cadastra a primeira.</p>
        </div>
        <p className="entrar-rodape">Um sistema Ominis</p>
      </main>
    </div>
  );
}
