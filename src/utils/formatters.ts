import { StatusOS, StatusOrcamento, StatusExecucaoServico, StatusOperacionalOS, ServicoConfig } from '../types';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';

export function formatarMoeda(valor: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(valor);
}

export function formatarData(dataISO: string): string {
  try {
    return format(parseISO(dataISO), "dd/MM/yyyy", { locale: ptBR });
  } catch {
    return dataISO;
  }
}

export function formatarDataHora(dataISO: string): string {
  try {
    return format(parseISO(dataISO), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
  } catch {
    return dataISO;
  }
}

export function formatarCPF(cpf?: string | null): string {
  const numeros = (cpf || '').replace(/\D/g, '');
  return numeros.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
}

export function formatarCNPJ(cnpj?: string | null): string {
  const numeros = (cnpj || '').replace(/\D/g, '');
  if (numeros.length <= 11) return formatarCPF(cnpj);
  return numeros.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
}

export function formatarTelefone(tel?: string | null): string {
  const numeros = (tel || '').replace(/\D/g, '');
  if (numeros.length === 11) {
    return numeros.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3');
  }
  return numeros.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3');
}

export function formatarNumeroOS(numero: number): string {
  return `OS-${String(numero).padStart(4, '0')}`;
}

export function classeStatus(status: StatusOS): string {
  switch (status) {
    case 'Aguardando Pagamento': return 'badge-pendente';
    case 'Parcialmente Pago':    return 'bg-orange-500/20 text-orange-400 border-orange-500/30';
    case 'Gratuidade':           return 'badge-andamento';
    case 'Pago':                 return 'badge-concluido';
    default:                     return 'badge';
  }
}

export function corStatus(status: StatusOS): string {
  switch (status) {
    case 'Aguardando Pagamento': return '#eab308';
    case 'Parcialmente Pago':    return '#f97316';
    case 'Gratuidade':           return '#2d8de0';
    case 'Pago':                 return '#6DBE45';
    default:                     return '#8A8A8A';
  }
}

export function classeStatusOrcamento(status: StatusOrcamento): string {
  switch (status) {
    case 'Pendente': return 'badge-pendente';
    case 'Aprovado': return 'badge-concluido';
    case 'Recusado': return 'badge-cancelado text-red-400 bg-red-500/10 border-red-500/20';
    default:         return 'badge';
  }
}

export function corStatusOrcamento(status: StatusOrcamento): string {
  switch (status) {
    case 'Pendente': return '#eab308';
    case 'Aprovado': return '#6DBE45';
    case 'Recusado': return '#f87171';
    default:         return '#8A8A8A';
  }
}

export function classeStatusExecucao(status?: StatusExecucaoServico): string {
  switch (status) {
    case 'Não Iniciado':                  return 'bg-gray-500/20 text-gray-400 border-gray-500/30';
    case 'Iniciado — Montando Processo':   return 'bg-blue-500/20 text-blue-300 border-blue-500/30';
    case 'Aguardando Documentos':         return 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30';
    case 'Aguardando Etapa / Programado': return 'bg-amber-500/20 text-amber-300 border-amber-500/30';
    case 'Protocolado — Ag. PF':          return 'bg-purple-500/20 text-purple-300 border-purple-500/30';
    case 'Concluído':                    return 'bg-green-500/20 text-green-300 border-green-500/30';
    case 'Cancelado / Não Executado':    return 'bg-red-500/20 text-red-300 border-red-500/30';
    default:                              return 'bg-gray-500/20 text-gray-400 border-gray-500/30';
  }
}

export function iconeStatusExecucao(status?: StatusExecucaoServico): string {
  switch (status) {
    case 'Não Iniciado':                  return '⏳';
    case 'Iniciado — Montando Processo':   return '🔧';
    case 'Aguardando Documentos':         return '📄';
    case 'Aguardando Etapa / Programado': return '⏸️';
    case 'Protocolado — Ag. PF':          return '📤';
    case 'Concluído':                    return '✅';
    case 'Cancelado / Não Executado':    return '❌';
    default:                              return '⏳';
  }
}

export function parsearMoeda(valor: string): number {
  const limpo = valor.replace(/[R$\s.]/g, '').replace(',', '.');
  return parseFloat(limpo) || 0;
}

export function hoje(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Verifica se um serviço com status 'Aguardando Etapa / Programado' possui uma dataProgramada
 * que já chegou ou passou (<= hoje), devendo ser tratado como liberado para protocolo.
 * Aceita tanto o objeto do serviço quanto a string direta de dataProgramada.
 */
export function isServicoProgramadoLiberado(
  s?: { statusExecucao?: StatusExecucaoServico; dataProgramada?: string } | string | null
): boolean {
  if (!s) return false;
  if (typeof s === 'string') {
    return s <= hoje();
  }
  if (s.statusExecucao !== 'Aguardando Etapa / Programado') return false;
  if (!s.dataProgramada) return false;
  return s.dataProgramada <= hoje();
}

/**
 * Verifica se um item de serviço exige ação imediata do escritório para montar/protocolar.
 */
export function isServicoPendenteProtocolar(s: { statusExecucao?: StatusExecucaoServico; dataProgramada?: string }): boolean {
  const st = s.statusExecucao || 'Não Iniciado';
  if (st === 'Não Iniciado' || st === 'Iniciado — Montando Processo' || st === 'Aguardando Documentos') {
    return true;
  }
  if (st === 'Aguardando Etapa / Programado' && isServicoProgramadoLiberado(s)) {
    return true;
  }
  return false;
}

/**
 * Verifica se o item está retido aguardando etapa anterior da PF ou agendado para data futura (> hoje).
 */
export function isServicoEmEsperaAtiva(s: { statusExecucao?: StatusExecucaoServico; dataProgramada?: string }): boolean {
  return s.statusExecucao === 'Aguardando Etapa / Programado' && !isServicoProgramadoLiberado(s);
}

/**
 * Calcula o Status Operacional Geral da O.S. automaticamente a partir dos itens de serviço.
 */
export function obterStatusOperacionalOS(o: { servicos?: { statusExecucao?: StatusExecucaoServico; dataProgramada?: string }[] }) {
  const servicos = o.servicos || [];
  const qtdPendentesProtocolar = servicos.filter(isServicoPendenteProtocolar).length;
  const qtdProtocolados = servicos.filter(s => s.statusExecucao === 'Protocolado — Ag. PF').length;
  const qtdEmEspera = servicos.filter(isServicoEmEsperaAtiva).length;
  const qtdConcluidos = servicos.filter(s => s.statusExecucao === 'Concluído').length;
  const qtdCancelados = servicos.filter(s => s.statusExecucao === 'Cancelado / Não Executado').length;
  const temProgramadoDesperto = servicos.some(s => isServicoProgramadoLiberado(s));

  if (qtdPendentesProtocolar > 0) {
    const labelCurto = `Pendente Protocolar (${qtdPendentesProtocolar})`;
    const labelDetalhado = temProgramadoDesperto
      ? `🚨 Data Programada Atingida — ${qtdPendentesProtocolar} serviço(s) p/ protocolar`
      : `🚨 Falta Protocolar ${qtdPendentesProtocolar} serviço(s)`;
    return {
      status: 'Pendente Protocolar' as StatusOperacionalOS,
      icone: '🚨',
      labelCurto,
      rotuloCurto: labelCurto,
      labelDetalhado,
      resumo: labelDetalhado,
      classe: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
      qtdPendentesProtocolar,
      qtdProtocolados,
      qtdEmEspera,
      qtdConcluidos,
      qtdCancelados,
      temProgramadoDesperto
    };
  }

  if (qtdProtocolados > 0) {
    const labelCurto = qtdEmEspera > 0 ? `Ag. PF (${qtdProtocolados}) • +${qtdEmEspera} etapa(s)` : `Aguardando PF (${qtdProtocolados})`;
    const labelDetalhado = qtdEmEspera > 0
      ? `📤 ${qtdProtocolados} na PF • ⏸️ ${qtdEmEspera} etapa(s) aguardando liberação`
      : `📤 Todos protocolados (${qtdProtocolados} ag. PF)`;
    return {
      status: 'Aguardando PF' as StatusOperacionalOS,
      icone: '📤',
      labelCurto,
      rotuloCurto: labelCurto,
      labelDetalhado,
      resumo: labelDetalhado,
      classe: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
      qtdPendentesProtocolar,
      qtdProtocolados,
      qtdEmEspera,
      qtdConcluidos,
      qtdCancelados,
      temProgramadoDesperto
    };
  }

  if (qtdEmEspera > 0) {
    const labelCurto = `Programada / Espera (${qtdEmEspera})`;
    const labelDetalhado = `⏸️ Em Espera / Programada (${qtdEmEspera} serviço${qtdEmEspera > 1 ? 's' : ''})`;
    return {
      status: 'Em Espera / Programada' as StatusOperacionalOS,
      icone: '⏸️',
      labelCurto,
      rotuloCurto: labelCurto,
      labelDetalhado,
      resumo: labelDetalhado,
      classe: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
      qtdPendentesProtocolar,
      qtdProtocolados,
      qtdEmEspera,
      qtdConcluidos,
      qtdCancelados,
      temProgramadoDesperto
    };
  }

  const labelCurto = 'Execução Concluída';
  const labelDetalhado = '✅ Todos os serviços finalizados';
  return {
    status: 'Concluída' as StatusOperacionalOS,
    icone: '✅',
    labelCurto,
    rotuloCurto: labelCurto,
    labelDetalhado,
    resumo: labelDetalhado,
    classe: 'bg-brand-green/20 text-brand-green-light border-brand-green/40',
    qtdPendentesProtocolar,
    qtdProtocolados,
    qtdEmEspera,
    qtdConcluidos,
    qtdCancelados,
    temProgramadoDesperto
  };
}

export function calcularProgressoServicos(servicos: { statusExecucao?: StatusExecucaoServico }[]): number {
  if (!servicos || servicos.length === 0) return 0;
  
  const servicosAtivos = servicos.filter(s => s.statusExecucao !== 'Cancelado / Não Executado');
  if (servicosAtivos.length === 0) return 100;

  const pesos: Record<string, number> = {
    'Não Iniciado': 0,
    'Aguardando Etapa / Programado': 10,
    'Iniciado — Montando Processo': 25,
    'Aguardando Documentos': 50,
    'Protocolado — Ag. PF': 75,
    'Concluído': 100,
  };

  const soma = servicosAtivos.reduce((acc, s) => acc + (pesos[s.statusExecucao || 'Não Iniciado'] || 0), 0);
  return Math.round(soma / servicosAtivos.length);
}

export function obterResumoExecucao(servicos: { statusExecucao?: StatusExecucaoServico }[]) {
  if (!servicos || servicos.length === 0) return null;

  const total = servicos.length;
  const statuses = servicos.map(s => s.statusExecucao || 'Não Iniciado');
  const todosIguais = statuses.every(s => s === statuses[0]);
  const statusUnico = statuses[0] as StatusExecucaoServico;

  if (todosIguais) {
    return {
      texto: total === 1 ? statusUnico : `${total} Serviços: ${statusUnico}`,
      classe: classeStatusExecucao(statusUnico),
      icone: iconeStatusExecucao(statusUnico),
      tipo: 'unificado' as const,
      progresso: calcularProgressoServicos(servicos)
    };
  }

  const concluidos = servicos.filter(s => s.statusExecucao === 'Concluído').length;
  const cancelados = servicos.filter(s => s.statusExecucao === 'Cancelado / Não Executado').length;
  const pendentes = total - concluidos - cancelados;
  const progresso = calcularProgressoServicos(servicos);

  if (pendentes === 0 && concluidos > 0 && cancelados > 0) {
    return {
      texto: `${concluidos} Concluído${concluidos > 1 ? 's' : ''}, ${cancelados} Cancelado${cancelados > 1 ? 's' : ''}`,
      classe: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
      icone: '⚠️',
      progresso: 100,
      tipo: 'parcial' as const
    };
  }

  return {
    texto: cancelados > 0 
      ? `${concluidos}/${total - cancelados} Concluídos (${cancelados} cancelado${cancelados > 1 ? 's' : ''})`
      : `${concluidos}/${total} Concluídos`,
    progresso,
    tipo: 'misto' as const
  };
}

export function isOrdemConcluida(o: { status: StatusOS, servicos?: { statusExecucao?: StatusExecucaoServico }[] }): boolean {
  const financeiraConcluida = o.status === 'Pago' || o.status === 'Gratuidade';
  const servicos = o.servicos || [];
  if (servicos.length === 0) return financeiraConcluida;
  
  const execucaoConcluida = servicos.every((s: any) => 
    s.statusExecucao === 'Concluído' || s.statusExecucao === 'Cancelado / Não Executado'
  );
  return financeiraConcluida && execucaoConcluida;
}

export function removerAcentos(str: string): string {
  return str.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function normalizarCalibre(calibre: string | undefined | null): string {
  if (!calibre) return '';
  let c = calibre.trim().toUpperCase();
  
  c = c.replace(/\s+/g, ' ');
  
  // .17 HMR
  if (c.includes('17 HMR') || c.includes('17HMR') || c.includes('17 HORNADY') || c.includes('17HORNADY') || c.includes('17 ')) {
    return '.17 HMR';
  }
  // .22 WMR
  if (c.includes('22 WMR') || c.includes('22WMR') || c.includes('22 WINCHESTER') || c.includes('22WINCHESTER') || c.includes('22 W.M.R.')) {
    return '.22 WMR';
  }
  // .22 LR
  if (c.includes('22 LR') || c.includes('22LR') || c.includes('22 LONG RIFLE') || c.includes('22 L.R.') || c.includes('22 ') || c === '22' || c === '.22') {
    return '.22 LR';
  }
  // .357 MAG
  if (c.includes('357 MAG') || c.includes('357MAG') || c.includes('357 MAGNUM') || c.includes('357')) {
    return '.357 MAG';
  }
  // .38 TPC (deve ser verificado antes de .38 SPL para evitar conflito com '38 ')
  if (c.includes('38 TPC') || c.includes('38TPC') || c.includes('38-TPC') || c.includes('TPC')) {
    return '.38 TPC';
  }
  // .38 SPL
  if (c.includes('38 SPL') || c.includes('38SPL') || c.includes('38 SPECIAL') || c.includes('38SPECIAL') || c.includes('38 ')) {
    return '.38 SPL';
  }
  // .380 ACP
  if (c.includes('380 ACP') || c.includes('380ACP') || c.includes('380 AUTO') || c.includes('380 AUTOMATIC') || c.includes('380')) {
    return '.380 ACP';
  }
  // 9mm LUGER
  if (c.includes('9MM') || c.includes('9 MM') || c.includes('9X19') || c.includes('9 X 19') || c.includes('9X19MM') || c.includes('PARABELLUM') || c.includes('LUGER') || c === '9') {
    return '9mm LUGER';
  }
  // .40 S&W
  if (c.includes('40 S&W') || c.includes('40S&W') || c.includes('40 SW') || c.includes('40SW') || c.includes('40 ')) {
    return '.40 S&W';
  }
  // .44 MAG
  if (c.includes('44 MAG') || c.includes('44MAG') || c.includes('44 MAGNUM') || c.includes('44 ')) {
    return '.44 MAG';
  }
  // .45 ACP
  if (c.includes('45 ACP') || c.includes('45ACP') || c.includes('45 AUTO') || c.includes('45 AUTOMATIC') || c.includes('45 ')) {
    return '.45 ACP';
  }
  // .454 CASULL
  if (c.includes('454 CASULL') || c.includes('454CASULL') || c.includes('454 ')) {
    return '.454 CASULL';
  }
  // 12 GA
  if (c.includes('12 GA') || c.includes('12GA') || c.includes('12 GAUGE') || c.includes('12 ')) {
    return c.includes('.') ? '.12 GA' : '12 GA';
  }
  // 20 GA
  if (c.includes('20 GA') || c.includes('20GA') || c.includes('20 GAUGE') || c.includes('20 ')) {
    return c.includes('.') ? '.20 GA' : '20 GA';
  }
  // 28 GA
  if (c.includes('28 GA') || c.includes('28GA') || c.includes('28 GAUGE') || c.includes('28 ')) {
    return c.includes('.') ? '.28 GA' : '28 GA';
  }
  // 36 GA
  if (c.includes('36 GA') || c.includes('36GA') || c.includes('36 GAUGE') || c.includes('36 ')) {
    return c.includes('.') ? '.36 GA' : '36 GA';
  }
  // .308 WIN / 7.62 NATO
  if (c.includes('308') || c.includes('7.62') || c.includes('7.62X51') || c.includes('7.62 NATO')) {
    return '.308 WIN / 7.62 NATO';
  }
  // .223 REM / 5.56 NATO
  if (c.includes('223') || c.includes('5.56') || c.includes('5.56X45') || c.includes('5.56 NATO')) {
    return '.223 REM / 5.56 NATO';
  }
  // .30-06 SPRG
  if (c.includes('30-06') || c.includes('3006') || c.includes('30-06 SPRG')) {
    return '.30-06 SPRG';
  }

  if (/^\d/.test(c) && !c.endsWith('GA')) {
    return '.' + c;
  }
  
  return c;
}

export function normalizarModelo(modelo: string | undefined | null): string {
  if (!modelo) return '';
  let m = modelo.trim().toUpperCase();
  
  m = m.replace(/\s+/g, ' ');
  
  if (m === 'CBC 7022' || m === 'CBC7022' || m === '7022') {
    return '7022';
  }
  if (m === 'CBC 7022 WAY' || m === '7022 WAY' || m === '7022WAY') {
    return '7022 WAY';
  }
  if (m === 'CBC 8122' || m === 'CBC8122' || m === '8122') {
    return '8122';
  }
  if (m === 'CBC 7122' || m === 'CBC7122' || m === '7122' || m === '7122 M' || m === '7122M' || m === 'CBC 7122 M') {
    return '7122';
  }
  
  if (m.startsWith('GLOCK ')) {
    m = m.replace('GLOCK ', 'G');
  }
  if (m.startsWith('G-')) {
    m = 'G' + m.substring(2);
  }
  
  if (m.startsWith('TAURUS ')) {
    m = m.replace('TAURUS ', '');
  }
  
  return m;
}

export function normalizarFabricante(fabricante: string | undefined | null): string {
  if (!fabricante) return '';
  let f = fabricante.trim().toUpperCase();
  
  // Amadeo Rossi e correções de grafia / erros comuns (ex: erro de digitação "AMADEO ROSSE" ou "AMADEU ROSSI")
  if (
    f === 'AMADEO ROSSI' || 
    f === 'AMADEU ROSSI' || 
    f === 'AMADEO ROSSE' || 
    f === 'AMADEU ROSSE' || 
    f.startsWith('AMADEO ROSS') || 
    f.startsWith('AMADEU ROSS') ||
    f.includes('AMADEO ROSSI') ||
    f.includes('AMADEU ROSSI')
  ) {
    return 'AMADEO ROSSI';
  }

  if (f === 'ROSSI') {
    return 'ROSSI';
  }

  if (f === 'TAURUS' || f === 'FORJA TAURUS' || f === 'FORJAS TAURUS' || f.includes('TAURUS')) {
    return 'TAURUS';
  }
  if (f === 'IMBEL' || f.includes('IMBEL')) {
    return 'IMBEL';
  }
  if (f === 'GLOCK' || f.includes('GLOCK')) {
    return 'GLOCK';
  }
  if (f === 'CBC' || f.includes('COMPANHIA BRASILEIRA DE CARTUCHOS')) {
    return 'CBC';
  }
  if (f === 'CZ' || f.includes('CESKA') || f.includes('ČESKÁ')) {
    return 'CZ';
  }
  
  return f;
}

export function fabricantesEquivalentes(fab1?: string | null, fab2?: string | null): boolean {
  if (!fab1 || !fab2) return false;
  const f1 = normalizarFabricante(fab1);
  const f2 = normalizarFabricante(fab2);
  if (f1 === f2) return true;
  // Amadeo Rossi e Rossi compartilham o mesmo catálogo histórico de modelos e calibres (Puma, revólveres)
  const isRossi1 = f1 === 'ROSSI' || f1 === 'AMADEO ROSSI';
  const isRossi2 = f2 === 'ROSSI' || f2 === 'AMADEO ROSSI';
  return isRossi1 && isRossi2;
}

// ─── Inteligência Operacional: Combos e Etapas Sequenciais ──────────────────

const TERMOS_COMPRA_NAO_ARMA = [
  'prensa',
  'prensas',
  'recarga',
  'insumo',
  'insumos',
  'municao',
  'municoes',
  'polvora',
  'espoleta',
  'espoletas',
  'projetil',
  'projeteis',
  'estojo',
  'estojos',
  'acessorio',
  'acessorios',
  'equipamento',
  'equipamentos',
  'luneta',
  'lunetas',
  'mira',
  'miras',
  'colete',
  'coletes',
  'carregador',
  'carregadores',
  'supressor',
  'supressores',
  'matriz',
  'matrizes',
  'maquina',
  'maquinas',
  'peca',
  'pecas',
  'cano',
  'canos',
  'die',
  'dies',
];

export function ehServicoAquisicaoArma(nome: string): boolean {
  const n = removerAcentos((nome || '').toLowerCase()).trim();
  if (!n) return false;

  // Exclui autorizações de compra de itens que não são armas de fogo (ex: prensa de recarga, insumos, munição, acessórios)
  const tokens = normalizarChaveServico(n).split(' ');
  const mencionaArma = tokens.includes('arma') || tokens.includes('armas');
  const mencionaNaoArma = TERMOS_COMPRA_NAO_ARMA.some(t => tokens.includes(t));
  if (mencionaNaoArma && !mencionaArma) {
    return false;
  }

  return (
    n.includes('aquisicao de arma') ||
    n.includes('compra de arma') ||
    n.includes('autorizacao de compra') ||
    n.includes('autorizacao de aquisicao') ||
    n.includes('pedido de compra')
  );
}

export function ehServicoTransferenciaAcervo(nome: string): boolean {
  const n = removerAcentos((nome || '').toLowerCase());
  return n.includes('transferencia entre acervo') || n.includes('mudanca de acervo');
}

export function normalizarChaveServico(str: string): string {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stemChaveServico(str: string): string {
  const norm = normalizarChaveServico(str);
  if (!norm) return '';
  return norm
    .split(' ')
    .map(w => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w))
    .join(' ');
}

/**
 * Padroniza o nome de um serviço contra a lista oficial de serviços cadastrados em "Gerenciar Serviços e Taxas".
 * Resolve duplicidades de acentuação (TRANSFERENCIA vs TRANSFERÊNCIA), singular/plural (ACERVO vs ACERVOS)
 * e variações textuais comuns.
 */
export function padronizarNomeServico(
  nomeRaw: string | undefined | null,
  catalogo?: ServicoConfig[]
): string {
  if (!nomeRaw || !nomeRaw.trim()) return '';
  const raw = nomeRaw.trim();

  if (!catalogo || catalogo.length === 0) {
    return raw;
  }

  const rawLow = raw.toLowerCase();

  // 1. Match exato ou case-insensitive
  for (const s of catalogo) {
    if (s.nome && s.nome.trim().toLowerCase() === rawLow) {
      return s.nome.trim();
    }
  }

  // 2. Match normalizado (sem acentos e pontuação)
  const normRaw = normalizarChaveServico(raw);
  for (const s of catalogo) {
    if (s.nome && normalizarChaveServico(s.nome) === normRaw) {
      return s.nome.trim();
    }
  }

  // 3. Match stem (singular e plural, ex: "acervo" vs "acervos")
  const stemRaw = stemChaveServico(raw);
  for (const s of catalogo) {
    if (s.nome && stemChaveServico(s.nome) === stemRaw) {
      return s.nome.trim();
    }
  }

  // 4. Match ignorando parênteses explicativos (ex: "Transferência entre acervos (mudança de acervo)")
  const semParenRaw = stemChaveServico(raw.replace(/\(.*?\)/g, ''));
  for (const s of catalogo) {
    if (s.nome) {
      const semParenCat = stemChaveServico(s.nome.replace(/\(.*?\)/g, ''));
      if (semParenCat === semParenRaw || semParenCat === stemRaw || semParenRaw === stemChaveServico(s.nome)) {
        return s.nome.trim();
      }
    }
  }

  // 5. Se o raw começar ou terminar com a chave do catálogo
  for (const s of catalogo) {
    if (s.nome) {
      const stemCat = stemChaveServico(s.nome.replace(/\(.*?\)/g, ''));
      if (stemCat.length >= 12 && (stemRaw.startsWith(stemCat) || stemCat.startsWith(stemRaw))) {
        return s.nome.trim();
      }
    }
  }

  return raw;
}

export function buscarServicoNoCatalogo(
  catalogo: ServicoConfig[],
  termosOuPredicado: string[] | ((nomeNormalizado: string, serv: ServicoConfig) => boolean)
): ServicoConfig | undefined {
  if (Array.isArray(termosOuPredicado)) {
    const termosNorm = termosOuPredicado.map(t => removerAcentos(t.toLowerCase()).trim());
    for (const termo of termosNorm) {
      const exato = catalogo.find(s => removerAcentos(s.nome.toLowerCase()).trim() === termo);
      if (exato) return exato;
    }
    for (const termo of termosNorm) {
      const parcial = catalogo.find(s => removerAcentos(s.nome.toLowerCase()).includes(termo));
      if (parcial) return parcial;
    }
    return undefined;
  }
  return catalogo.find(s => termosOuPredicado(removerAcentos(s.nome.toLowerCase()), s));
}

export function buscarServicoAutorizacaoCompraArma(
  catalogo: ServicoConfig[]
): ServicoConfig | undefined {
  const candidatos = catalogo.filter(s => {
    const n = removerAcentos((s.nome || '').toLowerCase()).trim();
    return ehServicoAquisicaoArma(s.nome) && !n.includes('pacote');
  });

  if (candidatos.length === 0) return undefined;

  const exatos = [
    'autorizacao de compra de arma de fogo',
    'autorizacao de compra de arma',
    'autorizacao de aquisicao de arma de fogo',
    'autorizacao de aquisicao de arma',
    'autorizacao de aquisicao de arma de fogo (pedido de compra)',
    'solicitacao de autorizacao de compra de arma de fogo',
    'solicitacao de autorizacao de compra de arma',
    'solicitacao de autorizacao de compra',
    'autorizacao de compra',
    'aquisicao de arma de fogo',
    'aquisicao de arma',
    'pedido de compra de arma de fogo',
    'pedido de compra de arma',
    'pedido de compra',
  ];
  for (const termo of exatos) {
    const match = candidatos.find(
      s => removerAcentos(s.nome.toLowerCase()).trim() === termo
    );
    if (match) return match;
  }

  const comArma = candidatos.find(s => {
    const tokens = normalizarChaveServico(s.nome).split(' ');
    return tokens.includes('arma') || tokens.includes('armas');
  });
  if (comArma) return comArma;

  return candidatos[0];
}

export interface ItemComboGerado {
  nome: string;
  valorPadrao: number;
  valorFiliado: number;
  taxaPF: number;
  exigeGRU?: boolean;
  categoria: string;
  vinculaArma: boolean;
  statusInicial: StatusExecucaoServico;
  etapaOrigemNome?: string;
}

/**
 * Dado um serviço selecionado no formulário, verifica se ele dispara um combo de etapas
 * encadeadas (ex: Aquisição de Arma Nova -> 1. Autorização de Compra, 2. Solicitação de CRAF, 3. Guia de Tráfego,
 * ou etapas personalizadas configuradas no serviço).
 */
export function gerarItensComboServico(
  servicoSelecionado: ServicoConfig,
  catalogo: ServicoConfig[]
): ItemComboGerado[] {
  // 1. Se o serviço possui etapas automáticas customizadas configuradas pelo usuário
  if (servicoSelecionado.etapasAutomaticas && servicoSelecionado.etapasAutomaticas.length > 0) {
    const itens: ItemComboGerado[] = [
      {
        nome: servicoSelecionado.nome,
        valorPadrao: servicoSelecionado.valorPadrao,
        valorFiliado: servicoSelecionado.valorFiliado,
        taxaPF: servicoSelecionado.taxaPF,
        exigeGRU: servicoSelecionado.exigeGRU,
        categoria: servicoSelecionado.categoria || 'Honorário',
        vinculaArma: !!servicoSelecionado.vinculaArma,
        statusInicial: 'Não Iniciado',
      }
    ];
    let etapaAnteriorNome = servicoSelecionado.nome;
    servicoSelecionado.etapasAutomaticas.forEach((nomeEtapa) => {
      const servEtapa = buscarServicoNoCatalogo(catalogo, [nomeEtapa]);
      const normAlvo = removerAcentos(nomeEtapa.toLowerCase());
      const nomeResolvido = servEtapa ? servEtapa.nome : nomeEtapa.toUpperCase();
      itens.push({
        nome: nomeResolvido,
        valorPadrao: servEtapa ? servEtapa.valorPadrao : 150,
        valorFiliado: servEtapa ? servEtapa.valorFiliado : 100,
        taxaPF: servEtapa ? servEtapa.taxaPF : 0,
        exigeGRU: servEtapa ? servEtapa.exigeGRU : true,
        categoria: servEtapa?.categoria || 'Honorário',
        vinculaArma: servEtapa ? !!servEtapa.vinculaArma : (normAlvo.includes('craf') || normAlvo.includes('guia') || normAlvo.includes('gt')),
        statusInicial: 'Aguardando Etapa / Programado',
        etapaOrigemNome: etapaAnteriorNome,
      });
      etapaAnteriorNome = nomeResolvido;
    });
    return itens;
  }

  // 2. Regra Inteligente Nativa: Aquisição de Arma de Fogo / Autorização de Compra
  if (ehServicoAquisicaoArma(servicoSelecionado.nome)) {
    const servAutCompra = buscarServicoAutorizacaoCompraArma(catalogo);
    const servCraf =
      buscarServicoNoCatalogo(catalogo, ['solicitacao de craf', 'emissao de craf', 'apostilamento de arma']) ||
      buscarServicoNoCatalogo(
        catalogo,
        n => n.includes('craf') && !n.includes('renovacao') && !n.includes('segunda via') && !n.includes('2a via') && !n.includes('2 via')
      );
    const servGt = buscarServicoNoCatalogo(catalogo, ['guia de trafego']);

    const nome1 = ehServicoAquisicaoArma(servicoSelecionado.nome) && !removerAcentos(servicoSelecionado.nome.toLowerCase()).includes('pacote')
      ? servicoSelecionado.nome
      : (servAutCompra?.nome || 'SOLICITAÇÃO DE AUTORIZAÇÃO DE COMPRA');

    const nome2 = servCraf?.nome || 'SOLICITAÇÃO DE CRAF';
    const nome3 = servGt?.nome || 'GUIA DE TRÁFEGO';

    return [
      {
        nome: nome1,
        valorPadrao: servicoSelecionado.valorPadrao || servAutCompra?.valorPadrao || 200,
        valorFiliado: servicoSelecionado.valorFiliado || servAutCompra?.valorFiliado || 150,
        taxaPF: servicoSelecionado.taxaPF ?? servAutCompra?.taxaPF ?? 88,
        exigeGRU: servicoSelecionado.exigeGRU ?? servAutCompra?.exigeGRU ?? true,
        categoria: servicoSelecionado.categoria || servAutCompra?.categoria || 'Honorário',
        vinculaArma: false,
        statusInicial: 'Não Iniciado',
      },
      {
        nome: nome2,
        valorPadrao: servCraf?.valorPadrao ?? 200,
        valorFiliado: servCraf?.valorFiliado ?? 150,
        taxaPF: servCraf?.taxaPF ?? 0,
        exigeGRU: servCraf?.exigeGRU ?? false,
        categoria: servCraf?.categoria || 'Honorário',
        vinculaArma: true,
        statusInicial: 'Aguardando Etapa / Programado',
        etapaOrigemNome: nome1,
      },
      {
        nome: nome3,
        valorPadrao: servGt?.valorPadrao ?? 100,
        valorFiliado: servGt?.valorFiliado ?? 70,
        taxaPF: servGt?.taxaPF ?? 0,
        exigeGRU: servGt?.exigeGRU ?? false,
        categoria: servGt?.categoria || 'Honorário',
        vinculaArma: true,
        statusInicial: 'Aguardando Etapa / Programado',
        etapaOrigemNome: nome2,
      }
    ];
  }

  // Caso padrão: serviço individual
  return [
    {
      nome: servicoSelecionado.nome,
      valorPadrao: servicoSelecionado.valorPadrao,
      valorFiliado: servicoSelecionado.valorFiliado,
      taxaPF: servicoSelecionado.taxaPF,
      exigeGRU: servicoSelecionado.exigeGRU,
      categoria: servicoSelecionado.categoria || 'Honorário',
      vinculaArma: !!servicoSelecionado.vinculaArma,
      statusInicial: 'Não Iniciado',
    }
  ];
}

export function extrairDataYMD(dataIso?: string): string {
  if (!dataIso) {
    const agora = new Date();
    return `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}`;
  }
  // Evita recuo de 1 dia em fusos negativos (UTC-3) quando a entrada já é YYYY-MM-DD puro
  const limpo = dataIso.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(limpo)) {
    return limpo;
  }
  try {
    const d = new Date(limpo);
    if (isNaN(d.getTime())) return '';
    const ano = d.getFullYear();
    const mes = String(d.getMonth() + 1).padStart(2, '0');
    const dia = String(d.getDate()).padStart(2, '0');
    return `${ano}-${mes}-${dia}`;
  } catch {
    return (limpo.split('T')[0] || '');
  }
}

export function formatarParaISO(dataYMD: string): string {
  if (!dataYMD) return new Date().toISOString();
  const partes = dataYMD.split('-');
  if (partes.length === 3) {
    const ano = parseInt(partes[0], 10);
    const mes = parseInt(partes[1], 10) - 1;
    const dia = parseInt(partes[2], 10);
    return new Date(ano, mes, dia, 12, 0, 0).toISOString();
  }
  return new Date().toISOString();
}


export function formatarArmaComTipo(
  armaModelo?: string,
  armaId?: string,
  listaArmas: Array<{ id?: string; tipo?: string; modelo?: string; fabricante?: string; calibre?: string; numeroSerie?: string }> = []
): string {
  if (!armaModelo && !armaId) return '';

  const armaObj = armaId
    ? listaArmas.find(a => a.id === armaId)
    : listaArmas.find(a => {
        if (!armaModelo) return false;
        const modeloUpper = (a.modelo || '').toUpperCase();
        const serieUpper = (a.numeroSerie || '').toUpperCase();
        const alvoUpper = armaModelo.toUpperCase();
        return (modeloUpper && alvoUpper.includes(modeloUpper)) || (serieUpper && alvoUpper.includes(serieUpper));
      });

  const tipo = armaObj?.tipo?.trim();
  const textoBase = armaModelo || (armaObj ? `${armaObj.fabricante || ''} ${armaObj.modelo || ''} (${armaObj.calibre || ''})`.trim() : '');

  // Se já possui [TIPO] no textoBase, retorna direto
  if (textoBase.startsWith('[') && textoBase.includes(']')) {
    return textoBase;
  }

  if (tipo) {
    return `[${tipo.toUpperCase()}] ${textoBase}`;
  }

  return textoBase;
}

const PREPOSICOES_NOME = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);

function normalizarNomeColaborador(nome?: string | null): string {
  return (nome || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

/**
 * Compara nomes de colaboradores tolerando diferenças entre o nome do perfil Google
 * (ex.: "Hector Henrique") e o nome oficial em usuarios_autorizados (ex.: "HECTOR HENRIQUE MEIRA").
 */
export function nomesColaboradorEquivalem(nomeA?: string | null, nomeB?: string | null): boolean {
  const normA = normalizarNomeColaborador(nomeA);
  const normB = normalizarNomeColaborador(nomeB);
  if (!normA || !normB) return false;
  if (normA === normB) return true;

  const tokensA = normA.split(' ').filter(t => t && !PREPOSICOES_NOME.has(t));
  const tokensB = normB.split(' ').filter(t => t && !PREPOSICOES_NOME.has(t));
  if (tokensA.length < 2 || tokensB.length < 2) return false;

  // O primeiro nome precisa coincidir para evitar falsos positivos entre sobrenomes iguais
  if (tokensA[0] !== tokensB[0]) return false;

  const [menor, maior] = tokensA.length <= tokensB.length ? [tokensA, tokensB] : [tokensB, tokensA];
  const conjuntoMaior = new Set(maior);
  return menor.every(t => conjuntoMaior.has(t));
}
