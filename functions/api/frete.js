// POST /api/frete — cotação na Frenet. Corpo: { cep, itens: [{ variacao, quantidade }] }
// Falhas de serviços externos (Frenet, Mercado Pago) respondem 424: a Cloudflare troca respostas 502 por uma página de erro própria.
import { calcularSubtotal, totalDeKits } from '../_lib/catalog.js';
import { cotarFrete, ErroFrete } from '../_lib/frenet.js';
import { erro, json, lerJson } from '../_lib/http.js';
import { validarCEP, validarItensParaFrete, soDigitos } from '../_lib/validation.js';

export async function onRequestPost({ request, env }) {
  const corpo = await lerJson(request, 8 * 1024);
  if (!corpo) return erro('Requisição inválida.');
  if (!validarCEP(corpo.cep)) return erro('CEP inválido. Confira os 8 números.');
  const itens = validarItensParaFrete(corpo.itens);
  if (!itens) return erro('Carrinho inválido.');
  try {
    const opcoes = await cotarFrete(env, {
      cepDestino: soDigitos(corpo.cep),
      subtotalCentavos: calcularSubtotal(itens),
      quantidade: totalDeKits(itens),
    });
    return json({ opcoes });
  } catch (falha) {
    console.error('frete:', falha?.message);
    const semServico = falha instanceof ErroFrete && /Nenhum serviço/.test(falha.message);
    return erro(semServico
      ? 'Não encontramos entrega para este CEP. Confira o CEP ou fale com a gente no WhatsApp.'
      : 'Não foi possível calcular o frete agora. Confira o CEP e tente de novo em instantes.', 424);
  }
}
