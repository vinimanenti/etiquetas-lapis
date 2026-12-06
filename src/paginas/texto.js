// Páginas de texto simples (políticas).
import { LOJA } from '../config.js';
import { montarTopo, montarRodape } from '../lib/comum.js';
import { $$ } from '../lib/dom.js';

montarTopo();
montarRodape();
$$('[data-loja]').forEach((e) => { e.textContent = LOJA[e.dataset.loja] || ''; });
