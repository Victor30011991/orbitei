# Orbitei: plano das fases

Orbitei é o sistema de lojas da **Ominis**: cardápio ou catálogo, pedido no WhatsApp, Pix, caixa e estoque, com as cores da logo de cada loja e sem taxa por pedido. Nasceu da Temperei (modelo 1, que segue no repositório dela, sem mudanças) e do JottaV Burguer.

- Sistema de design: Orbitei — sistema de design (artifact no Claude), com cores, fontes (Kanit + Poppins), logo, peças e regras.
- Desenhos aprovados: página inicial, entrar e cardápio do JottaV (escuro e claro).

## O que já está neste repositório

- Base completa da Temperei: produtos, estoque, lotes, unidades, PDV, caixa, pedidos do catálogo, cupons (incluindo cupons de panfleto), "volte e ganhe", Pix com QR do banco, Posta Aí, cartão de visitas, balança e etiquetas.
- Marca Orbitei: ícones, logo padrão, nome, cores (floresta, creme, laranja) e fontes Kanit e Poppins no sistema.
- Paletas prontas de pares de cores para as lojas.
- Página inicial em `public/inicio/` (publicada em `/inicio/`).
- A nuvem (Firebase) está **desligada** até existir o projeto do Orbitei: o sistema funciona no aparelho e avisa ao tentar sincronizar.

## Fase 1 · Fundação (várias lojas)

O que já foi feito em cada fase fica em `docs/EVOLUCAO.md`.


1. Criar o projeto Firebase **orbitei** (console.firebase.google.com) e preencher as variáveis `VITE_FB_*` (`.env.example`) nos segredos do GitHub (Settings → Secrets → Actions) e no `deploy.yml`.
2. ✅ Trocar `LOJA_ID` fixo por `lojas/{idDaLoja}`: cada loja com seus dados separados.
3. ✅ Acesso por loja (`acessos/{loja}`: dono, equipe, papéis, plano). Falta a tela para o dono chamar a equipe.
4. ✅ Regras do Firestore por loja (cada um vê só a sua; a Ominis vê todas).
5. ✅ Cadastro (parte 1: nome e link com sugestão). Falta: modo e logo. Cadastro: nome da loja → link automático (`orbitei.com.br/nomedaloja`, sem acento e sem espaço, com sugestão se já existir), modo (Restaurante, Loja, Empório) e logo (o sistema recorta a sobra transparente e sugere o par de cores).
6. Domínio: registrar `orbitei.com.br` e apontar: raiz → página inicial; `/nomedaloja` → catálogo da loja; `/entrar` → painel.

## Fase 2 · Modo Restaurante (JottaV como piloto)

- Grupos de adicionais com mínimo, máximo e preço (pão, extras, molhos).
- Combos e "combine e ganhe X%".
- "Monte o seu" (batata, açaí).
- Pizza de 2 a 4 sabores, com preço pelo mais caro ou pela média (escolha da loja).
- Taxa de entrega por bairro, troco, pedido mínimo, horário com aberto/fechado automático.
- Cardápio no visual aprovado (cabeçalho com selo, destaque, categorias em círculo, carrinho no centro).
- Importar o cardápio atual do JottaV (`data/cardapio.json`).

## Fase 3 · Modo Empório

- É o que a Temperei já faz. Ajustar textos que ainda falam "para vocês dois" e da Temperei.

## Fase 4 · Modo Loja (roupas, calçados, bolsas)

- Grade tamanho × cor com estoque e preço por combinação, fotos por cor, código de barras e etiqueta por variação, troca e vale-troca.

## Fase 5 · Admin da Ominis (painel do dono do sistema)

Pedido do Victor: um painel para **organizar as redes sociais dos clientes**, no mesmo padrão visual.

- Lista de lojas: plano, situação (em dia, atrasada), último acesso, link da loja.
- Redes de cada cliente: Instagram, Facebook, WhatsApp, Google (perfil da empresa), com status de cada uma.
- Agenda de postagens por cliente, usando o Posta Aí (artes e legendas) e, depois, publicação direta (ex.: Upload-Post).
- Pendências: o que cada cliente precisa mandar (fotos, preços, logo).
- Acesso só para a equipe Ominis.

**Já existe (base):** página **Ominis** (`#/ominis`, só para quem está em `OMINIS`): todas as lojas com plano, dono, equipe e data; busca, filtro por plano, mudar plano, entrar na loja e abrir o catálogo. Lógica em `src/core/ominis.ts`.

**Rascunho de como cresce (não feito):**
1. **Redes por loja:** ao abrir uma loja no painel, uma aba "Redes" com Instagram, Facebook, WhatsApp e Google, cada uma com situação (ligada, falta acesso, desligada) e quem cuida. Dados em `ominis/{loja}/redes/{rede}`, que só a Ominis lê e grava (nunca dentro de `lojas/`, para o cliente não mexer). Senhas nunca no banco: a ligação é feita pelo serviço de publicação (OAuth).
2. **Agenda de posts:** calendário por loja e um geral (semana), com artes e legendas puxadas do Posta Aí da loja. Cada post: data, rede, arte, legenda e situação (rascunho, aprovado pelo cliente, publicado). Primeiro só lembrete; depois publicação direta pelo serviço escolhido.
3. **Pendências do cliente:** lista curta do que falta (fotos, preços, logo), com botão para mandar o pedido pelo WhatsApp.
4. **Relatório do mês:** por loja, posts publicados, seguidores e pedidos vindos de cada rede (o catálogo já marca a origem com `?o=instagram`). Um resumo para mandar ao cliente.
5. Na lista atual entram colunas novas: redes ligadas (ex.: 3 de 4) e próximo post.

## Fase 6 · Assinatura

- Planos, teste grátis, bloqueio por falta de pagamento, termos de uso e privacidade (LGPD).

## Segurança (regras fixas)

- Nunca colocar senha, chave de API ou dados de clientes no código (o repositório é público).
- O que é público no catálogo: nome, categoria, preço e foto. Nunca custo nem lucro.
- Senha sempre conferida no servidor, nunca só no navegador.

## Segurança: o que as regras do Firestore não resolvem sozinhas

As regras (firestore.rules) já valem para papéis, pedidos e cadastro de loja. O resto precisa de servidor (Cloud Function) ou de App Check:

- **Limite de envios de pedidos (F9).** Regras não contam quantos pedidos um aparelho mandou. Ligar o **App Check** (reCAPTCHA Enterprise) no Firestore para só o site do Orbitei gravar e, se precisar, passar o pedido por uma **Cloud Function** com limite por IP/telefone (ex.: 5 por 10 min). O total do pedido não é conferido nas regras (não há laço); o sistema recalcula pelos itens ao ler (`pedidoDe`). Pedidos com mais de 40 itens diferentes são recusados pelas regras (o catálogo corta em 80: baixar para 40 em `pedidoNuvem`).
- **Limite de lojas por conta (F11).** Regras não contam documentos. Fazer o cadastro por **Cloud Function** (conta as lojas do e-mail) ou a Ominis aprovar lojas novas.
- **Passar a loja para outra pessoa (F11).** Só a Ominis troca `dono` em `acessos` (as regras já deixam só ela), a pedido do dono atual e com confirmação por escrito.
- **Nome da loja (F11).** O dono pode mudar `nome` em `acessos` (até 60 letras): `renomearLoja`. Falta a tela "Minha loja" chamar ao salvar o nome.
- **Apagar loja (F10).** Antes de apagar `acessos/{loja}`, a Ominis apaga `lojas/{loja}` inteira (com subcoleções). As regras recusam cadastrar um link que ainda tenha `lojas/{loja}`, `meta/loja` ou `publico/cardapio`.
- **Loja pausada (F12).** As regras já recusam pedidos novos do catálogo. Ainda falta: o catálogo mostrar "Loja pausada", o sistema avisar o dono e bloquear a edição (ou só leitura) e a troca de plano pedir confirmação. Bloquear gravações da equipe por plano nas regras fica para a Fase 6 (assinatura), para não travar quem só atrasou.
- **Caixa vê custos.** O Firestore entrega o documento inteiro: o caixa lê `produtos` e `lotes` com custo, porque o sistema escuta essas coleções. Para esconder, mover custo para `lojas/{loja}/custos/{id}` (só dono e gerente leem). A interface usa `pode(papel, 'custos')` para não mostrar.
- **Caixa não publica.** O catálogo e a página só se atualizam quando o dono ou o gerente abre o sistema (as regras recusam o caixa em `publico/*`).
