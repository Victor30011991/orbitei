# Orbitei

Sua loja em órbita: cardápio ou catálogo, pedido no WhatsApp, Pix, caixa e estoque num lugar só, com as cores da logo de cada loja e sem taxa por pedido. Um sistema **Ominis**.

- Painel da loja: a raiz do site.
- Página inicial (propaganda): `/inicio/`.
- Catálogo público da loja: `/cardapio/`; cartão de visitas: `/cardapio/#/loja`.

## Rodar

```
npm ci
npm run dev      # desenvolvimento
npm test         # testes
npm run build    # site em dist/
```

A sincronização na nuvem precisa do projeto Firebase do Orbitei: copie `.env.example` para `.env` e preencha. Sem isso, o sistema funciona no aparelho.

O plano das próximas fases está em [docs/PLANO.md](docs/PLANO.md).
