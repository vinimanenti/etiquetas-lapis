// Configurações do site que o Vinicius pode trocar sem mexer no resto do código.

export const LOJA = {
  nome: 'PrintLab Escolar',
  // WhatsApp com DDI + DDD, só números (ex.: 5514999999999).
  whatsapp: '5514000000000',
  email: 'contato@printlabdtf.com.br',
  cnpj: '00.000.000/0001-00',
  razaoSocial: 'PrintLab — Garça/SP',
  cidade: 'Garça/SP',
};

// Fotos do produto. Provisórias: vêm do anúncio da Shopee.
// Para trocar, coloque os arquivos em /public/img e use caminhos como '/img/kit-branco.jpg'.
export const FOTOS = {
  principal: 'https://down-br.img.susercontent.com/file/br-11134207-820m5-muas9a4sjmdd7d',
  galeria: [
    'https://down-br.img.susercontent.com/file/br-11134207-820m5-muas9a4sjmdd7d',
    'https://down-br.img.susercontent.com/file/br-11134207-820lx-muas9a4si7sx29',
    'https://down-br.img.susercontent.com/file/br-11134207-820m2-muas9a4sgt8h78',
    'https://down-br.img.susercontent.com/file/br-11134207-820ls-muas9a4sfeo185',
    'https://down-br.img.susercontent.com/file/br-11134207-820mh-muat201vn08y1d',
    'https://down-br.img.susercontent.com/file/br-11134207-820lz-muat201vlloi3e',
    'https://down-br.img.susercontent.com/file/br-11134207-820lf-muas9a4sqn7l35',
    'https://down-br.img.susercontent.com/file/br-11134207-820lj-muat201sk1dt8d',
  ],
  // Foto de cada variação (troque quando tiver uma foto específica de cada uma).
  variacoes: {
    'vinil-branco': 'https://down-br.img.susercontent.com/file/br-11134207-820lx-muas9a4si7sx29',
    'vinil-transparente': 'https://down-br.img.susercontent.com/file/br-11134207-820m2-muas9a4sgt8h78',
    'dtf-uv-branco': 'https://down-br.img.susercontent.com/file/br-11134207-820ls-muas9a4sfeo185',
    'dtf-uv-preto': 'https://down-br.img.susercontent.com/file/br-11134207-820mh-muat201vn08y1d',
  },
};

// Prova social (números da loja na Shopee).
export const PROVA_SOCIAL = { nota: '4,8', avaliacoes: '14,8 mil', vendidos: '20 mil+' };

export const linkWhatsApp = (texto = 'Olá! Tenho uma dúvida sobre as etiquetas de lápis.') =>
  `https://wa.me/${LOJA.whatsapp}?text=${encodeURIComponent(texto)}`;
