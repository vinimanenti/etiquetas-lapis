# Etiquetas para Lápis — PrintLab Escolar

Loja própria das etiquetas escolares personalizadas para lápis: **escolar.printlabdtf.com.br**.

- O cliente escolhe o modelo, a letra e até 3 nomes por kit, vê a prévia ao vivo e põe no carrinho.
- No checkout, o frete é cotado na **Frenet** pelo CEP e o pagamento é feito no checkout do **Pagar.me** (Pix, cartão em até 4x sem juros ou boleto).
- O pedido só vira "pago" depois que o servidor confere no próprio Pagar.me.
- O painel **/admin** lista os pedidos e exporta o CSV que a aba **Lápis** do Sticker Studio importa (ID, Nome_1, Nome_2, Nome_3).

## Estrutura

```
index.html, checkout.html, obrigado.html, pedido.html, admin.html, privacidade.html, trocas.html
src/config.js            WhatsApp, CNPJ, e-mail e fotos (troque aqui)
src/paginas/*.js         script de cada página
src/lib/*.js             carrinho, prévia do lápis, API, cabeçalho/rodapé/gaveta
src/styles/*.css         visual
functions/               servidor (Cloudflare Pages Functions)
  _lib/catalog.js        PREÇOS e variações (única fonte de preço)
  _lib/frenet.js         cotação de frete
  _lib/pagarme.js        pedido e checkout no Pagar.me
  _lib/pedidos.js        banco (D1) e status dos pedidos
  api/frete.js           POST /api/frete
  api/pedidos.js         POST /api/pedidos
  api/pedidos/[codigo]/status.js
  api/webhooks/pagarme.js
  api/admin/*            login, lista, detalhe, exportar CSV
migrations/              tabelas do banco D1
scripts/mock-apis.mjs    Frenet e Pagar.me simulados para testar sem chaves
tests/                   testes (npm test)
```

Para mudar preço ou variação, edite só `functions/_lib/catalog.js`: o site e o servidor leem dali.

## Rodar no computador

Precisa do Node.js 20 ou mais novo.

```bash
npm install
cp .dev.vars.example .dev.vars     # no Windows: copy .dev.vars.example .dev.vars
npm test
```

**Sem as chaves reais**, com a Frenet e o Pagar.me simulados:

1. No `.dev.vars`, descomente `FRENET_API_URL` e `PAGARME_API_URL`.
2. Num terminal, rode `npm run mock`.
3. Em outro terminal, rode `npm run local`. Esse comando faz o build, cria o banco local e sobe o site em http://localhost:8788.

No checkout, o botão de pagar abre uma página que simula o Pagar.me, com as opções de pagamento aprovado ou recusado.

**Com as chaves de teste**: preencha `PAGARME_SECRET_KEY` (sk_test_…) e `FRENET_TOKEN`, deixe as linhas `*_API_URL` comentadas e rode `npm run local`.

## Variáveis de ambiente

| Nome | Onde | O que é |
|---|---|---|
| `SITE_URL` | wrangler.toml | https://escolar.printlabdtf.com.br |
| `ORIGEM_CEP` | wrangler.toml | CEP de onde sai o pacote (Garça) |
| `PACOTE_PESO_KG`, `PACOTE_ALTURA_CM`, `PACOTE_LARGURA_CM`, `PACOTE_COMPRIMENTO_CM` | wrangler.toml | peso e medidas de **1 kit** embalado |
| `PAGARME_SECRET_KEY` | segredo | chave secreta do Pagar.me (sk_test_… ou sk_…) |
| `WEBHOOK_USER`, `WEBHOOK_PASS` | segredo | usuário e senha do webhook (os mesmos cadastrados no Pagar.me) |
| `FRENET_TOKEN` | segredo | token da API da Frenet |
| `ADMIN_PASSWORD` | segredo | senha do painel /admin (8+ caracteres) |
| `SESSION_SECRET` | segredo | texto aleatório com 32+ caracteres |
| `PAGARME_FRETE_COMO_ITEM` | opcional | `1` envia o frete como item, se o Pagar.me recusar o campo shipping |

## Publicar no Cloudflare Pages

1. **Banco**: `npx wrangler login` e depois `npx wrangler d1 create etiquetas-lapis`. Copie o `database_id` que aparecer para o `wrangler.toml`.
2. **Tabelas**: `npm run db:remoto`.
3. **Projeto**: no painel da Cloudflare, vá em *Workers & Pages → Create → Pages → Connect to Git* e escolha o repositório `etiquetas-lapis`.
   - Build command: `npm run build`
   - Output: `dist`
4. **Banco no projeto**: em *Settings → Bindings*, adicione um D1 com o nome **`DB`**, apontando para `etiquetas-lapis`. Se o `wrangler.toml` já tiver o ID, a Cloudflare usa ele.
5. **Segredos**: em *Settings → Variables and Secrets*, cadastre como **Secret** os itens da tabela acima marcados como segredo.
6. **Domínio**: em *Custom domains*, adicione `escolar.printlabdtf.com.br`. Como o printlabdtf.com.br já está na Cloudflare, o DNS é criado sozinho.
7. **Deploy**: faça um novo deploy, para que as variáveis entrem.

## Webhook do Pagar.me

No painel do Pagar.me, em *Configurações → Webhooks*, crie um webhook com:

- **URL**: `https://escolar.printlabdtf.com.br/api/webhooks/pagarme`
- **Eventos**: `order.paid`, `order.payment_failed`, `order.canceled` e `charge.refunded`
- **Autenticação**: usuário e senha iguais a `WEBHOOK_USER` e `WEBHOOK_PASS`

Mesmo sem o webhook, a página /obrigado e o botão "Consultar Pagar.me" do painel conferem o pagamento direto na API. O webhook serve para o status mudar sozinho.

Antes de vender de verdade, teste o fluxo completo com a chave **sk_test_** e os cartões de teste do Pagar.me. Depois troque para a chave de produção.

## Do pedido à cartela

1. No /admin, aba **Pago**, clique em **Baixar CSV da aba Lápis**.
2. No Sticker Studio, aba Lápis, importe o CSV. Cada cartela vem com o código do pedido, que é impresso como código de barras.
3. Marque os pedidos como **em produção**. Depois de postar, informe o rastreio em **Marcar enviado**.

Pedidos com vários kits geram uma linha por cartela (`ELXXXXXXXX-1`, `-2`…).

## Segurança

- Os preços e o frete são recalculados no servidor, e o navegador nunca manda valor.
- O status de pagamento vem só da consulta à API do Pagar.me, nunca do corpo do webhook.
- O webhook usa Basic Auth, o painel usa um cookie assinado (HttpOnly, Secure, SameSite=Strict), há limite de tentativas por IP e as chamadas de outra origem são bloqueadas.
- O CSV neutraliza fórmulas.
