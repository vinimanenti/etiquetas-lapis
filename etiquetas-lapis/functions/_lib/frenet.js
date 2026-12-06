// Cotação de frete na Frenet.
// Documentação: POST https://api.frenet.com.br/shipping/quote (header "token").
import { LIMITES } from './catalog.js';
import { fetchComPrazo, numeroEnv } from './http.js';

export const FRENET_URL_PADRAO = 'https://api.frenet.com.br';

// Padrões para um envelope com cartelas de adesivo (por kit).
export const PACOTE_PADRAO = { pesoKg: 0.05, alturaCm: 2, larguraCm: 16, comprimentoCm: 23 };

export class ErroFrete extends Error {}

export function pacoteDoEnv(env) {
  return {
    pesoKg: numeroEnv(env.PACOTE_PESO_KG, PACOTE_PADRAO.pesoKg),
    alturaCm: numeroEnv(env.PACOTE_ALTURA_CM, PACOTE_PADRAO.alturaCm),
    larguraCm: numeroEnv(env.PACOTE_LARGURA_CM, PACOTE_PADRAO.larguraCm),
    comprimentoCm: numeroEnv(env.PACOTE_COMPRIMENTO_CM, PACOTE_PADRAO.comprimentoCm),
  };
}

/** Monta o corpo da cotação. `quantidade` = total de kits; `subtotalCentavos` = valor dos produtos. */
export function montarCorpoCotacao(env, { cepDestino, subtotalCentavos, quantidade }) {
  const origem = String(env.ORIGEM_CEP || '').replace(/\D/g, '');
  const destino = String(cepDestino || '').replace(/\D/g, '');
  if (origem.length !== 8) throw new ErroFrete('ORIGEM_CEP não configurado.');
  if (destino.length !== 8) throw new ErroFrete('CEP de destino inválido.');
  if (!Number.isInteger(quantidade) || quantidade < 1) throw new ErroFrete('Quantidade inválida.');
  const pacote = pacoteDoEnv(env);
  return {
    SellerCEP: origem,
    RecipientCEP: destino,
    ShipmentInvoiceValue: Number((subtotalCentavos / 100).toFixed(2)),
    ShippingServiceCode: null,
    ShippingItemArray: [
      {
        Weight: pacote.pesoKg,
        Height: pacote.alturaCm,
        Width: pacote.larguraCm,
        Length: pacote.comprimentoCm,
        Quantity: quantidade,
        SKU: 'KIT-ETIQUETAS-LAPIS',
        Category: 'Papelaria',
      },
    ],
    RecipientCountry: 'BR',
  };
}

function precoEmCentavos(valor) {
  const numero = typeof valor === 'number' ? valor : Number(String(valor ?? '').replace(',', '.'));
  return Number.isFinite(numero) && numero >= 0 ? Math.round(numero * 100) : null;
}

/** Converte a resposta da Frenet em opções limpas, ordenadas da mais barata para a mais cara. */
export function interpretarCotacao(resposta) {
  // A API escreve "ShippingSevicesArray" (sem o "r") — aceitamos as duas grafias.
  const servicos = resposta?.ShippingSevicesArray || resposta?.ShippingServicesArray || [];
  const opcoes = [];
  for (const servico of Array.isArray(servicos) ? servicos : []) {
    if (!servico || servico.Error === true || servico.Error === 'true') continue;
    const preco = precoEmCentavos(servico.ShippingPrice);
    const prazo = Number.parseInt(servico.DeliveryTime, 10);
    const codigo = String(servico.ServiceCode ?? '').trim();
    if (preco === null || !Number.isFinite(prazo) || prazo < 0 || !/^[A-Za-z0-9_.-]{1,40}$/.test(codigo)) continue;
    opcoes.push({
      codigo,
      servico: String(servico.ServiceDescription || 'Entrega').slice(0, 60),
      transportadora: String(servico.Carrier || '').slice(0, 60),
      precoCentavos: preco,
      prazoTransporteDias: prazo,
      // Prazo mostrado ao cliente = transporte + dias úteis de produção.
      prazoTotalDias: prazo + LIMITES.diasProducao,
    });
  }
  return opcoes.sort((a, b) => a.precoCentavos - b.precoCentavos || a.prazoTotalDias - b.prazoTotalDias);
}

/** Consulta a Frenet. Lança ErroFrete com mensagem amigável se algo der errado. */
export async function cotarFrete(env, { cepDestino, subtotalCentavos, quantidade }) {
  if (!env.FRENET_TOKEN) throw new ErroFrete('FRENET_TOKEN não configurado.');
  const corpo = montarCorpoCotacao(env, { cepDestino, subtotalCentavos, quantidade });
  const base = (env.FRENET_API_URL || FRENET_URL_PADRAO).replace(/\/+$/, '');
  let resposta;
  try {
    resposta = await fetchComPrazo(`${base}/shipping/quote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', token: env.FRENET_TOKEN },
      body: JSON.stringify(corpo),
    }, 9000);
  } catch (falha) {
    throw new ErroFrete(`Frenet inacessível: ${falha?.message || falha}`);
  }
  if (!resposta.ok) throw new ErroFrete(`Frenet respondeu ${resposta.status}.`);
  let dados;
  try { dados = await resposta.json(); } catch { throw new ErroFrete('Resposta inválida da Frenet.'); }
  const opcoes = interpretarCotacao(dados);
  if (!opcoes.length) throw new ErroFrete('Nenhum serviço de entrega disponível para este CEP.');
  return opcoes;
}
