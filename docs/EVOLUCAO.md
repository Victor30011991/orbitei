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

## 10/12/2026 · No ar: repositório próprio, Firebase e login completo

**O que mudou**
- Repositório próprio: `github.com/Victor30011991/orbitei`, público por enquanto, para conquistar os primeiros clientes. Depois vai para o Cloudflare com o repositório privado.
- No ar em `victor30011991.github.io/orbitei/`.
- Projeto Firebase **orbitei** na conta do Victor:
  - login com Google e com e-mail e senha;
  - banco em São Paulo;
  - regras publicadas (o Firebase aceitou, sem erro);
  - o domínio `victor30011991.github.io` autorizado.
- A configuração web do Firebase está em `.env.production`. Ela é pública por natureza; quem protege os dados são as regras.
- **Login completo** no visual Orbitei:
  - e-mail e senha;
  - "Criar conta", com nome;
  - "Esqueci a senha" (link por e-mail);
  - confirmação de e-mail obrigatória antes de abrir a loja ("Já confirmei" e "Mandar de novo");
  - botão "Continuar com o Google" no padrão oficial: fundo claro e o G colorido;
  - erros em português claro.

**Testado:** 520 testes; no navegador, com a nuvem de teste:
- criar conta, ainda não confirmada, confirmar e chegar ao cadastro da loja;
- senha errada e senha certa;
- telas de 1280px e 390px.

**Falta**
- Facebook e Apple: precisam de conta de desenvolvedor de cada um (a da Apple custa US$ 99/ano).
- Proteção contra cópia (trava da chave, App Check, licença): o Victor decidiu fazer depois.

---

## 10/12/2026 · Equipe de devs e de testes: 4 camadas e 3 rodadas de correção

**Camadas novas (4 devs em paralelo)**
- **Equipe da loja:** o dono convida pessoas por e-mail, troca o papel (gerente ou caixa) e remove. Quem não é dono só vê.
- **Painel Ominis:** todas as lojas, com busca, filtro por plano, números, mudança de plano com confirmação e "Entrar na loja". Só aparece para a Ominis.
- **Cardápio de restaurante:** visual do desenho aprovado, nos temas escuro e claro.
  - Par de cores por loja, status aberto/fechado pelo horário e cartão de fidelidade (só a parte visual).
  - No computador, barra fixa no topo.
  - Escolha em Página da loja → Estilo do catálogo.
- **Importar o JottaV:** traz 28 produtos, 7 adicionais e 12 combos.
  - Os extras do restaurante ficam guardados para a Fase 2.
  - Nenhuma senha ou chave entra.
  - Só a Ominis vê essa opção.

**Correções pedidas pelos testes (rodadas 1 a 3)**
- **Links e cardápio público:**
  - Link com duas partes não trava mais (antes o 404 entrava em laço).
  - Loja inexistente mostra "Loja não encontrada" e nunca o cardápio de outra loja.
  - Os links do sistema (`/admin`, `/ominis`…) são barrados.
  - Textos neutros: nada de tempero da Temperei em loja nova; WhatsApp sem "!!" e sem emoji.
- **Entrar e sair:**
  - Tela Entrar fiel ao desenho, só com o Google.
  - "Sair" limpa a tela. Sem internet, avisa e oferece "Sair mesmo assim", com confirmação.
  - "Trocar loja / Cadastrar outra loja" sempre à mão.
  - Renomear a loja.
- **Papéis valem de verdade:**
  - O caixa vende, cuida de pedidos e clientes, e só consulta os produtos, sem ver custo nem margem.
  - Uma mudança recusada é desfeita com aviso claro, e **nenhuma venda se perde**.
- **Regras do banco:**
  - Por papel.
  - Pedidos conferidos item a item (até 40), com data perto da hora do servidor.
  - Loja pausada não recebe pedido.
  - Link reaproveitado não herda os dados da loja antiga.
- **Visual:**
  - Cores da marca no painel e logo Orbitei no menu, com o nome da loja inteiro.
  - Cabeçalho do celular numa linha.
  - Loja sem logo mostra a inicial; seção sem fotos vira lista de texto.
  - O empório ganhou a barra no topo.
  - Preço provisório escondido na página inicial.

**Notas da equipe de testes**
| | Rodada 1 | Final |
|---|---|---|
| Funcionamento | 6 | 8,5 |
| Sistema (beleza) | 6 | 8,5 |
| Restaurante escuro / claro | 8 / 8 | 9 / 9 |
| Empório | 6 | 8 |
| Página inicial | 8,5 | 9 |
| Tela Entrar | – | 9 |

Veredito: **pronto para o JottaV** e **bonito o bastante para mostrar a um cliente**.

**Testado:** 518 testes automáticos e testes no navegador em 390px e 1280px, com a nuvem de teste.

**Falta / pendências baixas**
- Publicar `firestore.rules` no Firebase de verdade e conferir as regras de vendas do caixa no site.
- Conferir no site de verdade a tela depois de "Sair mesmo assim".
- O total do pedido ainda não é conferido com os itens e não há limite de envios (precisa de servidor; veja o PLANO).
- O caixa ainda consegue ler o custo direto no banco, mas não na tela (veja o PLANO).
- Há dois nomes: o nome no Orbitei e o nome fantasia.
- Decisões do Victor:
  - entrar com o Google continua obrigatório?
  - os títulos em CAIXA ALTA da página inicial ficam?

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
