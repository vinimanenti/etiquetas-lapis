// Todas as rotas /api/admin/* exigem sessão válida, menos o login.
import { erro } from '../../_lib/http.js';
import { sessaoValida } from '../../_lib/sessao.js';

export async function onRequest({ request, env, next }) {
  const caminho = new URL(request.url).pathname;
  if (caminho === '/api/admin/login') return next();
  if (!(await sessaoValida(request, env))) return erro('Faça login para continuar.', 401);
  return next();
}
