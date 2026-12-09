/** Loja aberta agora (o link dela, ex.: "jottav"). Fica vazio até alguém entrar e escolher a loja. */
export let LOJA_ID = '';
/** Troca a loja aberta: tudo o que for lido, gravado ou publicado depois disso é dessa loja. */
export function definirLoja(id: string) {
  LOJA_ID = id;
}
