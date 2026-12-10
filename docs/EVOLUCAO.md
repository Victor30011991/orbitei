# Orbitei: diário de evolução

Tudo o que já foi feito, do mais novo para o mais antigo. Cada entrada diz o que mudou, o que foi testado e o que falta.
O plano completo das fases está em `docs/PLANO.md`.

## Mapa do sistema

```
Admin Ominis  (equipe Ominis: vê e entra em todas as lojas, planos, redes sociais)
   │
Orbitei  (o sistema)
   ├── Temperei   orbitei.com.br/temperei   cardápio + painel
   ├── JottaV     orbitei.com.br/jottav     cardápio + painel
   └── próximas   orbitei.com.br/sualoja    cardápio + painel
   │
Banco de dados (Firebase): cada loja separada
```

Papéis, no modelo da Shopify e da Nuvemshop:
- **Ominis**: dona do sistema. Vê todas as lojas e entra em qualquer uma.
- **Dono da loja**: quem cadastrou. Cuida da equipe da loja.
- **Gerente e caixa**: equipe da loja (a tela para convidar ainda vai ser feita).

---

## 09/12/2026 · Fase 1: equipe da loja

- Página **Equipe** (menu Loja → Equipe): loja aberta (nome, link, plano, seu papel) e as pessoas com papel (dono, gerente, caixa).
- Só o dono (e a Ominis) convida por e-mail, troca o papel e remove. O dono não sai nem muda o próprio papel. Até 30 pessoas. Remover pede confirmação com o nome da pessoa.
- Quem não é dono vê a equipe só para leitura.
- Regras: o dono só muda `equipe` e `papeis`; continua na equipe e é o único "dono"; cada pessoa tem um papel; sem e-mail repetido.
- Os papéis ainda não limitam telas: todos da equipe veem tudo da loja.

**Testado**: 11 testes novos (`tests/equipe.test.ts`); no navegador (nuvem de teste), convite de outro@gmail.com como caixa, que entra direto na loja e vê a equipe só para leitura.

---

## 09/12/2026 · Fase 1, parte 1: várias lojas no mesmo sistema

**O que mudou**
- Cada loja tem um link próprio, que também é o "endereço" dela no banco: `lojas/{link}`.
- Nova coleção `acessos/{link}` com o nome da loja, o dono, a equipe, os papéis e o plano (começa em teste).
- Ao entrar com o Google:
  - quem ainda não tem loja vê **Cadastrar sua loja** (nome e link, com o link sugerido sozinho e a prévia `orbitei.com.br/...`);
  - quem tem uma loja entra direto;
  - quem tem várias, ou é da Ominis, escolhe numa lista.
- Na barra lateral aparece a loja aberta, com o botão **Trocar**.
- Se o link já existe, o sistema recusa e sugere outros (`jottav-oficial`, `jottav2`…).
- O aparelho lembra a última loja. Ao trocar de loja, a tela passa a mostrar só os dados da loja nova, sem misturar.
- Os pedidos e o catálogo público agora ficam dentro de cada loja: `lojas/{link}/pedidos` e `lojas/{link}/publico`.
- O catálogo e a página da loja leem a loja pelo link (`/cardapio/?loja=jottav`). O endereço curto `orbitei.com.br/jottav` funciona pelo `404.html`, que leva para o catálogo da loja. `orbitei.com.br/jottav/loja` abre a página da bio.
- Os links e QR codes gerados pelo sistema (Posta Aí, panfleto, cartão) já levam a loja junto.
- **O catálogo não lê mais o banco da Temperei.** O endereço do banco vem do build (`dist/nuvem.js`, gerado com as variáveis `VITE_FB_*`).
- Regras novas do Firestore (`firestore.rules`):
  - cada loja só enxerga a sua parte;
  - a Ominis vê todas;
  - ninguém cadastra um link que já existe nem os endereços do sistema (`admin`, `cardapio`, `entrar`…);
  - o cliente só cria pedido numa loja que existe.
- A publicação no GitHub passa as variáveis do Firebase para o build (`deploy.yml`).

**Testado**
- 412 testes automáticos passando (6 novos sobre lojas, links e caminhos no banco).
- No navegador, com a nuvem de teste:
  - cadastro da loja (link sugerido `jottav-burguer`, salvo na nuvem);
  - link repetido recusado com sugestões;
  - a Ominis vê a lista com todas as lojas e entra na escolhida.

**Falta para ligar de verdade**
1. Criar o projeto Firebase **orbitei**: login Google ligado e banco Firestore criado.
2. Colar `firestore.rules` no Firebase e publicar.
3. Pôr as 6 variáveis `VITE_FB_*` nos segredos do repositório.
4. Repositório `orbitei` no GitHub do Victor, com o Pages ligado.

**Próximos passos da Fase 1**
- Tela para o dono chamar a equipe (e-mail e papel).
- Painel Ominis: lista de lojas com plano, situação e botão "entrar".
- Domínio `orbitei.com.br`.

---

## 09/12/2026 · Começo do Orbitei

- Base: cópia da Temperei (modelo 1, que continua no repositório dela, sem mudanças).
- Marca Orbitei: nome, logo (planeta com anel no lugar do "o"), cores floresta, creme e laranja, fontes Kanit e Poppins.
- Página inicial em `/inicio/`.
- Firebase separado: o Orbitei não usa o projeto da Temperei.
- Sistema de design e desenhos (página inicial, entrar, cardápio do JottaV no escuro e no claro) feitos no Claude.
- JottaV (no GitHub da Samara): correção de segurança do painel mesclada (PR #7). O painel só salva com senha e só nas pastas do cardápio.
