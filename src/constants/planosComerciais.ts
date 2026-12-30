export type TipoPerfilLead = 'psicologa' | 'instrutor' | 'despachante' | 'cac_individual';
export type FrequenciaPlano = 'mensal' | 'semestral' | 'anual';
export type CodigoPlano = '.22LR' | 'Psicólogo PF' | 'Instrutor IAT' | '.357mag' | '.308win';

export interface DefinicaoPlanoComercial {
  codigo: CodigoPlano;
  nomeExibicao: string;
  subtitulo: string;
  perfil: TipoPerfilLead;
  badge?: string;
  corTema: 'purple' | 'amber' | 'blue' | 'green';
  precoMensal: number;
  precoSemestralTotal: number;
  precoSemestralEquiv: number;
  precoAnualTotal: number;
  precoAnualEquiv: number;
  valorSetup: number;
  descricaoSetup: string;
  limiteUsuariosStaff: number;
  descricaoCurta: string;
  destaques: string[];
  imagem?: string;
}

export const PLANOS_COMERCIAIS: Record<CodigoPlano, DefinicaoPlanoComercial> = {
  'Psicólogo PF': {
    codigo: 'Psicólogo PF',
    nomeExibicao: 'Psicólogo Credenciado PF',
    subtitulo: 'Plano Único Clínica',
    perfil: 'psicologa',
    badge: 'NOVO',
    corTema: 'purple',
    precoMensal: 59.9,
    precoSemestralTotal: 323.4,
    precoSemestralEquiv: 53.9,
    precoAnualTotal: 632.54,
    precoAnualEquiv: 52.71,
    valorSetup: 300,
    descricaoSetup: 'Taxa de instalação, configuração e 01 aula de instruções de uso',
    limiteUsuariosStaff: 3,
    descricaoCurta: 'Gestão completa de laudos psicológicos PF com leitor de CNH/RG por IA e até 2 recepções.',
    destaques: [
      'Calendário dedicado de Laudos Psicológicos PF',
      'Leitura automática de CNH / RG / CIN por IA + cofre privado LGPD',
      'Pauta do Dia em PDF A4 + Fechamento em lote (faltas e pagos)',
      'Despachantes parceiros + Ranking e Financeiro da Clínica (Excel)',
      'Titular + até 2 colaboradoras/recepção com permissões isoladas',
      'App PWA (iPhone/Android) + Push diário com horário personalizável',
      'Manual de Instruções em PDF personalizado com IA para sua equipe',
    ],
  },
  'Instrutor IAT': {
    codigo: 'Instrutor IAT',
    nomeExibicao: 'Instrutor de Tiro (IAT)',
    subtitulo: 'Plano Único IAT Pro',
    perfil: 'instrutor',
    badge: 'NOVO',
    corTema: 'amber',
    precoMensal: 69.9,
    precoSemestralTotal: 377.4,
    precoSemestralEquiv: 62.9,
    precoAnualTotal: 738.14,
    precoAnualEquiv: 61.51,
    valorSetup: 300,
    descricaoSetup: 'Taxa de instalação, configuração e 01 aula de instruções de uso',
    limiteUsuariosStaff: 3,
    descricaoCurta: 'Agenda de laudos de tiro, clubes/taxas de pista e módulo completo de Cursos & Turmas.',
    destaques: [
      'Calendário de Laudos de Capacidade Técnica PF + Pauta PDF A4',
      'Módulo completo de Cursos & Treinamentos (turmas, alunos e financeiro)',
      'Controle de Clubes/Estandes e Taxas de Pista por dia ou candidato',
      'Leitura automática de CNH / RG / CIN por IA + cofre privado LGPD',
      'Ranking por Despachante Parceiro + Financeiro completo (Excel)',
      'Titular + até 2 colaboradores com permissões isoladas',
      'App PWA + Push personalizável + Manual em PDF gerado por IA',
    ],
  },
  '.357mag': {
    codigo: '.357mag',
    nomeExibicao: 'Despachante Essencial (.357mag)',
    subtitulo: 'Até 4 usuários da equipe',
    perfil: 'despachante',
    badge: 'MAIS POPULAR',
    corTema: 'blue',
    precoMensal: 79.9,
    precoSemestralTotal: 431.4,
    precoSemestralEquiv: 71.9,
    precoAnualTotal: 843.74,
    precoAnualEquiv: 70.31,
    valorSetup: 1000,
    descricaoSetup: 'Taxa de instalação, configuração e aulas de instruções de uso',
    limiteUsuariosStaff: 4,
    descricaoCurta: 'CRM completo, O.S., Orçamentos, Recibos, Radar de Vencimentos e Financeiro PJ.',
    destaques: [
      'Até 4 usuários da equipe com controle granular de permissões',
      'CRM de clientes + Leitura automática de CNH/RG por IA',
      'Ordens de Serviço, Orçamentos, Recibos e Declarações em PDF',
      'Radar de Vencimentos (CR, CRAF, GT e IBAMA) + importador de PDFs',
      'Financeiro PJ completo, conta corrente/haver e exportação Excel',
      'App PWA + Push diário + Manual personalizado com IA',
    ],
    imagem: '/.357 mag.png',
  },
  '.308win': {
    codigo: '.308win',
    nomeExibicao: 'Despachante Pro (.308win)',
    subtitulo: 'Usuários ilimitados + IA WhatsApp',
    perfil: 'despachante',
    badge: 'ESCRITÓRIO PRO',
    corTema: 'blue',
    precoMensal: 129.9,
    precoSemestralTotal: 701.4,
    precoSemestralEquiv: 116.9,
    precoAnualTotal: 1371.74,
    precoAnualEquiv: 114.31,
    valorSetup: 1000,
    descricaoSetup: 'Taxa de instalação, configuração e aulas de instruções de uso',
    limiteUsuariosStaff: 9999,
    descricaoCurta: 'Tudo liberado, acessos ilimitados para equipe, módulo WhatsApp IA e suporte prioritário.',
    destaques: [
      'Usuários ilimitados para toda a equipe do escritório',
      'Tudo do plano Essencial (.357mag) liberado sem restrições',
      'Central de IA & WhatsApp integrada ao atendimento do escritório',
      'Ponto de colaboradores, comissões e módulo de contabilidade',
      'Suporte prioritário na implantação e operação diária',
    ],
    imagem: '/.308win.png',
  },
  '.22LR': {
    codigo: '.22LR',
    nomeExibicao: 'Atirador / CAC (.22LR)',
    subtitulo: 'Gestão Pessoal Offline-First',
    perfil: 'cac_individual',
    corTema: 'green',
    precoMensal: 29.9,
    precoSemestralTotal: 161.4,
    precoSemestralEquiv: 26.9,
    precoAnualTotal: 315.74,
    precoAnualEquiv: 26.31,
    valorSetup: 0,
    descricaoSetup: 'Sem taxa de instalação',
    limiteUsuariosStaff: 1,
    descricaoCurta: 'Controle pessoal do seu acervo, GTs, CR, CRAF e alertas de vencimento direto no celular.',
    destaques: [
      'Cadastro ilimitado de armas, CR, CRAF, GTs e documentos IBAMA',
      'Alertas automáticos de vencimento direto no celular (Push)',
      'Funcionamento offline-first (App PWA para iPhone e Android)',
      'Exportação organizada do acervo em PDF e Excel',
      'Vínculo opcional com seu despachante credenciado',
    ],
    imagem: '/.22LR.png',
  },
};

export const formatarMoedaBR = (valor: number): string =>
  valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const obterValorTotalPlano = (codigo: string, frequencia: FrequenciaPlano): number => {
  const plano = PLANOS_COMERCIAIS[codigo as CodigoPlano];
  if (!plano) return 0;
  if (frequencia === 'semestral') return plano.precoSemestralTotal;
  if (frequencia === 'anual') return plano.precoAnualTotal;
  return plano.precoMensal;
};

export const obterValorMensalEquivalente = (codigo: string, frequencia: FrequenciaPlano): number => {
  const plano = PLANOS_COMERCIAIS[codigo as CodigoPlano];
  if (!plano) return 0;
  if (frequencia === 'semestral') return plano.precoSemestralEquiv;
  if (frequencia === 'anual') return plano.precoAnualEquiv;
  return plano.precoMensal;
};

export const obterValorSetupPlano = (codigo: string): number => {
  const plano = PLANOS_COMERCIAIS[codigo as CodigoPlano];
  return plano ? plano.valorSetup : 0;
};

export const obterRotuloPerfil = (tipo?: string | null): string => {
  switch (tipo) {
    case 'psicologa':
      return 'Psicólogo Credenciado PF';
    case 'instrutor':
      return 'Instrutor de Tiro (IAT)';
    case 'cac_individual':
      return 'Atirador / CAC Individual';
    default:
      return 'Despachante Bélico';
  }
};

export const obterPlanoPadraoPorPerfil = (tipo: TipoPerfilLead): CodigoPlano => {
  switch (tipo) {
    case 'psicologa':
      return 'Psicólogo PF';
    case 'instrutor':
      return 'Instrutor IAT';
    case 'cac_individual':
      return '.22LR';
    default:
      return '.357mag';
  }
};
