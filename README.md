# Etiquetas para Lápis — PrintLab Escolar

Loja própria das etiquetas escolares personalizadas para lápis: **escolar.printlabdtf.com.br**.

- O cliente escolhe o modelo, a letra e até 3 nomes por kit, vê a prévia ao vivo e põe no carrinho.
- No checkout, o frete é cotado na **Frenet** pelo CEP e o pagamento é feito no **Checkout Pro do Mercado Pago** (Pix ou cartão em até 4x; boleto desativado).
- O pedido só vira "pago" depois que o servidor confere no próprio Mercado Pago.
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
  _lib/mercadopago.js    preferência (Checkout Pro) e consulta de pagamentos
  _lib/webhook.js        assinatura dos avisos do Mercado Pago
  _lib/pedidos.js        banco (D1) e status dos pedidos
  api/frete.js           POST /api/frete
  api/pedidos.js         POST /api/pedidos
  api/pedidos/[codigo]/status.js
  api/webhooks/mercadopago.js
  api/admin/*            login, lista, detalhe, exportar CSV
migrations/              tabelas do banco D1
scripts/mock-apis.mjs    Frenet e Mercado Pago simulados para testar sem chaves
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

**Sem as chaves reais**, com a Frenet e o Mercado Pago simulados:

1. No `.dev.vars`, descomente `FRENET_API_URL` e `MP_API_URL`.
2. Num terminal, rode `npm run mock`.
3. Em outro terminal, rode `npm run local`. Esse comando faz o build, cria o banco local e sobe o site em http://localhost:8788.

No checkout, o botão de pagar abre uma página que simula o Mercado Pago, com as opções de pagamento aprovado ou recusado.

**Com as credenciais de teste**: preencha `MP_ACCESS_TOKEN` (o Access Token das credenciais de teste) e `FRENET_TOKEN`, deixe as linhas `*_API_URL` comentadas e rode `npm run local`. Localmente o Mercado Pago não consegue mandar avisos para o seu PC, mas a página /obrigado confere o pagamento sozinha.

## Variáveis de ambiente

| Nome | Onde | O que é |
|---|---|---|
| `SITE_URL` | wrangler.toml | https://escolar.printlabdtf.com.br |
| `ORIGEM_CEP` | wrangler.toml | CEP de onde sai o pacote (Garça) |
| `PACOTE_PESO_KG`, `PACOTE_ALTURA_CM`, `PACOTE_LARGURA_CM`, `PACOTE_COMPRIMENTO_CM` | wrangler.toml | peso e medidas de **1 kit** embalado |
| `MP_ACCESS_TOKEN` | segredo | Access Token do Mercado Pago (de teste ou de produção, `APP_USR-…`) |
| `MP_WEBHOOK_SECRET` | segredo | assinatura secreta dos webhooks do Mercado Pago |
| `FRENET_TOKEN` | segredo | token da API da Frenet |
| `ADMIN_PASSWORD` | segredo | senha do painel /admin (8+ caracteres) |
| `SESSION_SECRET` | segredo | texto aleatório com 32+ caracteres |
| `MP_USAR_SANDBOX` | opcional | `1` usa o link de sandbox (só se suas credenciais de teste pedirem) |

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

## Mercado Pago

1. Em **mercadopago.com.br/developers → Suas integrações**, crie uma aplicação do tipo **Pagamentos on-line → Checkout Pro**.
2. Em **Credenciais**, copie o **Access Token**: primeiro o de teste, depois o de produção. Ele vai no segredo `MP_ACCESS_TOKEN`.
3. Em **Webhooks → Configurar notificações**, use:
   - **URL de produção**: `https://escolar.printlabdtf.com.br/api/webhooks/mercadopago`
   - **Eventos**: **Pagamentos**
   - Salve e copie a **assinatura secreta** para o segredo `MP_WEBHOOK_SECRET`.
4. **Parcelamento sem juros**: o site oferece até 4x, mas quem decide se tem juros é a sua conta. Para anunciar "4x sem juros", ative a oferta de parcelas sem juros nas configurações de custos da conta do Mercado Pago. Se não quiser absorver os juros, tire o "sem juros" dos textos do site.

O site também manda o endereço do webhook em cada pagamento. Mesmo sem webhook, a página /obrigado e o botão "Consultar Mercado Pago" do painel conferem o pagamento direto na API.

Antes de vender de verdade, teste o fluxo completo com as credenciais de teste e os cartões de teste do Mercado Pago. Depois troque o `MP_ACCESS_TOKEN` pelo de produção e faça um novo deploy.

## Do pedido à cartela

1. No /admin, aba **Pago**, clique em **Baixar CSV da aba Lápis**.
2. No Sticker Studio, aba Lápis, importe o CSV. Cada cartela vem com o código do pedido, que é impresso como código de barras.
3. Marque os pedidos como **em produção**. Depois de postar, informe o rastreio em **Marcar enviado**.

Pedidos com vários kits geram uma linha por cartela (`ELXXXXXXXX-1`, `-2`…).

## Segurança

- Os preços e o frete são recalculados no servidor, e o navegador nunca manda valor.
- O status de pagamento vem só da consulta à API do Mercado Pago, nunca do corpo do webhook.
- O webhook confere a assinatura secreta do Mercado Pago, o painel usa um cookie assinado (HttpOnly, Secure, SameSite=Strict), há limite de tentativas por IP e as chamadas de outra origem são bloqueadas.
- O CSV neutraliza fórmulas.
