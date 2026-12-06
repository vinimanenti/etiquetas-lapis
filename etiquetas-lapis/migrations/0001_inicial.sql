-- Esquema inicial da loja de etiquetas para lápis (Cloudflare D1 / SQLite).

CREATE TABLE IF NOT EXISTS pedidos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo TEXT NOT NULL UNIQUE,               -- ex.: EL7K2M9QXA (também vai no Code 128 da cartela)
  -- aguardando_pagamento | pago | em_producao | enviado | pagamento_falhou | cancelado | reembolsado
  status TEXT NOT NULL DEFAULT 'aguardando_pagamento',
  -- situação apurada no Mercado Pago: pending | paid | failed | canceled | refunded | divergente
  pagamento_status TEXT NOT NULL DEFAULT 'pending',
  pagamento_metodo TEXT,

  cliente_nome TEXT NOT NULL,
  cliente_email TEXT NOT NULL,
  cliente_cpf TEXT NOT NULL,
  cliente_telefone TEXT NOT NULL,

  cep TEXT NOT NULL,
  logradouro TEXT NOT NULL,
  numero TEXT NOT NULL,
  complemento TEXT NOT NULL DEFAULT '',
  bairro TEXT NOT NULL,
  cidade TEXT NOT NULL,
  uf TEXT NOT NULL,

  frete_codigo TEXT NOT NULL,
  frete_servico TEXT NOT NULL,
  frete_transportadora TEXT NOT NULL DEFAULT '',
  frete_centavos INTEGER NOT NULL,
  frete_prazo_dias INTEGER NOT NULL,         -- transporte + produção

  subtotal_centavos INTEGER NOT NULL,
  total_centavos INTEGER NOT NULL,

  pagamento_ref TEXT,                        -- id da preferência do Checkout Pro (Mercado Pago)
  checkout_url TEXT,                         -- link de pagamento do Mercado Pago
  rastreio TEXT,

  criado_em TEXT NOT NULL,
  atualizado_em TEXT NOT NULL,
  verificado_em TEXT,                        -- última reconsulta ao Mercado Pago
  pago_em TEXT,
  producao_em TEXT,
  enviado_em TEXT
);

CREATE INDEX IF NOT EXISTS idx_pedidos_status ON pedidos (status, criado_em);

-- Um registro por linha do carrinho (um kit com sua variação, fonte e nomes).
CREATE TABLE IF NOT EXISTS pedido_kits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pedido_id INTEGER NOT NULL REFERENCES pedidos (id) ON DELETE CASCADE,
  posicao INTEGER NOT NULL,
  variacao TEXT NOT NULL,
  variacao_nome TEXT NOT NULL,
  fonte TEXT NOT NULL,
  nome_1 TEXT NOT NULL,
  nome_2 TEXT NOT NULL DEFAULT '',
  nome_3 TEXT NOT NULL DEFAULT '',
  quantidade INTEGER NOT NULL DEFAULT 1,
  preco_centavos INTEGER NOT NULL            -- preço unitário no momento da compra
);

CREATE INDEX IF NOT EXISTS idx_kits_pedido ON pedido_kits (pedido_id, posicao);

-- Contadores do rate limit por IP (janela fixa).
CREATE TABLE IF NOT EXISTS limites (
  chave TEXT NOT NULL,
  janela INTEGER NOT NULL,
  contagem INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (chave, janela)
);
