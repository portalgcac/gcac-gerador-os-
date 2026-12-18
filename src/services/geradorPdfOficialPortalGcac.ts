import jsPDF from 'jspdf';
import { supabase } from '../db/supabase';
import { STATUS_EXECUCAO_SERVICO, StatusExecucaoServico } from '../types';
import { obterStatusOperacionalOS } from '../utils/formatters';

export const EMPRESA_GCAC_ID = '00000000-0000-0000-0000-000000000001';

// ── TIPOS DOS DADOS COLETADOS (100% ANONIMIZADOS — LGPD) ─────────────────────

export interface ItemContagem {
  rotulo: string;
  quantidade: number;
}

export interface DadosEstatisticosOficiaisPortal {
  dataEmissaoISO: string;
  dataEmissaoFormatada: string;
  horaEmissaoFormatada: string;
  hashAutenticidade: string;

  escritorio: {
    // Ordens de Serviço (O.S.)
    totalOsRegistradas: number;
    totalOsNativas: number;
    totalOsMigradas: number;
    totalOsAbertas: number; // Pendente Protocolar + Aguardando PF + Em Espera
    osPendentesProtocolar: number;
    osEmAndamentoAguardandoPf: number;
    osEmEsperaProgramadas: number;
    osConcluidas: number;
    osUltimos30Dias: number;
    osUltimos90Dias: number;
    primeiraOsData: string | null;
    ultimaOsData: string | null;

    // Serviços / Processos individuais (itens das O.S.)
    totalServicosProcessos: number;
    servicosPorStatus: Record<StatusExecucaoServico, number>;
    topServicos: ItemContagem[];
    canaisAtendimento: ItemContagem[];

    // Base de Clientes & Documentação Sensível (somente contagens)
    totalClientesCadastrados: number;
    clientesComCr: number;
    clientesComCrIbama: number;
    clientesComEnderecoRegistrado: number;
    clientesFiliadosProTiro: number;
    clientesOutrosClubes: number;

    // Acervo Bélico & Documentos Controlados (sem nº de série / SIGMA)
    totalArmasCadastradas: number;
    armasComCrafMonitorado: number;
    armasPorAcervo: ItemContagem[];
    armasPorTipo: ItemContagem[];
    totalGuiasTrafego: number;
    totalAutorizacoesManejo: number;
    manejoAtivos: number;

    // Demais Movimentações Operacionais
    totalAgendamentosLaudos: number;
    agendamentosPsicologico: number;
    agendamentosTiro: number;
    totalOrcamentos: number;
    totalRecibos: number;
  };

  plataformaSaas: {
    totalEmpresasB2B: number;
    totalProfissionaisCredenciados: number;
    totalContasCacIndividuais: number;
    totalUsuariosAutorizados: number;
    totalClientesGlobal: number;
    totalArmasGlobal: number;
    totalGtsGlobal: number;
    totalManejosGlobal: number;
    totalOsGlobal: number;
  };
}

// ── HELPERS DE CONSULTA PAGINADA & UTILITÁRIOS ───────────────────────────────

async function buscarTodosPaginado<T = any>(
  tabela: string,
  colunas: string,
  filtro?: (q: any) => any
): Promise<T[]> {
  const tamanhoPagina = 1000;
  let inicio = 0;
  const acumulado: T[] = [];

  while (true) {
    let query = supabase
      .from(tabela)
      .select(colunas)
      .range(inicio, inicio + tamanhoPagina - 1);

    if (filtro) {
      query = filtro(query);
    }

    const { data, error } = await query;
    if (error) {
      console.warn(`[DocOficial] Aviso ao consultar ${tabela}:`, error.message);
      break;
    }

    const lote = (data || []) as T[];
    acumulado.push(...lote);

    if (lote.length < tamanhoPagina) break;
    inicio += tamanhoPagina;
  }

  return acumulado;
}

async function contarTabela(
  tabela: string,
  filtro?: (q: any) => any
): Promise<number> {
  try {
    let query = supabase.from(tabela).select('*', { count: 'exact', head: true });
    if (filtro) query = filtro(query);
    const { count, error } = await query;
    if (error) {
      console.warn(`[DocOficial] Aviso ao contar ${tabela}:`, error.message);
      return 0;
    }
    return count || 0;
  } catch {
    return 0;
  }
}

async function gerarHashSha256(texto: string): Promise<string> {
  try {
    const encoder = new TextEncoder();
    const data = encoder.encode(texto);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  } catch {
    // Fallback determinístico caso SubtleCrypto não esteja disponível
    let h = 2166136261;
    for (let i = 0; i < texto.length; i++) {
      h ^= texto.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return `GCAC-${(h >>> 0).toString(16).toUpperCase().padStart(8, '0')}`;
  }
}

function normalizarTipoArmaRotulo(tipo?: string | null): string {
  const limpo = (tipo || '').trim();
  if (!limpo) return 'Não especificado';
  const upper = limpo.toUpperCase();
  if (upper.includes('PISTOLA')) return 'Pistola';
  if (upper.includes('REV') || upper.includes('REVOLVER')) return 'Revólver';
  if (upper.includes('ESPINGARDA')) return 'Espingarda';
  if (upper.includes('CARABINA')) return 'Carabina';
  if (upper.includes('FUZIL') || upper.includes('RIFLE')) return 'Fuzil / Rifle';
  return limpo.charAt(0).toUpperCase() + limpo.slice(1).toLowerCase();
}

function normalizarAcervoRotulo(acervo?: string | null): string {
  const limpo = (acervo || '').trim();
  if (!limpo) return 'Não classificado';
  const lower = limpo.toLowerCase();
  if (lower.includes('tiro')) return 'Tiro Desportivo';
  if (lower.includes('caç') || lower.includes('cac')) return 'Caça';
  if (lower.includes('cole')) return 'Coleção';
  return limpo;
}

function formatarNumeroInt(n: number): string {
  return new Intl.NumberFormat('pt-BR').format(n || 0);
}

function formatarPercentual(parte: number, total: number): string {
  if (!total || total <= 0) return '0,0%';
  return `${((parte / total) * 100).toFixed(1).replace('.', ',')}%`;
}

function formatarDataBR(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('pt-BR');
}

function formatarDataPorExtenso(date: Date): string {
  const meses = [
    'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
  ];
  return `${date.getDate()} de ${meses[date.getMonth()]} de ${date.getFullYear()}`;
}

async function blobParaBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function carregarImagemPublic(caminhos: string[]): Promise<string | null> {
  for (const url of caminhos) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        const blob = await res.blob();
        return await blobParaBase64(blob);
      }
    } catch {
      // tenta próximo caminho
    }
  }
  return null;
}

// ── 1. COLETOR EM TEMPO REAL (ZERO DADOS PESSOAIS / ZERO Nº DE SÉRIE) ────────

export async function coletarEstatisticasOficiaisPortal(): Promise<DadosEstatisticosOficiaisPortal> {
  const agora = new Date();
  const ha30Dias = new Date(agora.getTime() - 30 * 24 * 60 * 60 * 1000);
  const ha90Dias = new Date(agora.getTime() - 90 * 24 * 60 * 60 * 1000);

  // Consultas paginadas e estritamente anonimizadas do Escritório G CAC Despachante Bélico
  const [
    ordensDb,
    clientesDb,
    armasDb,
    gtsCountOffice,
    manejosDb,
    agendamentosDb,
    orcamentosCountOffice,
    recibosCountOffice,
    empresasDb,
    totalUsuariosGlobal,
    totalClientesGlobal,
    totalArmasGlobal,
    totalGtsGlobal,
    totalManejosGlobal,
    totalOsGlobal,
  ] = await Promise.all([
    buscarTodosPaginado<any>(
      'ordens',
      'id, servicos, status, canal_atendimento, migrado, observacoes, criado_em',
      (q) => q.eq('empresa_id', EMPRESA_GCAC_ID)
    ),
    buscarTodosPaginado<any>(
      'clientes',
      'id, numero_cr, numero_cr_ibama, filiado_pro_tiro, clube_filiado, endereco, logradouro, cidade',
      (q) => q.eq('empresa_id', EMPRESA_GCAC_ID)
    ),
    buscarTodosPaginado<any>(
      'armas',
      'id, tipo, acervo, vencimento_craf, craf_url',
      (q) => q.eq('empresa_id', EMPRESA_GCAC_ID)
    ),
    contarTabela('guias_trafego', (q) => q.eq('empresa_id', EMPRESA_GCAC_ID)),
    buscarTodosPaginado<any>(
      'autorizacoes_manejo',
      'id, status',
      (q) => q.eq('empresa_id', EMPRESA_GCAC_ID)
    ),
    buscarTodosPaginado<any>(
      'agendamentos',
      'id, tipo, status',
      (q) => q.eq('empresa_id', EMPRESA_GCAC_ID)
    ),
    contarTabela('orcamentos', (q) => q.eq('empresa_id', EMPRESA_GCAC_ID)),
    contarTabela('recibos', (q) => q.eq('empresa_id', EMPRESA_GCAC_ID)),

    // Métricas agregadas globais da Plataforma Portal G CAC SaaS
    buscarTodosPaginado<any>('empresas', 'id, tipo_conta, plano_status'),
    contarTabela('usuarios_autorizados'),
    contarTabela('clientes'),
    contarTabela('armas'),
    contarTabela('guias_trafego'),
    contarTabela('autorizacoes_manejo'),
    contarTabela('ordens'),
  ]);

  // ── Processamento de O.S. e Serviços ──────────────────────────────────────
  let totalOsMigradas = 0;
  let osPendentesProtocolar = 0;
  let osEmAndamentoAguardandoPf = 0;
  let osEmEsperaProgramadas = 0;
  let osConcluidas = 0;
  let osUltimos30Dias = 0;
  let osUltimos90Dias = 0;
  let primeiraOsTs: number | null = null;
  let ultimaOsTs: number | null = null;

  const servicosPorStatus = STATUS_EXECUCAO_SERVICO.reduce((acc, st) => {
    acc[st] = 0;
    return acc;
  }, {} as Record<StatusExecucaoServico, number>);

  const mapaTopServicos = new Map<string, number>();
  const mapaCanais = new Map<string, number>();
  let totalServicosProcessos = 0;

  for (const row of ordensDb) {
    const ehMigracao = row.migrado === true || String(row.observacoes || '').includes('[MIGRAÇÃO]');
    if (ehMigracao) totalOsMigradas += 1;

    const servicos = Array.isArray(row.servicos) ? row.servicos : [];
    const statusOp = obterStatusOperacionalOS({ servicos });

    if (statusOp.status === 'Pendente Protocolar') osPendentesProtocolar += 1;
    else if (statusOp.status === 'Aguardando PF') osEmAndamentoAguardandoPf += 1;
    else if (statusOp.status === 'Em Espera / Programada') osEmEsperaProgramadas += 1;
    else osConcluidas += 1;

    // Datas (apenas para O.S. com criado_em válido)
    if (row.criado_em) {
      const dt = new Date(row.criado_em);
      const ts = dt.getTime();
      if (!Number.isNaN(ts)) {
        if (primeiraOsTs === null || ts < primeiraOsTs) primeiraOsTs = ts;
        if (ultimaOsTs === null || ts > ultimaOsTs) ultimaOsTs = ts;
        if (!ehMigracao && dt >= ha30Dias) osUltimos30Dias += 1;
        if (!ehMigracao && dt >= ha90Dias) osUltimos90Dias += 1;
      }
    }

    // Canais de atendimento
    const canal = String(row.canal_atendimento || '').trim() || 'Não informado';
    mapaCanais.set(canal, (mapaCanais.get(canal) || 0) + 1);

    // Serviços individuais
    for (const s of servicos) {
      totalServicosProcessos += 1;
      const st = (s?.statusExecucao || 'Não Iniciado') as StatusExecucaoServico;
      if (st in servicosPorStatus) {
        servicosPorStatus[st] += 1;
      } else {
        servicosPorStatus['Não Iniciado'] += 1;
      }

      const nomeServ = String(s?.nome || 'Serviço Bélico Diverso').trim();
      if (nomeServ) {
        mapaTopServicos.set(nomeServ, (mapaTopServicos.get(nomeServ) || 0) + 1);
      }
    }
  }

  const totalOsRegistradas = ordensDb.length;
  const totalOsNativas = Math.max(0, totalOsRegistradas - totalOsMigradas);
  const totalOsAbertas = osPendentesProtocolar + osEmAndamentoAguardandoPf + osEmEsperaProgramadas;

  const topServicos: ItemContagem[] = Array.from(mapaTopServicos.entries())
    .map(([rotulo, quantidade]) => ({ rotulo, quantidade }))
    .sort((a, b) => b.quantidade - a.quantidade)
    .slice(0, 8);

  const canaisAtendimento: ItemContagem[] = Array.from(mapaCanais.entries())
    .map(([rotulo, quantidade]) => ({ rotulo, quantidade }))
    .sort((a, b) => b.quantidade - a.quantidade);

  // ── Processamento de Clientes CACs ────────────────────────────────────────
  let clientesComCr = 0;
  let clientesComCrIbama = 0;
  let clientesComEnderecoRegistrado = 0;
  let clientesFiliadosProTiro = 0;
  let clientesOutrosClubes = 0;

  for (const c of clientesDb) {
    if (String(c.numero_cr || '').trim().length > 0) clientesComCr += 1;
    if (String(c.numero_cr_ibama || '').trim().length > 0) clientesComCrIbama += 1;
    if (
      String(c.endereco || '').trim().length > 0 ||
      String(c.logradouro || '').trim().length > 0 ||
      String(c.cidade || '').trim().length > 0
    ) {
      clientesComEnderecoRegistrado += 1;
    }
    if (c.filiado_pro_tiro === true) {
      clientesFiliadosProTiro += 1;
    } else if (String(c.clube_filiado || '').trim().length > 0) {
      clientesOutrosClubes += 1;
    }
  }

  // ── Processamento de Armas (sem número de série / SIGMA) ──────────────────
  let armasComCrafMonitorado = 0;
  const mapaAcervo = new Map<string, number>();
  const mapaTiposArma = new Map<string, number>();

  for (const a of armasDb) {
    if (a.vencimento_craf || a.craf_url) armasComCrafMonitorado += 1;
    const ac = normalizarAcervoRotulo(a.acervo);
    mapaAcervo.set(ac, (mapaAcervo.get(ac) || 0) + 1);
    const tp = normalizarTipoArmaRotulo(a.tipo);
    mapaTiposArma.set(tp, (mapaTiposArma.get(tp) || 0) + 1);
  }

  const armasPorAcervo: ItemContagem[] = Array.from(mapaAcervo.entries())
    .map(([rotulo, quantidade]) => ({ rotulo, quantidade }))
    .sort((a, b) => b.quantidade - a.quantidade);

  const armasPorTipo: ItemContagem[] = Array.from(mapaTiposArma.entries())
    .map(([rotulo, quantidade]) => ({ rotulo, quantidade }))
    .sort((a, b) => b.quantidade - a.quantidade)
    .slice(0, 6);

  // ── Manejos & Agendamentos ────────────────────────────────────────────────
  const manejoAtivos = manejosDb.filter((m) => m.status !== 'Inerte').length;
  const agendamentosPsicologico = agendamentosDb.filter((a) => a.tipo === 'Psicológico').length;
  const agendamentosTiro = agendamentosDb.filter((a) => a.tipo === 'Tiro').length;

  // ── Escala Global SaaS ────────────────────────────────────────────────────
  const totalEmpresasB2B = empresasDb.filter(
    (e) => !e.tipo_conta || e.tipo_conta === 'empresa'
  ).length;
  const totalProfissionaisCredenciados = empresasDb.filter(
    (e) => e.tipo_conta === 'psicologa' || e.tipo_conta === 'instrutor'
  ).length;
  const totalContasCacIndividuais = empresasDb.filter(
    (e) => e.tipo_conta === 'cac_individual'
  ).length;

  const baseDados = {
    dataEmissaoISO: agora.toISOString(),
    dataEmissaoFormatada: agora.toLocaleDateString('pt-BR'),
    horaEmissaoFormatada: agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    escritorio: {
      totalOsRegistradas,
      totalOsNativas,
      totalOsMigradas,
      totalOsAbertas,
      osPendentesProtocolar,
      osEmAndamentoAguardandoPf,
      osEmEsperaProgramadas,
      osConcluidas,
      osUltimos30Dias,
      osUltimos90Dias,
      primeiraOsData: primeiraOsTs ? formatarDataBR(new Date(primeiraOsTs).toISOString()) : null,
      ultimaOsData: ultimaOsTs ? formatarDataBR(new Date(ultimaOsTs).toISOString()) : null,
      totalServicosProcessos,
      servicosPorStatus,
      topServicos,
      canaisAtendimento,
      totalClientesCadastrados: clientesDb.length,
      clientesComCr,
      clientesComCrIbama,
      clientesComEnderecoRegistrado,
      clientesFiliadosProTiro,
      clientesOutrosClubes,
      totalArmasCadastradas: armasDb.length,
      armasComCrafMonitorado,
      armasPorAcervo,
      armasPorTipo,
      totalGuiasTrafego: gtsCountOffice,
      totalAutorizacoesManejo: manejosDb.length,
      manejoAtivos,
      totalAgendamentosLaudos: agendamentosDb.length,
      agendamentosPsicologico,
      agendamentosTiro,
      totalOrcamentos: orcamentosCountOffice,
      totalRecibos: recibosCountOffice,
    },
    plataformaSaas: {
      totalEmpresasB2B: Math.max(1, totalEmpresasB2B),
      totalProfissionaisCredenciados,
      totalContasCacIndividuais,
      totalUsuariosAutorizados: totalUsuariosGlobal,
      totalClientesGlobal: Math.max(clientesDb.length, totalClientesGlobal),
      totalArmasGlobal: Math.max(armasDb.length, totalArmasGlobal),
      totalGtsGlobal: Math.max(gtsCountOffice, totalGtsGlobal),
      totalManejosGlobal: Math.max(manejosDb.length, totalManejosGlobal),
      totalOsGlobal: Math.max(totalOsRegistradas, totalOsGlobal),
    },
  };

  const hashFull = await gerarHashSha256(JSON.stringify(baseDados));
  const hashAutenticidade = `${hashFull.slice(0, 8)}-${hashFull.slice(8, 16)}-${hashFull.slice(16, 24)}-${hashFull.slice(24, 32)}`;

  return {
    ...baseDados,
    hashAutenticidade,
  };
}

// ── 2. GERADOR DO DOCUMENTO OFICIAL EM PDF (3 PÁGINAS A4 — PADRÃO SINARM/PF) ─

const CORES = {
  navy: [11, 19, 43] as [number, number, number],
  royal: [15, 76, 129] as [number, number, number],
  accent: [6, 148, 178] as [number, number, number],
  slateDark: [30, 41, 59] as [number, number, number],
  slateMuted: [100, 116, 139] as [number, number, number],
  bgLight: [248, 250, 252] as [number, number, number],
  bgSubtle: [241, 245, 249] as [number, number, number],
  border: [203, 213, 225] as [number, number, number],
  green: [16, 130, 92] as [number, number, number],
  amber: [180, 105, 14] as [number, number, number],
  purple: [109, 40, 217] as [number, number, number],
  white: [255, 255, 255] as [number, number, number],
};

export async function gerarPdfOficialPortalGcac(
  dados: DadosEstatisticosOficiaisPortal
): Promise<Blob> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const largura = doc.internal.pageSize.getWidth(); // 210
  const altura = doc.internal.pageSize.getHeight(); // 297
  const margem = 15;
  const larguraUtil = largura - margem * 2; // 180
  const totalPaginas = 3;

  const [logoPortal, logoEscritorio, assinaturaImg] = await Promise.all([
    carregarImagemPublic([
      '/usar no site/LOGO PORTAL SEM FRASE.png',
      '/LOGO PORTAL G CAC 2 SEM FRASE.png',
    ]),
    carregarImagemPublic([
      '/logo_oficial_documentos.png',
      '/logo_oficial_gcac.png',
    ]),
    carregarImagemPublic(['/assinatura_guilherme.png']),
  ]);

  function desenharCabecalhoInstitucional(numeroPagina: number, subtituloSecao: string) {
    // Barra institucional superior
    doc.setFillColor(...CORES.navy);
    doc.rect(0, 0, largura, 4.5, 'F');
    doc.setFillColor(...CORES.royal);
    doc.rect(margem, 4.5, 58, 1.3, 'F');
    doc.setFillColor(...CORES.accent);
    doc.rect(margem + 58, 4.5, 22, 1.3, 'F');

    // Logo Portal G CAC (Esquerda)
    let xTitulo = margem;
    if (logoPortal) {
      doc.setFillColor(...CORES.navy);
      doc.roundedRect(margem, 8, 13, 13, 1.5, 1.5, 'F');
      doc.addImage(logoPortal, 'PNG', margem + 0.8, 8.8, 11.4, 11.4);
      xTitulo = margem + 16;
    }

    // Logo Escritório G CAC Despachante Bélico (Direita)
    if (logoEscritorio) {
      doc.addImage(logoEscritorio, 'PNG', largura - margem - 15, 7.5, 15, 14);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...CORES.navy);
    doc.text('PORTAL G CAC (SaaS)  •  G CAC DESPACHANTE BÉLICO', xTitulo, 12.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...CORES.slateMuted);
    doc.text(
      'www.portalgcac.com.br  |  CNPJ MEI nº 63.820.168/0001-63  |  Av. Goiás, nº 1802, Sala 04, Jataí – GO',
      xTitulo,
      16.7
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...CORES.royal);
    doc.text(subtituloSecao.toUpperCase(), xTitulo, 20.5);

    doc.setDrawColor(...CORES.border);
    doc.setLineWidth(0.35);
    doc.line(margem, 23.2, largura - margem, 23.2);
  }

  function desenharRodape(numeroPagina: number) {
    const yRod = altura - 10.5;
    doc.setDrawColor(...CORES.border);
    doc.setLineWidth(0.3);
    doc.line(margem, yRod - 3.5, largura - margem, yRod - 3.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(...CORES.slateMuted);
    doc.text(
      `Documento Oficial • Dados 100% Anonimizados (LGPD — Lei nº 13.709/2018) • Emitido em ${dados.dataEmissaoFormatada} às ${dados.horaEmissaoFormatada}`,
      margem,
      yRod + 0.5
    );
    doc.text(
      `Código de Integridade (SHA-256): ${dados.hashAutenticidade}`,
      margem,
      yRod + 3.8
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...CORES.navy);
    doc.text(`Página ${numeroPagina} de ${totalPaginas}`, largura - margem, yRod + 2, {
      align: 'right',
    });
  }

  function desenharTituloSecao(y: number, numero: string, titulo: string): number {
    doc.setFillColor(...CORES.royal);
    doc.rect(margem, y, 2.2, 5.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...CORES.navy);
    doc.text(`${numero}. ${titulo.toUpperCase()}`, margem + 4.8, y + 4.2);

    doc.setDrawColor(...CORES.border);
    doc.setLineWidth(0.25);
    doc.line(margem, y + 6.8, largura - margem, y + 6.8);
    return y + 10.2;
  }

  function desenharTabelaSimples(
    x: number,
    yInicio: number,
    w: number,
    cabecalhos: [string, string, string?],
    linhas: Array<{ col1: string; col2: string; col3?: string; destaque?: boolean }>,
    alturaLinha = 6.2
  ): number {
    let y = yInicio;
    const temCol3 = Boolean(cabecalhos[2]);
    const xCol2 = temCol3 ? x + w - 26 : x + w - 3;
    const xCol3 = x + w - 3;

    // Header
    doc.setFillColor(...CORES.navy);
    doc.rect(x, y, w, 6.4, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...CORES.white);
    doc.text(cabecalhos[0], x + 2.5, y + 4.4);
    doc.text(cabecalhos[1], xCol2, y + 4.4, { align: 'right' });
    if (temCol3 && cabecalhos[2]) {
      doc.text(cabecalhos[2], xCol3, y + 4.4, { align: 'right' });
    }
    y += 6.4;

    linhas.forEach((linha, idx) => {
      if (linha.destaque) {
        doc.setFillColor(232, 240, 250);
      } else if (idx % 2 === 1) {
        doc.setFillColor(...CORES.bgLight);
      } else {
        doc.setFillColor(...CORES.white);
      }
      doc.rect(x, y, w, alturaLinha, 'F');
      doc.setDrawColor(...CORES.border);
      doc.setLineWidth(0.18);
      doc.rect(x, y, w, alturaLinha, 'S');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.4);
      const larguraCol2 = doc.getTextWidth(linha.col2);

      doc.setFont('helvetica', linha.destaque ? 'bold' : 'normal');
      doc.setFontSize(7.4);
      doc.setTextColor(...(linha.destaque ? CORES.navy : CORES.slateDark));
      const reservaDireita = temCol3 ? Math.max(46, larguraCol2 + 28) : Math.max(24, larguraCol2 + 8);
      const maxCol1W = Math.max(30, w - reservaDireita);
      const textoCol1 = doc.splitTextToSize(linha.col1, maxCol1W)[0] || linha.col1;
      doc.text(textoCol1, x + 2.5, y + alturaLinha - 1.9);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...CORES.navy);
      doc.text(linha.col2, xCol2, y + alturaLinha - 1.9, { align: 'right' });

      if (temCol3) {
        doc.setFont('helvetica', linha.destaque ? 'bold' : 'normal');
        doc.setTextColor(...CORES.slateMuted);
        doc.text(linha.col3 || '—', xCol3, y + alturaLinha - 1.9, { align: 'right' });
      }

      y += alturaLinha;
    });

    return y;
  }

  // ===========================================================================
  // PÁGINA 1: TÍTULO OFICIAL, IDENTIFICAÇÃO, DECLARAÇÃO DE AUTORIA & KPIS
  // ===========================================================================
  desenharCabecalhoInstitucional(
    1,
    'Documento Oficial Comprobatório — Processo SINARM / Polícia Federal (Art. 5º, Lei nº 10.826/2003)'
  );

  let y = 28;

  // Caixa de Título Oficial
  doc.setFillColor(...CORES.bgLight);
  doc.setDrawColor(...CORES.royal);
  doc.setLineWidth(0.5);
  doc.roundedRect(margem, y, larguraUtil, 23, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...CORES.navy);
  doc.text(
    'DECLARAÇÃO TÉCNICA E RELATÓRIO ESTATÍSTICO OFICIAL',
    largura / 2,
    y + 7.2,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...CORES.royal);
  doc.text(
    'PLATAFORMA PORTAL G CAC (SaaS)  •  ESCRITÓRIO G CAC DESPACHANTE BÉLICO',
    largura / 2,
    y + 13,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...CORES.slateMuted);
  doc.text(
    'Comprovação de Autoria, Operação Ativa e Volumetria Real Anonimizada de Processos e Acervos Bélicos (Anexo à Efetiva Necessidade)',
    largura / 2,
    y + 18.8,
    { align: 'center' }
  );

  y += 28;

  // SEÇÃO 1: IDENTIFICAÇÃO OFICIAL
  y = desenharTituloSecao(y, '1', 'Identificação do Desenvolvedor, da Plataforma SaaS e do Escritório Usuário');

  const identificacao: Array<[string, string]> = [
    ['Idealizador / Desenvolvedor / Titular:', 'GUILHERME GOMES LOPES ASSIS  |  CPF: 702.259.601-84  |  RG: 6872606 PC-GO'],
    ['Escritório Criador e Usuário Ativo:', 'G CAC DESPACHANTE BÉLICO  |  CNPJ MEI: 63.820.168/0001-63'],
    ['Endereço do Estabelecimento:', 'Av. Goiás, nº 1802, Sala 04, Vila Santa Maria, Jataí – GO, CEP 75.803-015'],
    ['Plataforma Tecnológica (SaaS):', 'PORTAL G CAC — Sistema SaaS de Gestão Bélica e Assessoria a CACs (www.portalgcac.com.br)'],
    ['Vínculo Operacional / Arquitetura:', 'Criador, Proprietário e Usuário Operacional Ativo (Tenant Principal na Arquitetura Multi-Tenant)'],
    ['Finalidade e Origem dos Dados:', `Anexo à Efetiva Necessidade (Posse — SINARM/PF) • Extraído em ${dados.dataEmissaoFormatada} às ${dados.horaEmissaoFormatada}`],
  ];

  doc.setDrawColor(...CORES.border);
  doc.setLineWidth(0.25);
  identificacao.forEach(([chave, valor], idx) => {
    const hRow = 6.3;
    doc.setFillColor(...(idx % 2 === 0 ? CORES.white : CORES.bgLight));
    doc.rect(margem, y, larguraUtil, hRow, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.3);
    doc.setTextColor(...CORES.navy);
    doc.text(chave, margem + 2.5, y + 4.3);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(...CORES.slateDark);
    const valLinhas = doc.splitTextToSize(valor, larguraUtil - 54);
    doc.text(valLinhas[0] || valor, margem + 52, y + 4.3);
    y += hRow;
  });

  y += 6;

  // SEÇÃO 2: DECLARAÇÃO FORMAL DE AUTORIA E USO
  y = desenharTituloSecao(y, '2', 'Declaração Formal de Criação, Titularidade e Utilização do Portal G CAC SaaS');

  const p1 =
    'Para fins de instrução de processo administrativo de aquisição e registro de arma de fogo na modalidade POSSE para estabelecimento comercial (art. 5º da Lei nº 10.826/2003 e Decreto nº 11.615/2023), DECLARA-SE formalmente, sob as penas da lei, que o escritório G CAC DESPACHANTE BÉLICO (CNPJ MEI nº 63.820.168/0001-63), sob titularidade e responsabilidade técnica de GUILHERME GOMES LOPES ASSIS, é o CRIADOR, DESENVOLVEDOR, PROPRIETÁRIO E USUÁRIO OPERACIONAL ATIVO da plataforma tecnológica em nuvem denominada PORTAL G CAC (modelo SaaS — Software as a Service), acessível pelo domínio oficial www.portalgcac.com.br.';

  const p2 =
    'Concebida originalmente para suprir as rotinas críticas do próprio escritório e estruturada em arquitetura multi-tenant para atender também outros despachantes bélicos, clubes de tiro, profissionais credenciados pela Polícia Federal (psicólogos e instrutores de armamento e tiro) e atiradores/caçadores/colecionadores (CACs), a plataforma centraliza em banco de dados estruturado o controle integral de Ordens de Serviço (O.S.), processos perante o SINARM/PF, SisGCorp e IBAMA, cadastros de clientes com endereços residenciais, mapeamento de acervos bélicos (armas, tipos, calibres e CRAFs), Guias de Tráfego (GTs), Autorizações de Manejo de Fauna e agendamentos de laudos.';

  const p3 =
    'Todos os indicadores numéricos consignados nas seções seguintes foram extraídos diretamente do banco de dados de produção do Portal G CAC no ato da emissão deste documento, sendo apresentados em formato estritamente agregado e anonimizado (sem exibição de nomes, CPFs, endereços ou numerações de série de armas de terceiros), em pleno cumprimento à Lei Geral de Proteção de Dados Pessoais (Lei nº 13.709/2018 — LGPD).';

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...CORES.slateDark);

  for (const paragrafo of [p1, p2, p3]) {
    const linhas = doc.splitTextToSize(paragrafo, larguraUtil);
    doc.text(linhas, margem, y, { align: 'justify', maxWidth: larguraUtil });
    y += linhas.length * 4.1 + 2.6;
  }

  y += 2;

  // SEÇÃO 3: RESUMO EXECUTIVO EM CARDS (ESCRITÓRIO G CAC DESPACHANTE BÉLICO)
  y = desenharTituloSecao(y, '3', 'Resumo Estatístico Geral — Escritório G CAC Despachante Bélico (Em Tempo Real)');

  const e = dados.escritorio;
  const cardsKpi = [
    {
      titulo: 'TOTAL DE O.S. REGISTRADAS',
      valor: formatarNumeroInt(e.totalOsRegistradas),
      sub: `${formatarNumeroInt(e.totalServicosProcessos)} serviços bélicos`,
      cor: CORES.navy,
    },
    {
      titulo: 'O.S. EM ABERTO (ATIVAS)',
      valor: formatarNumeroInt(e.totalOsAbertas),
      sub: `${formatarPercentual(e.totalOsAbertas, e.totalOsRegistradas)} da carteira`,
      cor: CORES.royal,
    },
    {
      titulo: 'O.S. PARA PROTOCOLAR',
      valor: formatarNumeroInt(e.osPendentesProtocolar),
      sub: 'Fila ativa de protocolo',
      cor: CORES.amber,
    },
    {
      titulo: 'AGUARDANDO ANÁLISE PF',
      valor: formatarNumeroInt(e.osEmAndamentoAguardandoPf),
      sub: `+ ${formatarNumeroInt(e.osEmEsperaProgramadas)} em espera/prog.`,
      cor: CORES.purple,
    },
    {
      titulo: 'O.S. CONCLUÍDAS',
      valor: formatarNumeroInt(e.osConcluidas),
      sub: `${formatarPercentual(e.osConcluidas, e.totalOsRegistradas)} finalizadas`,
      cor: CORES.green,
    },
    {
      titulo: 'CLIENTES CAC CADASTRADOS',
      valor: formatarNumeroInt(e.totalClientesCadastrados),
      sub: `${formatarNumeroInt(e.clientesComCr)} c/ CR registrado`,
      cor: CORES.navy,
    },
    {
      titulo: 'ARMAS CADASTRADAS',
      valor: formatarNumeroInt(e.totalArmasCadastradas),
      sub: `${formatarNumeroInt(e.armasComCrafMonitorado)} CRAFs monitorados`,
      cor: CORES.royal,
    },
    {
      titulo: 'GTs & MANEJOS IBAMA',
      valor: formatarNumeroInt(e.totalGuiasTrafego + e.totalAutorizacoesManejo),
      sub: `${formatarNumeroInt(e.totalGuiasTrafego)} GTs • ${formatarNumeroInt(e.totalAutorizacoesManejo)} Manejos`,
      cor: CORES.accent,
    },
  ];

  const cardGap = 3.5;
  const cardW = (larguraUtil - cardGap * 3) / 4;
  const cardH = 22.5;

  cardsKpi.forEach((card, idx) => {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const cx = margem + col * (cardW + cardGap);
    const cy = y + row * (cardH + 3.5);

    doc.setFillColor(...CORES.bgLight);
    doc.setDrawColor(...CORES.border);
    doc.setLineWidth(0.3);
    doc.roundedRect(cx, cy, cardW, cardH, 1.8, 1.8, 'FD');

    // Faixa superior colorida
    doc.setFillColor(...card.cor);
    doc.rect(cx, cy, cardW, 1.8, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.9);
    doc.setTextColor(...CORES.slateMuted);
    doc.text(card.titulo, cx + 2.5, cy + 6.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14.5);
    doc.setTextColor(...card.cor);
    doc.text(card.valor, cx + 2.5, cy + 14.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.4);
    doc.setTextColor(...CORES.slateMuted);
    doc.text(card.sub, cx + 2.5, cy + 19.6);
  });

  desenharRodape(1);

  // ===========================================================================
  // PÁGINA 2: ESTATÍSTICAS DETALHADAS DE O.S., PROCESSOS E ATENDIMENTO
  // ===========================================================================
  doc.addPage();
  desenharCabecalhoInstitucional(
    2,
    'Levantamento Estatístico Operacional — Ordens de Serviço, Processos Bélicos e Atendimento'
  );

  y = 28;

  // SEÇÃO 4: DISTRIBUIÇÃO OPERACIONAL DAS O.S.
  y = desenharTituloSecao(y, '4', 'Distribuição Operacional das Ordens de Serviço (O.S.) — G CAC Despachante Bélico');

  y = desenharTabelaSimples(
    margem,
    y,
    larguraUtil,
    ['Status Operacional da Ordem de Serviço (O.S.)', 'Quantidade', '% do Total'],
    [
      {
        col1: 'Pendentes para Protocolar (montando processo / aguardando documentos / prontas p/ protocolo)',
        col2: formatarNumeroInt(e.osPendentesProtocolar),
        col3: formatarPercentual(e.osPendentesProtocolar, e.totalOsRegistradas),
      },
      {
        col1: 'Em Andamento — Protocoladas / Aguardando Análise da Polícia Federal (SINARM / SisGCorp)',
        col2: formatarNumeroInt(e.osEmAndamentoAguardandoPf),
        col3: formatarPercentual(e.osEmAndamentoAguardandoPf, e.totalOsRegistradas),
      },
      {
        col1: 'Em Espera / Programadas (aguardando etapa prévia da PF ou data agendada)',
        col2: formatarNumeroInt(e.osEmEsperaProgramadas),
        col3: formatarPercentual(e.osEmEsperaProgramadas, e.totalOsRegistradas),
      },
      {
        col1: 'SUBTOTAL — ORDENS DE SERVIÇO EM ABERTO / EM ANDAMENTO',
        col2: formatarNumeroInt(e.totalOsAbertas),
        col3: formatarPercentual(e.totalOsAbertas, e.totalOsRegistradas),
        destaque: true,
      },
      {
        col1: 'Ordens de Serviço Concluídas e Finalizadas',
        col2: formatarNumeroInt(e.osConcluidas),
        col3: formatarPercentual(e.osConcluidas, e.totalOsRegistradas),
      },
      {
        col1: 'TOTAL GERAL DE ORDENS DE SERVIÇO REGISTRADAS NO PORTAL G CAC',
        col2: formatarNumeroInt(e.totalOsRegistradas),
        col3: '100,0%',
        destaque: true,
      },
    ]
  );

  // Nota de ritmo operacional / histórico
  y += 3.5;
  doc.setFillColor(...CORES.bgSubtle);
  doc.setDrawColor(...CORES.border);
  doc.setLineWidth(0.25);
  doc.roundedRect(margem, y, larguraUtil, 14.5, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...CORES.navy);
  doc.text('INDICADORES DE FLUXO CONTÍNUO E HISTÓRICO DOCUMENTAL:', margem + 3, y + 4.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.1);
  doc.setTextColor(...CORES.slateDark);
  const textoFluxo =
    `Período registrado no sistema: ${e.primeiraOsData || '—'} a ${e.ultimaOsData || dados.dataEmissaoFormatada}  •  ` +
    `Novas O.S. nos últimos 30 dias: ${formatarNumeroInt(e.osUltimos30Dias)}  •  ` +
    `Últimos 90 dias: ${formatarNumeroInt(e.osUltimos90Dias)}. ` +
    `Composição da base: ${formatarNumeroInt(e.totalOsNativas)} O.S. nativas` +
    (e.totalOsMigradas > 0 ? ` e ${formatarNumeroInt(e.totalOsMigradas)} importadas do acervo histórico do escritório.` : '.') +
    ` Movimentação complementar: ${formatarNumeroInt(e.totalOrcamentos)} orçamentos emitidos e ${formatarNumeroInt(e.totalRecibos)} recibos gerados.`;
  const linhasFluxo = doc.splitTextToSize(textoFluxo, larguraUtil - 6);
  doc.text(linhasFluxo, margem + 3, y + 9.2);

  y += 20;

  // SEÇÃO 5: DETALHAMENTO DOS SERVIÇOS / PROCESSOS INDIVIDUAIS POR STATUS
  y = desenharTituloSecao(y, '5', 'Detalhamento dos Processos / Serviços Bélicos Individuais por Etapa de Execução');

  const linhasStatusServicos = [
    ...STATUS_EXECUCAO_SERVICO.map((st) => ({
      col1: st,
      col2: formatarNumeroInt(e.servicosPorStatus[st] || 0),
      col3: formatarPercentual(e.servicosPorStatus[st] || 0, e.totalServicosProcessos),
    })),
    {
      col1: 'TOTAL DE SERVIÇOS / PROCESSOS BÉLICOS GERENCIADOS NAS O.S.',
      col2: formatarNumeroInt(e.totalServicosProcessos),
      col3: '100,0%',
      destaque: true,
    },
  ];

  y = desenharTabelaSimples(
    margem,
    y,
    larguraUtil,
    ['Etapa / Status Individual de Execução do Serviço', 'Qtd. Processos', '% do Total'],
    linhasStatusServicos,
    5.8
  );

  y += 7;

  // SEÇÃO 6: TOP SERVIÇOS BÉLICOS & CANAIS DE ATENDIMENTO / LAUDOS (LADO A LADO)
  y = desenharTituloSecao(y, '6', 'Natureza dos Serviços Bélicos Demandados, Canais de Atendimento e Laudos');

  const colGap = 5;
  const colEsqW = 104;
  const colDirW = larguraUtil - colEsqW - colGap;

  const linhasTopServ =
    e.topServicos.length > 0
      ? e.topServicos.map((item) => ({
          col1: item.rotulo,
          col2: formatarNumeroInt(item.quantidade),
          col3: formatarPercentual(item.quantidade, e.totalServicosProcessos),
        }))
      : [{ col1: 'Sem serviços registrados', col2: '0', col3: '0,0%' }];

  desenharTabelaSimples(
    margem,
    y,
    colEsqW,
    ['Principais Serviços Bélicos (Top 8)', 'Qtd.', '%'],
    linhasTopServ,
    5.8
  );

  const linhasCanais =
    e.canaisAtendimento.length > 0
      ? e.canaisAtendimento.slice(0, 5).map((item) => ({
          col1: item.rotulo,
          col2: formatarNumeroInt(item.quantidade),
          col3: formatarPercentual(item.quantidade, e.totalOsRegistradas),
        }))
      : [{ col1: 'Presencial / Digital', col2: formatarNumeroInt(e.totalOsRegistradas), col3: '100,0%' }];

  const yFimCanais = desenharTabelaSimples(
    margem + colEsqW + colGap,
    y,
    colDirW,
    ['Canal de Atendimento (O.S.)', 'Qtd.', '%'],
    linhasCanais,
    5.8
  );

  // Mini-tabela de Agendamentos de Laudos logo abaixo de Canais
  desenharTabelaSimples(
    margem + colEsqW + colGap,
    yFimCanais + 4,
    colDirW,
    ['Agendamentos de Laudos PF', 'Qtd.'],
    [
      { col1: 'Laudos de Aptidão Psicológica', col2: formatarNumeroInt(e.agendamentosPsicologico) },
      { col1: 'Laudos de Capacidade Técnica (Tiro)', col2: formatarNumeroInt(e.agendamentosTiro) },
      {
        col1: 'TOTAL DE LAUDOS GERENCIADOS',
        col2: formatarNumeroInt(e.totalAgendamentosLaudos),
        destaque: true,
      },
    ],
    5.6
  );

  desenharRodape(2);

  // ===========================================================================
  // PÁGINA 3: BASE DE CLIENTES & ACERVO, ECOSSISTEMA SAAS, LGPD E ASSINATURA
  // ===========================================================================
  doc.addPage();
  desenharCabecalhoInstitucional(
    3,
    'Custódia de Acervos Bélicos (Anonimizada), Escala do Ecossistema SaaS, LGPD e Autenticação'
  );

  y = 28;

  // SEÇÃO 7: BASE DE CLIENTES CACS & ACERVO BÉLICO (LADO A LADO)
  y = desenharTituloSecao(y, '7', 'Custódia de Dados Sensíveis — Clientes CACs e Acervos Bélicos (Escritório G CAC)');

  const halfGap = 5;
  const halfW = (larguraUtil - halfGap) / 2;

  const yFimClientes = desenharTabelaSimples(
    margem,
    y,
    halfW,
    ['Base de Clientes & Documentos Custodiados', 'Qtd.'],
    [
      { col1: 'Total de Clientes CACs Cadastrados', col2: formatarNumeroInt(e.totalClientesCadastrados), destaque: true },
      { col1: 'Clientes com CR (Exército/PF) registrado', col2: formatarNumeroInt(e.clientesComCr) },
      { col1: 'Clientes com CR IBAMA registrado', col2: formatarNumeroInt(e.clientesComCrIbama) },
      { col1: 'Clientes com Endereço Residencial custodiado', col2: formatarNumeroInt(e.clientesComEnderecoRegistrado) },
      { col1: 'Filiados ao Clube Pró Tiro (Sala 03 adjacente)', col2: formatarNumeroInt(e.clientesFiliadosProTiro) },
      { col1: 'Filiados a outros clubes de tiro', col2: formatarNumeroInt(e.clientesOutrosClubes) },
      { col1: 'Guias de Tráfego (GTs) monitoradas', col2: formatarNumeroInt(e.totalGuiasTrafego) },
      { col1: 'Autorizações de Manejo IBAMA (total / ativas)', col2: `${formatarNumeroInt(e.totalAutorizacoesManejo)} / ${formatarNumeroInt(e.manejoAtivos)}` },
    ],
    5.8
  );

  const linhasArmas: Array<{ col1: string; col2: string; col3?: string; destaque?: boolean }> = [
    {
      col1: 'TOTAL DE ARMAS DE FOGO CADASTRADAS',
      col2: formatarNumeroInt(e.totalArmasCadastradas),
      col3: '100,0%',
      destaque: true,
    },
    {
      col1: 'Armas com CRAF monitorado no sistema',
      col2: formatarNumeroInt(e.armasComCrafMonitorado),
      col3: formatarPercentual(e.armasComCrafMonitorado, e.totalArmasCadastradas),
    },
    ...e.armasPorAcervo.slice(0, 3).map((item) => ({
      col1: `Acervo: ${item.rotulo}`,
      col2: formatarNumeroInt(item.quantidade),
      col3: formatarPercentual(item.quantidade, e.totalArmasCadastradas),
    })),
    ...e.armasPorTipo.slice(0, 3).map((item) => ({
      col1: `Espécie/Tipo: ${item.rotulo}`,
      col2: formatarNumeroInt(item.quantidade),
      col3: formatarPercentual(item.quantidade, e.totalArmasCadastradas),
    })),
  ];

  const yFimArmas = desenharTabelaSimples(
    margem + halfW + halfGap,
    y,
    halfW,
    ['Acervo Bélico (100% Anonimizado)', 'Qtd.', '%'],
    linhasArmas,
    5.8
  );

  y = Math.max(yFimClientes, yFimArmas) + 7;

  // SEÇÃO 8: DIMENSÃO GLOBAL DA PLATAFORMA PORTAL G CAC (SAAS)
  y = desenharTituloSecao(y, '8', 'Dimensão Global da Plataforma Portal G CAC (Ecossistema SaaS Multi-Tenant)');

  const s = dados.plataformaSaas;
  y = desenharTabelaSimples(
    margem,
    y,
    larguraUtil,
    ['Indicador Consolidado da Infraestrutura Portal G CAC (www.portalgcac.com.br)', 'Volume Global'],
    [
      {
        col1: 'Empresas / Escritórios de Despachante Bélico & Clubes (inclui G CAC Despachante Bélico como criador/usuário)',
        col2: formatarNumeroInt(s.totalEmpresasB2B),
      },
      {
        col1: 'Profissionais Credenciados PF cadastrados na plataforma (Psicólogos Credenciados e Instrutores IAT)',
        col2: formatarNumeroInt(s.totalProfissionaisCredenciados),
      },
      {
        col1: 'Contas Individuais de Atiradores, Caçadores e Colecionadores (Módulo CAC Individual)',
        col2: formatarNumeroInt(s.totalContasCacIndividuais),
      },
      {
        col1: 'Total de Usuários Autorizados com acesso autenticado à plataforma SaaS',
        col2: formatarNumeroInt(s.totalUsuariosAutorizados),
      },
      {
        col1: 'Base Consolidada sob Infraestrutura Portal G CAC (Clientes • Armas • GTs • Manejos • O.S.)',
        col2: `${formatarNumeroInt(s.totalClientesGlobal)} cli. | ${formatarNumeroInt(s.totalArmasGlobal)} armas | ${formatarNumeroInt(s.totalOsGlobal)} O.S.`,
        destaque: true,
      },
    ],
    5.8
  );

  y += 7;

  // SEÇÃO 9: SEGURANÇA CIBERNÉTICA, CONFORMIDADE LGPD & AUTENTICAÇÃO
  y = desenharTituloSecao(y, '9', 'Governança, Conformidade LGPD e Declaração de Veracidade');

  const notaSeguranca =
    'A plataforma Portal G CAC opera em nuvem sobre PostgreSQL gerenciado com políticas estritas de isolamento multi-tenant (Row Level Security — RLS), autenticação individualizada e criptografia de tráfego (HTTPS/TLS), em conformidade com a Lei nº 13.709/2018 (LGPD). Nenhuma informação pessoal identificável de clientes ou numeração de série de armamentos consta deste documento. Ressalta-se, sob o aspecto de segurança pessoal que fundamenta a Declaração de Efetiva Necessidade, que embora as barreiras lógicas protejam contra invasões remotas, a titularidade administrativa do banco de dados somada ao atendimento presencial contínuo em sala adjacente a cofres bélicos mantém o responsável técnico exposto a risco concreto de coação física direta no local de trabalho.';

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...CORES.slateDark);
  const linhasSeg = doc.splitTextToSize(notaSeguranca, larguraUtil);
  doc.text(linhasSeg, margem, y, { align: 'justify', maxWidth: larguraUtil });
  y += linhasSeg.length * 3.8 + 5;

  // Selo de Verificação de Extração Real
  doc.setFillColor(...CORES.bgLight);
  doc.setDrawColor(...CORES.royal);
  doc.setLineWidth(0.35);
  doc.roundedRect(margem, y, larguraUtil, 14.5, 1.8, 1.8, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...CORES.royal);
  doc.text('CERTIFICAÇÃO DE EXTRAÇÃO AUTOMATIZADA EM TEMPO REAL', margem + 3, y + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...CORES.slateDark);
  doc.text(
    `Base consultada: Produção Portal G CAC SaaS (www.portalgcac.com.br)  •  Data/Hora: ${dados.dataEmissaoFormatada} às ${dados.horaEmissaoFormatada}`,
    margem + 3,
    y + 9.2
  );
  doc.text(
    `Hash de Integridade dos Indicadores (SHA-256): ${dados.hashAutenticidade}`,
    margem + 3,
    y + 12.8
  );

  y += 22;

  // Local e Data
  const dataExtenso = formatarDataPorExtenso(new Date(dados.dataEmissaoISO));
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...CORES.slateDark);
  doc.text(`Jataí – GO, ${dataExtenso}.`, largura / 2, y, { align: 'center' });

  // Bloco de Assinatura Oficial Centralizado
  const yLinhaAss = y + 23;
  const wAss = 88;
  const xAssInicio = (largura - wAss) / 2;

  if (assinaturaImg) {
    // assinatura_guilherme.png é 400x400 (1:1) com a rubrica entre 17% e 62% da altura
    const dimAss = 42;
    const xImg = largura / 2 - dimAss * 0.51;
    const yImg = yLinhaAss - dimAss * 0.605;
    doc.addImage(assinaturaImg, 'PNG', xImg, yImg, dimAss, dimAss);
  }

  doc.setDrawColor(...CORES.navy);
  doc.setLineWidth(0.45);
  doc.line(xAssInicio, yLinhaAss, xAssInicio + wAss, yLinhaAss);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...CORES.navy);
  doc.text('GUILHERME GOMES LOPES ASSIS', largura / 2, yLinhaAss + 4.8, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...CORES.slateDark);
  doc.text(
    'CPF: 702.259.601-84  •  RG: 6872606 PC-GO  •  Despachante Bélico',
    largura / 2,
    yLinhaAss + 8.8,
    { align: 'center' }
  );
  doc.text(
    'Titular da G CAC Despachante Bélico (CNPJ MEI nº 63.820.168/0001-63)',
    largura / 2,
    yLinhaAss + 12.6,
    { align: 'center' }
  );
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...CORES.royal);
  doc.text(
    'Idealizador, Desenvolvedor e Gestor do Portal G CAC SaaS (www.portalgcac.com.br)',
    largura / 2,
    yLinhaAss + 16.4,
    { align: 'center' }
  );

  desenharRodape(3);

  return doc.output('blob');
}

export async function baixarDocumentoOficialPortalGcac(): Promise<DadosEstatisticosOficiaisPortal> {
  const dados = await coletarEstatisticasOficiaisPortal();
  const blob = await gerarPdfOficialPortalGcac(dados);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dataArquivo = new Date().toISOString().split('T')[0];
  link.href = url;
  link.download = `DOCUMENTO_OFICIAL_PORTAL_GCAC_EFETIVA_NECESSIDADE_${dataArquivo}.pdf`;
  link.click();
  URL.revokeObjectURL(url);
  return dados;
}
