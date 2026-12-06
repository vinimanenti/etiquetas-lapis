// POST /api/pedidos — cria o pedido e devolve o link de pagamento do Mercado Pago.
// Preços vêm do catálogo e o frete é recotado aqui: nada de valor vem do navegador.
import { calcularSubtotal, totalDeKits } from '../_lib/catalog.js';
import { cotarFrete } from '../_lib/frenet.js';
import { erro, json, lerJson, origemDoSite } from '../_lib/http.js';
import { criarPreferencia, montarPreferencia } from '../_lib/mercadopago.js';
import { gravarPedido, marcarFalhaNaCriacao, vincularPagamento } from '../_lib/pedidos.js';
import { validarPedido } from '../_lib/validation.js';

export async function onRequestPost({ request, env }) {
  if (!env.DB) return erro('Banco de dados não configurado.', 500);
  const corpo = await lerJson(request);
  const validacao = validarPedido(corpo);
  if (!validacao.ok) return erro(validacao.erros[0], 400, { erros: validacao.erros });
  const { itens, cliente, endereco, freteCodigo } = validacao.dados;

  const subtotalCentavos = calcularSubtotal(itens);
  let frete;
  try {
    const opcoes = await cotarFrete(env, { cepDestino: endereco.cep, subtotalCentavos, quantidade: totalDeKits(itens) });
    frete = opcoes.find((opcao) => opcao.codigo === freteCodigo);
  } catch (falha) {
    console.error('pedidos: frete', falha?.message);
    return erro('Não foi possível confirmar o frete agora. Tente de novo em instantes.', 424);
  }
  if (!frete) return erro('O valor do frete mudou. Escolha a entrega de novo.', 409, { refazerFrete: true });

  const totalCentavos = subtotalCentavos + frete.precoCentavos;
  const codigo = await gravarPedido(env.DB, { itens, cliente, endereco, frete, subtotalCentavos, totalCentavos });

  try {
    const preferencia = montarPreferencia(env, { codigo, itens, cliente, endereco, frete, subtotalCentavos, totalCentavos }, { origem: origemDoSite(request, env) });
    const criado = await criarPreferencia(env, preferencia);
    await vincularPagamento(env.DB, codigo, criado);
    return json({ codigo, urlCheckout: criado.urlCheckout, totalCentavos }, 201);
  } catch (falha) {
    console.error('pedidos: mercadopago', falha?.message, JSON.stringify(falha?.detalhes || '').slice(0, 800));
    await marcarFalhaNaCriacao(env.DB, codigo).catch(() => {});
    return erro('Não foi possível abrir o pagamento agora. Nenhum valor foi cobrado — tente de novo em instantes.', 424);
  }
}
