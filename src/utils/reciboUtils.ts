import { OrdemDeServico, Recibo, ReciboOrdemVinculada, ReciboServicoItem } from '../types';

export interface GrupoServicosOS {
  chave: string;
  ordemId?: string;
  ordemNumero?: number;
  ordemData?: string;
  servicos: ReciboServicoItem[];
  subtotal: number;
}

export function formatarNumeroOS(numero: string | number): string {
  return `#${String(numero).padStart(4, '0')}`;
}

/**
 * Formata uma lista de números de O.S. em português natural:
 * 1 item  -> "#0654"
 * 2 itens -> "#0653 e #0654"
 * 3+ itens -> "#0651, #0653 e #0654"
 */
export function formatarListaNumerosOS(ordens: Array<{ numero: string | number }>): string {
  if (!ordens || ordens.length === 0) return '';
  const ordenadas = [...ordens].sort((a, b) => Number(a.numero) - Number(b.numero));
  const formatados = ordenadas.map(o => formatarNumeroOS(o.numero));
  if (formatados.length === 1) return formatados[0];
  if (formatados.length === 2) return `${formatados[0]} e ${formatados[1]}`;
  return `${formatados.slice(0, -1).join(', ')} e ${formatados[formatados.length - 1]}`;
}

/**
 * Retorna texto gramaticalmente correto no singular ou plural para o cabeçalho do recibo.
 */
export function formatarTextoReferenciaOS(
  ordens: Array<{ numero: string | number }>
): { prefixo: string; destaque: string } | null {
  if (!ordens || ordens.length === 0) return null;
  const lista = formatarListaNumerosOS(ordens);
  if (ordens.length === 1) {
    return {
      prefixo: 'referente à ',
      destaque: `Ordem de Serviço ${lista}`,
    };
  }
  return {
    prefixo: 'referente às ',
    destaque: `Ordens de Serviço ${lista}`,
  };
}

/**
 * Resolve todas as O.S. vinculadas a um recibo de forma retrocompatível:
 * 1) `recibo.ordensVinculadas` (novo campo multi-O.S.)
 * 2) `ordemId`/`ordemNumero` gravados em cada item de `recibo.servicos`
 * 3) `recibo.ordemId` legado (resolvido via catálogo de ordens)
 */
export function obterOrdensVinculadasRecibo(
  recibo: Recibo,
  ordensCatalogo: OrdemDeServico[] = []
): ReciboOrdemVinculada[] {
  const mapa = new Map<string, ReciboOrdemVinculada>();

  const adicionar = (item: ReciboOrdemVinculada) => {
    const chave = item.id || `num:${item.numero}`;
    if (!chave) return;
    const osCatalogo = ordensCatalogo.find(
      o => (item.id && o.id === item.id) || (item.numero && o.numero === item.numero)
    );
    const existente = mapa.get(chave);
    mapa.set(chave, {
      id: item.id || existente?.id || osCatalogo?.id || '',
      numero: item.numero || existente?.numero || osCatalogo?.numero || 0,
      criadoEm: item.criadoEm || existente?.criadoEm || osCatalogo?.criadoEm,
      desconto: item.desconto ?? existente?.desconto ?? osCatalogo?.desconto,
    });
  };

  if (Array.isArray(recibo.ordensVinculadas)) {
    recibo.ordensVinculadas.forEach(o => {
      if (o && (o.id || o.numero)) adicionar(o);
    });
  }

  if (Array.isArray(recibo.servicos)) {
    recibo.servicos.forEach(s => {
      if (s.ordemId || s.ordemNumero) {
        adicionar({
          id: s.ordemId || '',
          numero: s.ordemNumero || 0,
          criadoEm: s.ordemData,
        });
      }
    });
  }

  if (recibo.ordemId && mapa.size === 0) {
    const osLegada = ordensCatalogo.find(o => o.id === recibo.ordemId);
    if (osLegada) {
      adicionar({
        id: osLegada.id,
        numero: osLegada.numero,
        criadoEm: osLegada.criadoEm,
        desconto: osLegada.desconto,
      });
    }
  }

  return Array.from(mapa.values())
    .filter(o => o.numero > 0)
    .sort((a, b) => a.numero - b.numero);
}

/**
 * Verifica se um recibo (novo ou legado) referencia uma determinada O.S.
 */
export function reciboContemOrdem(recibo: Recibo, ordemId: string): boolean {
  if (!ordemId) return false;
  if (recibo.ordemId === ordemId) return true;
  if (Array.isArray(recibo.ordensVinculadas) && recibo.ordensVinculadas.some(o => o.id === ordemId)) {
    return true;
  }
  if (Array.isArray(recibo.servicos) && recibo.servicos.some(s => s.ordemId === ordemId)) {
    return true;
  }
  return false;
}

/**
 * Agrupa os serviços do recibo por O.S. quando houver 2 ou mais O.S. vinculadas.
 * Para 0 ou 1 O.S., retorna `agrupado: false` mantendo o layout simples tradicional.
 */
export function agruparServicosPorOS(
  servicos: ReciboServicoItem[],
  ordensVinculadas: ReciboOrdemVinculada[]
): { agrupado: boolean; grupos: GrupoServicosOS[] } {
  const ordemChaves = new Set<string>();
  servicos.forEach(s => {
    if (s.ordemId || s.ordemNumero) {
      ordemChaves.add(s.ordemId || `num:${s.ordemNumero}`);
    }
  });

  const deveAgrupar = ordensVinculadas.length >= 2 || ordemChaves.size >= 2;

  if (!deveAgrupar) {
    const subtotal = servicos.reduce((acc, s) => acc + (Number(s.valor) || 0), 0);
    return {
      agrupado: false,
      grupos: [
        {
          chave: 'unico',
          ordemId: ordensVinculadas[0]?.id,
          ordemNumero: ordensVinculadas[0]?.numero,
          ordemData: ordensVinculadas[0]?.criadoEm,
          servicos,
          subtotal,
        },
      ],
    };
  }

  const mapaGrupos = new Map<string, GrupoServicosOS>();

  // Inicializa grupos na ordem crescente das O.S. vinculadas
  const ordensOrdenadas = [...ordensVinculadas].sort((a, b) => a.numero - b.numero);
  ordensOrdenadas.forEach(o => {
    const chave = o.id || `num:${o.numero}`;
    mapaGrupos.set(chave, {
      chave,
      ordemId: o.id,
      ordemNumero: o.numero,
      ordemData: o.criadoEm,
      servicos: [],
      subtotal: 0,
    });
  });

  const semOrdem: ReciboServicoItem[] = [];

  servicos.forEach(s => {
    let grupo: GrupoServicosOS | undefined;
    if (s.ordemId && mapaGrupos.has(s.ordemId)) {
      grupo = mapaGrupos.get(s.ordemId);
    } else if (s.ordemNumero) {
      grupo = Array.from(mapaGrupos.values()).find(g => g.ordemNumero === s.ordemNumero);
    }

    if (grupo) {
      grupo.servicos.push(s);
      grupo.subtotal += Number(s.valor) || 0;
    } else if (s.ordemId || s.ordemNumero) {
      const chave = s.ordemId || `num:${s.ordemNumero}`;
      const novoGrupo: GrupoServicosOS = {
        chave,
        ordemId: s.ordemId,
        ordemNumero: s.ordemNumero,
        ordemData: s.ordemData,
        servicos: [s],
        subtotal: Number(s.valor) || 0,
      };
      mapaGrupos.set(chave, novoGrupo);
    } else {
      semOrdem.push(s);
    }
  });

  const grupos = Array.from(mapaGrupos.values()).filter(g => g.servicos.length > 0);

  if (semOrdem.length > 0) {
    grupos.push({
      chave: 'avulsos',
      servicos: semOrdem,
      subtotal: semOrdem.reduce((acc, s) => acc + (Number(s.valor) || 0), 0),
    });
  }

  return { agrupado: true, grupos };
}

/**
 * Calcula o valor líquido de uma O.S. (valor bruto - desconto).
 */
export function calcularValorLiquidoOS(os: OrdemDeServico): number {
  return Math.max(0, (Number(os.valor) || 0) - (Number(os.desconto) || 0));
}
