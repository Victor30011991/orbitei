/** Mensagens do login em português de lojista. Recebe o código de erro do Firebase Auth. */
export function mensagemLogin(code: string): string {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-login-credentials':
      return 'E-mail ou senha não conferem. Confira e tente de novo, ou crie uma senha nova em "Esqueci a senha".';
    case 'auth/invalid-email':
      return 'Esse e-mail não parece certo. Confira se tem @ e o final (ex.: .com).';
    case 'auth/email-already-in-use':
      return 'Esse e-mail já tem conta. Use "Entrar" ou crie uma senha nova em "Esqueci a senha".';
    case 'auth/weak-password':
      return 'A senha precisa de pelo menos 8 caracteres.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.';
    case 'auth/network-request-failed':
      return 'Sem conexão com a internet. Confira e tente de novo.';
    case 'auth/user-disabled':
      return 'Esta conta foi desativada. Fale com o suporte do Orbitei.';
    case 'auth/account-exists-with-different-credential':
      return 'Esse e-mail já entra de outro jeito. Tente com o Google ou com e-mail e senha.';
    default:
      return 'Não foi possível entrar agora. Tente de novo em instantes.';
  }
}

/** Validação simples antes de enviar. Devolve a mensagem do campo, ou '' quando está certo. */
export const problemaEmail = (e: string) => (!e.trim() ? 'Escreva o seu e-mail.' : /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim()) ? '' : mensagemLogin('auth/invalid-email'));
export const problemaSenha = (s: string, nova = false) => (!s ? 'Escreva a sua senha.' : nova && s.length < 8 ? mensagemLogin('auth/weak-password') : '');
