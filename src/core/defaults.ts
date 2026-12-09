import type { Settings, StoreInfo } from '../types';
import { newKey } from './normalize';

/** Cores do Orbitei, usadas até a loja enviar a logo dela. */
export const LOGO_COLORS = {
  primaria: '#24392C', // floresta
  destaque: '#D2702F', // laranja queimado
  fundo: '#EFEBE1', // creme
};

export function defaultStore(): StoreInfo {
  return {
    nomeFantasia: 'Minha loja',
    razaoSocial: '',
    cnpj: '',
    endereco: '',
    telefone: '',
    informacoes: '',
    logo: null,
    cores: { ...LOGO_COLORS },
  };
}

export function defaultSettings(): Settings {
  return {
    custosFixos: [],
    custosVariaveis: [],
    perdaPct: 0,
    taxas: {
      debito: 0,
      creditoVista: 0,
      parcelado: [
        { id: newKey(), parcelas: 2, taxa: 0 },
        { id: newKey(), parcelas: 3, taxa: 0 },
      ],
    },
    pagamentoBase: 'credito_vista',
    margem: { modo: 'margem', valor: 30 },
    rateio: { metodo: 'faturamento', faturamentoPrevisto: 0, quantidadePrevista: 0 },
  };
}
