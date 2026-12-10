# Importar do JottaV (Fase 2)

Código: `src/import/jottav.ts` (puro). Tela: Importar → "Importar do JottaV (arquivo cardapio.json)". Testes: `tests/jottav.test.ts`.

## Mapa campo a campo

| JottaV | Orbitei |
|---|---|
| `cardapio[].nome` | `Product.categoria` e `lista.categorias` (na ordem do arquivo) |
| `itens[].nome` | `Product.nome` |
| `itens[].preco` (reais) | `Product.venda` (centavos); `custo` = null; `unidade` = `un` |
| `itens[].descricao` | `Product.ingredientes` (aparece no catálogo) |
| `itens[].ordem` | ordem dentro da categoria |
| `itens[].ativo:false` / `disponivel:false` | `vitrine.ocultos` |
| `itens[].imagem` | `restaurante.fotos` (URL; relativa → `https://jottavburguer.pages.dev/imagens/...`, `relativa: true`) |
| `itens[].destaque`, `badge` | `restaurante.destaques` |
| `itens[].grupos`, `remover`, `usa_adicionais` | `restaurante.opcoes` |
| seção `adicionais-extras` | `restaurante.adicionais` (não vira produto) |
| seção de combos | produto normal + `restaurante.combos` (partes lidas da descrição) |
| `config.batata` | `restaurante.monteSeu` (base = "Batata Frita") |
| `config.combo` / `combo_desconto` | `restaurante.combine` |
| `config.promocao` | `restaurante.promocao` |
| `negocio.nome` | `nomeFantasia` (só se vazio / "Minha loja") |
| `negocio.cidade`, `estado` | `endereco` (só se vazio) |
| `negocio.slogan`, `whatsapp`, `instagram` | `vitrine.slogan`, `whatsapp`, `instagram` (só se vazios) |
| `negocio.logo` | `restaurante.logo` (URL) |
| `pagamento[]` | `vitrine.pagamentos` |
| `landing.botoes` | `vitrine.botoes` (sem os links antigos) |
| `funcionamento.dias` (1º turno) | `vitrine.horarios`; completo em `restaurante.funcionamento` |
| `entrega` (entrega, retirada, taxa fixa, grátis acima, pedido mínimo) | `vitrine.entrega` |
| `entrega.bairros`, `modo_taxa`, `bairro_nao_listado`, `aviso_taxa` | `restaurante.bairros`, `restaurante.entrega` |
| `whatsapp_msg` | `restaurante.mensagem` |
| `admin` (senha, hash), `github`, tokens | **nunca lidos** |

Os extras ficam em `config.restaurante` (tipo `ExtrasRestaurante` em `src/types.ts`) e sobrevivem ao backup.
Aplicar não sobrescreve: produto com mesmo nome e categoria fica como está. "Desfazer" tira só os produtos.

## O que o arquivo real tem (dez/2026)

28 produtos, 4 categorias, 1 oculto, 7 adicionais, 12 combos, 24 fotos. O `config.json` atual **não tem** horário, entrega, bairros nem pedido mínimo (o site mostra sempre aberto e taxa a combinar): isso precisa ser cadastrado no Orbitei.

## Falta para a Fase 2

- Catálogo usar `restaurante`: adicionais, grupos, retirar ingrediente, combos, combine e ganhe, monte o seu, promoção do dia, destaques.
- Taxa por bairro (hoje cai em "a combinar"), 2º turno, pausa manual, pedido mínimo também na retirada.
- Fotos: o catálogo só aceita foto embutida (data URL). Baixar e reduzir as URLs, ou reenviar à mão.
- Tela para editar os extras; levar `restaurante` também no Excel exportado.
