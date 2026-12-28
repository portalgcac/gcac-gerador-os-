// ─── Tipos Principais ──────────────────────────────────────────────────────

export type StatusOS =
  | 'Aguardando Pagamento'
  | 'Parcialmente Pago'
  | 'Gratuidade'
  | 'Pago';

export type StatusOrcamento =
  | 'Pendente'
  | 'Aprovado'
  | 'Recusado';

export type FormaPagamento =
  | 'PIX'
  | 'Dinheiro'
  | 'Cartão de Crédito (Stone)'
  | 'Cartão de Débito (Stone)'
  | 'Cartão de Crédito (Infinity)'
  | 'Cartão de Débito (Infinity)'
  | 'Transferência'
  | 'A Combinar'
  | 'Pendente'
  | 'Cartão de Crédito'
  | 'Cartão de Débito'
  | 'Crédito de Cliente';

export type CanalAtendimento =
  | 'WhatsApp'
  | 'Presencial'
  | 'Ligação'
  | 'E-mail'
  | 'Outro';

export type StatusExecucaoServico =
  | 'Não Iniciado'
  | 'Iniciado — Montando Processo'
  | 'Aguardando Documentos'
  | 'Aguardando Etapa / Programado'
  | 'Protocolado — Ag. PF'
  | 'Concluído'
  | 'Cancelado / Não Executado';

export type StatusOperacionalOS =
  | 'Pendente Protocolar'
  | 'Aguardando PF'
  | 'Em Espera / Programada'
  | 'Concluída';

export interface ServicoConfig {
  id: string;
  nome: string;
  valorPadrao: number;
  valorFiliado: number;
  taxaPF: number;
  exigeGRU?: boolean;
  categoria: string;
  pagoDiretoDefault?: boolean;
  vinculaArma?: boolean;
  etapasAutomaticas?: string[];
  criadoEm: string;
}

export interface Cliente {
  id: string;
  nome: string;
  cpf: string;
  contato: string;
  email?: string;
  senhaGov: string;
  filiadoProTiro: boolean;
  clubeFiliado: string;
  observacoes: string;
  acordoComercial?: string;
  endereco: string;
  cep?: string;
  logradouro?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  cidade?: string;
  estado?: string;
  numeroCr?: string;
  vencimentoCr?: string;
  numeroCrIbama?: string;
  vencimentoCrIbama?: string;
  fotoUrl?: string;
  crUrl?: string;
  crIbamaUrl?: string;
  documentoPessoalUrl?: string;
  crEmRenovacao?: boolean;
  crIbamaEmRenovacao?: boolean;
  rg?: string;
  dataNascimento?: string;
  nomePai?: string;
  nomeMae?: string;
  crTiroDesportivo?: boolean;
  crCaca?: boolean;
  crColecionamento?: boolean;
  atiradorNivel?: number | null;
  responsavelId?: string;
  despachanteIndicador?: string;
  ignorarMensagensAlertas?: boolean;
  criadoEm: string;
  atualizadoEm: string;
  empresaId?: string;
}

export interface Arma {
  id: string;
  clienteId: string;
  tipo: string;
  modelo: string;
  calibre: string;
  fabricante: string;
  numeroSerie: string;
  numeroSigma: string;
  acervo: 'Caça' | 'Tiro Desportivo' | 'Coleção';
  vencimentoCraf: string;
  crafUrl?: string;
  crafEmRenovacao?: boolean;
  criadoEm: string;
}

export interface GuiaTrafego {
  id: string;
  armaId: string;
  tipo: 'Treino' | 'Caça' | 'Manutenção' | 'Transferência' | 'Outro';
  vencimento: string;
  destino: string;
  arquivoUrl?: string;
  gtEmRenovacao?: boolean;
  criadoEm: string;
}

export interface AutorizacaoManejo {
  id: string;
  clienteId: string;
  numeroCar: string;
  nomeFazenda: string;
  nomeProprietario: string;
  cidade: string;
  vencimento: string;
  arquivoUrl?: string;
  criadoEm: string;
  status: 'Ativo' | 'Inerte';
  manejoEmRenovacao?: boolean;
}

export interface OrdemDeServico {
  id: string;
  numero: number;

  // Dados do Cliente
  nomeCliente: string;
  contato: string;
  cpf: string;
  senhaGov: string;
  filiadoProTiro: boolean;
  clubeFiliado: string;  // preenchido se filiadoProTiro === false
  endereco: string;

  // Serviço
  servicos: {
    id: string;
    nome: string;
    detalhes: string;
    taxaPF?: number; // Armazenamos o snapshot da taxa no momento da criação
    exigeGRU?: boolean; // Se este serviço exige controle de GRU
    valor?: number;  // Valor individual editável do serviço
    statusExecucao?: StatusExecucaoServico;
    pagoGRU?: boolean;
    categoria?: string;
    pagoDireto?: boolean; // Se o pagamento vai direto ao terceiro (instrutor/psicóloga)
    protocolo?: string;
    responsavelNome?: string;
    valorRepasse?: number;
    armaId?: string;
    armaModelo?: string;
    arquivoUrl?: string;
    gtTipo?: string;
    gtDestino?: string;
    dataProgramada?: string; // YYYY-MM-DD (data para despertar da espera e entrar na fila de protocolo)
    etapaOrigemNome?: string; // Nome da etapa/combo que gerou este item
    motivoEspera?: string; // Observação/motivo do porquê está aguardando etapa/programado
    acervoDestino?: 'Caça' | 'Tiro Desportivo' | 'Coleção'; // Novo acervo em Transferência entre Acervos
  }[];
  valor: number;
  desconto?: number;
  valorPago: number;
  historicoPagamentos: PagamentoItem[];
  taxaPFTotal?: number; // Total de taxas para esta OS
  formaPagamento: FormaPagamento;

  // Controle
  status: StatusOS;
  canalAtendimento: CanalAtendimento | null;
  observacaoContato: string;
  observacoes: string;
  migrado?: boolean;

  // Sincronização
  driveArquivoJsonId: string | null;
  drivePdfId: string | null;
  ultimaSincronizacao: string | null;
  pendenteSincronizacao: boolean;
  criadoPorNome?: string;
  concluidoPorNome?: string;
  usuarioId?: string;
  historicoStatus?: EventoHistorico[];

  // Datas
  criadoEm: string;
  atualizadoEm: string;
}

export interface EventoHistorico {
  id: string;
  data: string;
  usuario: string;
  tipo: 'status_os' | 'status_execucao' | 'pagamento' | 'criacao' | 'protocolo' | 'sistema' | 'gru' | 'arquivo_conclusao' | 'edicao';
  descricao: string;
  valorAnterior?: string;
  valorNovo?: string;
}

export interface ServicoOrcamento {
  id: string;
  nome: string;
  detalhes: string;
  valor: number;
  taxaPF?: number; // Armazenamos o snapshot da taxa no momento da criação
  exigeGRU?: boolean;
  categoria?: string;
  pagoDireto?: boolean;
}

export interface Orcamento {
  id: string;
  numero: number;
  
  // Dados do Cliente
  nomeCliente: string;
  contato: string;
  cpf: string;
  senhaGov?: string;
  filiadoProTiro: boolean;
  clubeFiliado: string;
  endereco: string;
  
  // Serviço
  servicos: ServicoOrcamento[];
  valorTotal: number;
  
  // Controle
  status: StatusOrcamento;
  observacoes: string;
  convertidoOsId?: string;
  taxaPFTotal?: number;
  criadoPorNome?: string;
  usuarioId?: string;
  
  // Datas
  criadoEm: string;
  atualizadoEm: string;
}

export interface ReciboOrdemVinculada {
  id: string;
  numero: number;
  criadoEm?: string;
  desconto?: number;
}

export interface ReciboServicoItem {
  id: string;
  nome: string;
  valor: number;
  detalhes?: string;
  armaModelo?: string;
  protocolo?: string;
  ordemId?: string;
  ordemNumero?: number;
  ordemData?: string;
  servicoOrigemId?: string;
  ehDesconto?: boolean;
}

export interface Recibo {
  id: string;
  numero: number;
  
  // Dados do Cliente
  clienteNome: string;
  clienteCPF: string;
  clienteContato?: string;
  
  // Valores e Serviços
  servicos: ReciboServicoItem[];
  valorTotal: number;
  
  // Referência Opcional (1 ou múltiplas O.S.)
  ordemId?: string;
  ordensVinculadas?: ReciboOrdemVinculada[];
  formaPagamento: FormaPagamento;
  observacoes: string;
  criadoPorNome?: string;
  usuarioId?: string;
  
  // Emitente (Dados Fixos)
  emitenteNome: string;
  emitenteCNPJ: string;
  
  // Datas
  criadoEm: string;
}

export interface FilaSincronizacao {
  id?: number;
  ordemId: string;
  operacao: 'criar' | 'atualizar' | 'deletar';
  tentativas: number;
  criadoEm: string;
}

export interface CategoriaServico {
  id: string;
  nome: string;
  calculaComoServico: boolean;
}

export type TipoConta = 'empresa' | 'cac_individual' | 'psicologa' | 'instrutor';

export interface DespachanteParceiro {
  id: string;
  nome: string;
  contato?: string;
}

export interface ClubeParceiro {
  id: string;
  nome: string;
  endereco?: string;
  taxaPistaDia: number;
  taxaCobradaPeloInstrutor: boolean;
}

export interface DadosEmpresa {
  id: string;
  nome: string;
  tipoConta: TipoConta;
  categoriasServico?: CategoriaServico[];
  clubeParceiroPadrao?: string;
  razaoSocialFantasia?: string;
  responsavelNome?: string;
  contatoTelefone?: string;
  endereco?: string;
  cnpj?: string;
  crp?: string;
  numeroIat?: string;
  validadeCredenciamento?: string;
  valorLaudoPadrao?: number;
  valorRetestePadrao?: number;
  valorAulaPadrao?: number;
  chavePix?: string;
  despachantesParceiros?: DespachanteParceiro[];
  clubesParceiros?: ClubeParceiro[];
  recursosLiberados?: string[];
  logoUrl?: string;
  mensagemAlertaCraf?: string;
  plano?: string;
  planoStatus?: string;
  frequenciaPagamento?: string;
  dataVencimento?: string;
  taxaImplementacaoPaga?: boolean;
  valorImplementacao?: number;
  valorAssinaturaPersonalizado?: number;
  isGratis?: boolean;
  limiteUsuariosStaff?: number;
  pushDiarioAtivo?: boolean;
  pushDiarioHorario?: string;
  alertaCr?: number;
  alertaCraf?: number;
  alertaGt?: number;
  alertaManejo?: number;
  alertaCrIbama?: number;
  ocultarIbama?: boolean;
}

export type ContextoAtivo = 'escritorio' | 'portal_saas';

export interface UsuarioGoogle {
  id: string;
  nome: string;
  email: string;
  fotoPerfil: string;
  accessToken: string;
  role: 'admin' | 'colaborador';
  permissoes?: string[];
  empresaId?: string;
  empresaNome?: string;
  tipoConta?: TipoConta;
  modulosAtivos?: string[];
  cpf?: string;
  contato?: string;
  dadosEmpresa?: DadosEmpresa;
  ehGestorPrincipal?: boolean;
  ehSocioPortal?: boolean;
  contextoAtivo?: ContextoAtivo;
}

export interface Empresa {
  id: string;
  nome: string;
  criadoEm: string;
}

// ─── Constantes ───────────────────────────────────────────────────────────

export const ATALHOS_SERVICO = [
  'Atualização de atividades',
  'Atualização de dados pessoais',
  'Atualização de endereço',
  'Autorização de aquisição de arma de fogo (pedido de compra)',
  'Cancelamento de CR',
  'Concessão de CR para pessoa física - Atirador',
  'Concessão de CR para pessoa física - Caçador',
  'Guia de Tráfego',
  'IBAMA - Emissão de CR',
  'IBAMA - Emissão de Autorização de manejo',
  'IBAMA - Declaração de acesso a propriedade',
  'Inclusão de 2º endereço',
  'Renovação de CR',
  'Renovação de CRAF',
  'Solicitação de CRAF (apostilamento de arma)',
  'Transferência entre acervos (mudança de acervo)',
  'Progressão de nível',
  'Transferência CAC x CAC',
  'Pasta de documentos personalizada',
  'Outros',
] as const;

export const CANAIS_ATENDIMENTO: CanalAtendimento[] = [
  'WhatsApp',
  'Presencial',
  'Ligação',
  'E-mail',
  'Outro',
];

export const FORMAS_PAGAMENTO: FormaPagamento[] = [
  'PIX',
  'Dinheiro',
  'Cartão de Crédito (Stone)',
  'Cartão de Débito (Stone)',
  'Cartão de Crédito (Infinity)',
  'Cartão de Débito (Infinity)',
  'Transferência',
  'A Combinar',
  'Pendente',
  'Crédito de Cliente',
];

export const STATUS_OS: StatusOS[] = [
  'Aguardando Pagamento',
  'Parcialmente Pago',
  'Gratuidade',
  'Pago',
];

export const STATUS_ORCAMENTO: StatusOrcamento[] = [
  'Pendente',
  'Aprovado',
  'Recusado',
];

export const STATUS_EXECUCAO_SERVICO: StatusExecucaoServico[] = [
  'Não Iniciado',
  'Iniciado — Montando Processo',
  'Aguardando Documentos',
  'Aguardando Etapa / Programado',
  'Protocolado — Ag. PF',
  'Concluído',
  'Cancelado / Não Executado',
];

export interface PagamentoItem {
  id: string;
  valor: number;
  metodo: FormaPagamento;
  data: string;
}

export type TipoAgendamento = 'Psicológico' | 'Tiro';
export type StatusPagamentoAgendamento = 'pendente' | 'pago' | 'cortesia';
export type TipoAtendimentoTiro = 'laudo_pf' | 'reteste';
export type ResultadoLaudoTiro = 'pendente' | 'apto' | 'inapto';

export interface Agendamento {
  id: string;
  tipo: TipoAgendamento;
  clienteNome: string;
  clienteCPF: string;
  clienteContato: string;
  clienteEndereco: string;
  arma: string;
  data: string; // YYYY-MM-DD
  horario: string;
  local: string;
  profissional: string;
  valor: number;
  dataPsicologico?: string;
  horarioPsicologico?: string;
  confirmado: boolean;
  confirmadoColaborador?: boolean;
  despachante?: string;
  usuarioId?: string;
  status?: 'pendente' | 'realizado' | 'nao_compareceu';
  statusPagamento?: StatusPagamentoAgendamento;
  formaPagamento?: string;
  valorPago?: number;
  dataPagamento?: string; // YYYY-MM-DD
  observacaoPagamento?: string;
  concluidoEm?: string;
  taxaPista?: number;
  taxaPistaRepasse?: boolean;
  tipoAtendimento?: TipoAtendimentoTiro;
  resultadoLaudo?: ResultadoLaudoTiro;
  laudoEmitido?: boolean;
  laudoEmitidoEm?: string;
  agendadoDpaBase?: boolean;
  agendadoDpaBaseEm?: string;
  criadoEm: string;
}

export interface Perfil {
  id: string; // Google sub
  nome: string;
  email: string;
  cpf?: string;
  contato?: string;
  role: 'admin' | 'colaborador';
  ativo: boolean;
  statusPagamento: 'em_dia' | 'atrasado' | 'pendente';
  criadoEm: string;
}
export interface NotificacaoSistema {
  id: string;
  titulo: string;
  mensagem: string;
  lida: boolean;
  tipo: 'info' | 'sucesso' | 'alerta';
  link?: string;
  criadoEm: string;
}

export interface Lembrete {
  id: string;
  titulo: string;
  descricao?: string;
  data: string;     // YYYY-MM-DD
  horario?: string; // HH:mm
  concluido: boolean;
  prioridade: 'baixa' | 'media' | 'alta';
  clienteId?: string;
  clienteNome?: string;
  usuarioId: string;
  criadoEm: string;
}

export interface CreditoCliente {
  id: string;
  clienteId: string;
  tipo: 'entrada' | 'saida';
  valor: number;
  descricao: string;
  origemId?: string;
  criadoPorNome?: string;
  criadoEm: string;
}

export interface ModeloDeclaracao {
  id: string;
  titulo: string;
  texto: string;
  empresaId: string;
  criadoEm: string;
}

export interface OpcaoArma {
  id: string;
  empresaId: string;
  tipo: 'modelo' | 'calibre' | 'fabricante' | 'clube';
  nome: string;
  tipoArma?: string;
  criadoEm?: string;
}

export interface ItemCatalogoArma {
  tipo: string;
  fabricante: string;
  modelo: string;
  calibrePadrao?: string;
}

export interface LocalLaudo {
  id: string;
  empresaId: string;
  nome: string;
  taxaPistaDia?: number;
  ativo: boolean;
  criadoEm: string;
}

export interface ProfissionalLaudo {
  id: string;
  empresaId: string;
  nome: string;
  tipo: 'Tiro' | 'Psicológico';
  locaisIds: string[];
  valorLaudo?: number;
  ativo: boolean;
  criadoEm: string;
}



export type ModeloCalculoColaborador = 'mensal_proporcional' | 'diaria' | 'horista';
export type DivisorMensalColaborador = 'dias_uteis' | '30_dias';
export type StatusDiaPonto = 'trabalhado' | 'parcial' | 'falta_descontada' | 'falta_abonada' | 'folga_feriado';
export type StatusFechamentoColaborador = 'rascunho' | 'aguardando_nf' | 'nf_enviada' | 'pago';

export interface ColaboradorContrato {
  id: string;
  empresaId: string;
  usuarioEmail?: string;
  nome: string;
  cpfCnpj?: string;
  contato?: string;
  chavePix?: string;
  cargoFuncao: string;
  dataInicio: string; // YYYY-MM-DD
  modeloCalculo: ModeloCalculoColaborador;
  divisorMensal: DivisorMensalColaborador;
  valorBase: number;
  cargaHorariaDiariaMin: number; // ex: 480 (8h)
  horarioEntradaPadrao: string; // HH:mm
  horarioIntervaloInicioPadrao: string; // HH:mm
  horarioIntervaloFimPadrao: string; // HH:mm
  horarioSaidaPadrao: string; // HH:mm
  diasSemanaTrabalho: number[]; // [1,2,3,4,5]
  exigeFotoPonto: boolean;
  exigeGpsPonto: boolean;
  ativo: boolean;
  observacoes?: string;
  criadoEm: string;
  atualizadoEm?: string;
}

export interface RegistroPontoColaborador {
  id: string;
  empresaId: string;
  colaboradorId: string;
  colaboradorEmail?: string;
  colaboradorNome: string;
  data: string; // YYYY-MM-DD
  statusDia: StatusDiaPonto;
  horaEntrada?: string;
  horaIntervaloIda?: string;
  horaIntervaloVolta?: string;
  horaSaida?: string;
  minutosTrabalhados: number;
  minutosEsperados: number;
  minutosSaldo: number;
  fotoEntradaUrl?: string;
  fotoSaidaUrl?: string;
  latEntrada?: number;
  lngEntrada?: number;
  distanciaEntradaMetros?: number;
  latSaida?: number;
  lngSaida?: number;
  distanciaSaidaMetros?: number;
  origemRegistro: 'eletronico' | 'ajuste_gestor';
  observacao?: string;
  criadoEm: string;
  atualizadoEm?: string;
}

export interface FechamentoColaborador {
  id: string;
  empresaId: string;
  colaboradorId: string;
  colaboradorNome: string;
  dataInicioPeriodo: string; // YYYY-MM-DD
  dataFimPeriodo: string; // YYYY-MM-DD
  diasUteisPeriodo: number;
  diasTrabalhados: number;
  diasFaltasDescontadas: number;
  diasFaltasAbonadas: number;
  minutosTrabalhadosTotal: number;
  minutosEsperadosTotal: number;
  valorBaseProporcional: number;
  valorDescontosAusenciasHoras: number;
  valorHorasExtras: number;
  valorComissoesOs: number;
  valorAjudaCusto: number;
  valorAdiantamentos: number;
  valorAjusteManual?: number; // Ajuste manual discricionário do gestor (+ ou - R$)
  motivoAjusteManual?: string; // Justificativa obrigatória do ajuste
  valorLiquidoFinal: number;
  numeroNf?: string;
  dataEmissaoNf?: string;
  notaFiscalUrl?: string;
  comprovantePagamentoUrl?: string;
  despesaId?: string;
  status: StatusFechamentoColaborador;
  observacoes?: string;
  snapshotPonto?: RegistroPontoColaborador[];
  criadoEm: string;
  atualizadoEm?: string;
}

export type StatusVale = 'pendente' | 'confirmado_eletronico' | 'assinado_manual' | 'recusado';

export interface ValeColaborador {
  id: string;
  empresaId: string;
  colaboradorId?: string;
  colaboradorNome: string;
  colaboradorCpf?: string;
  usuarioEmail?: string;
  valor: number;
  dataAdiantamento: string; // YYYY-MM-DD
  formaPagamento: 'PIX' | 'Dinheiro' | 'Transferência' | 'Outro';
  motivo: string;
  comprovanteGestorUrl?: string;
  status: StatusVale;
  confirmadoEm?: string; // ISO datetime
  confirmadoPorEmail?: string;
  hashAutenticacao?: string;
  assinaturaBase64?: string;
  reciboAssinadoUrl?: string;
  observacoes?: string;
  criadoPorNome?: string;
  criadoEm: string;
  atualizadoEm?: string;
}

// ─── Armas à Venda (Consignados / Vitrine) ──────────────────────────────────

export type StatusArmaVenda =
  | 'disponivel'
  | 'reservada'
  | 'em_transferencia'
  | 'vendida'
  | 'devolvida';

export interface ArmaVenda {
  id: string;
  empresaId: string;
  clienteId?: string;
  proprietarioNome: string;
  proprietarioTelefone?: string;
  proprietarioCpf?: string;
  proprietarioCr?: string;
  tipo: string;
  fabricante: string;
  modelo: string;
  calibre: string;
  numeroSerie?: string;
  sigmaSinarm?: string;
  numeroCraf?: string;
  crafValidade?: string;
  capacidade?: string;
  acabamento?: string;
  comprimentoCano?: string;
  estadoConservacao: string;
  quantidadeCarregadores?: number;
  acessorios?: string;
  localArma: 'proprietario' | 'loja_custodia';
  fotos: string[];
  fotoPrincipal?: string;
  valorCliente: number;
  comissaoTipo: 'percentual' | 'fixo';
  comissaoValor: number;
  valorAnunciado: number;
  lucroEstimado: number;
  status: StatusArmaVenda;
  observacoesInternas?: string;
  anuncioTitulo?: string;
  anuncioDescricao?: string;
  compradorNome?: string;
  compradorTelefone?: string;
  compradorCpf?: string;
  dataVenda?: string;
  ordemServicoId?: string;
  criadoPorNome?: string;
  criadoEm: string;
  atualizadoEm?: string;
}

export type ModoOperacaoIA = 'copiloto' | 'automatico' | 'fora_expediente' | 'desativado';
export type StatusWhatsApp = 'desconectado' | 'conectando' | 'conectado' | 'erro';
export type RemetenteMensagemIA = 'cliente' | 'atendente' | 'ia_sugestao';
export type StatusMensagemIA = 'enviado' | 'pendente_aprovacao' | 'aprovado' | 'descartado';

export interface OpcaoMenuIA {
  id: string;
  numero: string; // Ex: "1", "2", "3" (no seu respectivo nível)
  titulo: string; // Ex: "Processos na Polícia Federal", "Processo de concessão de CR"
  tipo: 'sub_menu' | 'consulta_os' | 'agendamento_laudos' | 'falar_atendente' | 'resposta_direta';
  resposta?: string; // Texto que a IA manda quando este item for folha ou mensagem de orientação
  subOpcoes?: OpcaoMenuIA[]; // Camadas filhas recursivas (Camada 2, Camada 3, Camada 4, Camada N...)!
  direcionarAtendente?: boolean;
  atendenteIdDestino?: string;
  ativo?: boolean;
}

// Mantido para compatibilidade retroativa
export type SubOpcaoMenuIA = OpcaoMenuIA;

export interface AtendenteIA {
  id: string;
  nome: string;
  telefone?: string;
  setor: string;
  ativo: boolean;
  padrao: boolean;
  mensagemApresentacao?: string;
}

export interface TriagemCliente {
  remoteJid: string;
  clienteNome?: string;
  cpf?: string;
  ehNovoCliente?: boolean;
  numeroDiferenteDoCadastro?: boolean;
  telefoneCadastrado?: string;
  identificadoPor?: 'telefone' | 'cpf' | 'nome' | null;
  opcaoEscolhida?: string;
  subOpcaoEscolhida?: string;
  caminhoCompleto?: string[]; // Histórico do caminho da árvore: ["1. Processos na Polícia Federal", "1. Concessão de CR", "3. Concessão para Caça e Tiro"]
  demandaResumo: string;
  atendenteDesignado?: string;
  atualizadoEm: string;
}

export interface SessaoMenuCliente {
  remoteJid: string;
  clienteNome?: string;
  cpf?: string;
  caminhoIds: string[]; // IDs dos nós selecionados: [id_nv1, id_nv2, id_nv3]
  caminhoTitulos: string[]; // Títulos acumulados
  etapa: 'menu' | 'aguardando_cpf' | 'concluido';
  atualizadoEm: string;
  atendenteDesignado?: string;
}

export interface ConfiguracaoIA {
  id?: string;
  empresaId: string;
  geminiApiKey?: string;
  modeloGemini: string; // 'gemini-1.5-flash', 'gemini-2.0-flash', etc.
  temperatura: number;
  whatsappStatus: StatusWhatsApp;
  whatsappInstancia?: string;
  whatsappApiUrl?: string;
  whatsappApiKey?: string;
  modoOperacao: ModoOperacaoIA;
  tomDeVoz: string;
  regrasNegocio: string;
  horarioInicio: string;
  horarioFim: string;
  diasAtendimento: string[];
  mensagemBoasVindas?: string;
  mensagemBoasVindasNovoCliente?: string;
  mensagemForaExpediente: string;
  menuOpcoes?: OpcaoMenuIA[];
  atendentes?: AtendenteIA[];
  criadoEm?: string;
  atualizadoEm?: string;
}

export interface PadraoTreinamentoIA {
  id: string;
  empresaId: string;
  categoria: string;
  perguntaGatilho: string;
  respostaPadrao: string;
  aprovado: boolean;
  origem: 'manual' | 'aprendido_chat';
  criadoEm: string;
}

export interface ConversaHistoricoIA {
  id: string;
  empresaId: string;
  clienteId?: string;
  telefone: string;
  clienteNome?: string;
  remetente: RemetenteMensagemIA;
  mensagem: string;
  status: StatusMensagemIA;
  metadata?: Record<string, any>;
  criadoEm: string;
}


// ─── Cursos, Aulas de Tiro e Treinamentos (Instrutor IAT) ───────────────────

export type ModalidadeCurso =
  | 'Aula Particular'
  | 'Curso em Grupo'
  | 'Treinamento Tático'
  | 'Clínica / Workshop'
  | 'Habitualidade';

export type StatusCurso = 'agendado' | 'em_andamento' | 'concluido' | 'cancelado';
export type StatusPagamentoAlunoCurso = 'pendente' | 'parcial' | 'pago' | 'cortesia';
export type PresencaAlunoCurso = 'pendente' | 'presente' | 'faltou';

export interface AlunoCurso {
  id: string;
  clienteId?: string;
  nome: string;
  cpf?: string;
  contato?: string;
  valorInscricao: number;
  taxaPista: number;
  valorPago: number;
  statusPagamento: StatusPagamentoAlunoCurso;
  formaPagamento?: string;
  dataPagamento?: string; // YYYY-MM-DD
  presenca: PresencaAlunoCurso;
  certificadoEmitido?: boolean;
  observacao?: string;
}

export interface CursoTreinamento {
  id: string;
  empresaId: string;
  usuarioId?: string;
  titulo: string;
  modalidade: ModalidadeCurso;
  data: string; // YYYY-MM-DD
  horario: string;
  local: string;
  armasCalibres?: string;
  vagas: number;
  valorPorAluno: number;
  taxaPistaPorAluno: number;
  taxaPistaRepasse: boolean;
  custosExtras: number;
  descricaoCustos?: string;
  status: StatusCurso;
  concluidoEm?: string;
  observacoes?: string;
  alunos: AlunoCurso[];
  criadoEm: string;
  atualizadoEm?: string;
}
