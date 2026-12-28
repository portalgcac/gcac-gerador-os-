// src/services/manualUsuarioIAService.ts
// Mapeia as funcionalidades REAIS de cada perfil/módulo do Portal G-CAC e invoca
// a Edge Function segura "gerar-manual-usuario" para gerar um manual personalizado com IA.
import { supabase } from '../db/supabase';

export type TipoContaManual = 'psicologa' | 'instrutor' | 'empresa' | 'cac_individual';

export interface DestinatarioManual {
  usuarioId?: string;
  empresaId?: string;
  nome: string;
  email: string;
  role: 'admin' | 'colaborador';
  permissoes: string[];
  empresaNome: string;
  tipoConta: TipoContaManual;
  recursosEmpresa?: string[];
  observacoesAdmin?: string;
}

export interface FuncaoModuloManual {
  slug: string;
  menu: string;
  titulo: string;
  descricao: string;
  recursos: string[];
}

export interface CapituloManualGerado {
  titulo: string;
  resumo: string;
  passos: string[];
  dicaPratica: string;
}

export interface DuvidaManualGerada {
  pergunta: string;
  resposta: string;
}

export interface ManualPersonalizadoGerado {
  tituloManual: string;
  subtitulo: string;
  mensagemBoasVindas: string;
  primeiroAcesso: string[];
  capitulos: CapituloManualGerado[];
  rotinaSugerida: string[];
  duvidasFrequentes: DuvidaManualGerada[];
  modeloUtilizado?: string;
  geradoPorIA?: boolean;
}

export function obterLabelTipoConta(tipoConta: string): string {
  switch (tipoConta) {
    case 'psicologa':
      return 'Psicóloga Credenciada PF';
    case 'instrutor':
      return 'Instrutor de Tiro (IAT)';
    case 'cac_individual':
      return 'Atirador / CAC Individual';
    default:
      return 'Despachante Bélico / Escritório';
  }
}

/**
 * Catálogo fiel de todas as funcionalidades reais disponíveis por perfil + módulo no Portal G-CAC.
 * Serve como fonte da verdade (grounding) para a IA nunca inventar telas ou botões inexistentes.
 */
export function mapearFuncoesLiberadasUsuario(dest: DestinatarioManual): {
  funcoes: FuncaoModuloManual[];
  especiais: string[];
  cargoLabel: string;
} {
  const perms = dest.permissoes || [];
  const ehAdmin = dest.role === 'admin';
  const ehContador =
    !ehAdmin && (perms.includes('contabilidade') || perms.includes('modulo_contabilidade'));

  const temModulo = (slug: string, chavesGranulares: string[] = []): boolean => {
    if (ehAdmin) return true;
    if (perms.includes(slug)) return true;
    return chavesGranulares.some((k) =>
      k.endsWith('*')
        ? perms.some((p) => p.startsWith(k.slice(0, -1)))
        : perms.includes(k)
    );
  };

  const funcoes: FuncaoModuloManual[] = [];
  const especiais: string[] = [];

  if (dest.tipoConta === 'psicologa') {
    if (temModulo('agendamentos', ['modulo_agendamentos'])) {
      funcoes.push({
        slug: 'agendamentos',
        menu: 'Agendamentos de Laudos',
        titulo: 'Agenda de Avaliações Psicológicas (PF)',
        descricao:
          'Controle completo dos agendamentos de Laudo de Aptidão Psicológica para Manuseio de Arma de Fogo, com calendário visual, pauta impressa e fechamento do dia.',
        recursos: [
          'Calendário mensal interativo com marcação de dias agendados e botão "+ Agendar neste dia" em datas livres ou já ocupadas',
          'Novo Agendamento vinculando candidato já cadastrado (ou cadastro rápido), horário, despachante indicador e valor do laudo',
          'Impressão em PDF da Pauta do Dia (folha A4 ordenada por horário com nome, CPF, despachante e checklist para conferência presencial)',
          'Fechamento do Dia em lote para marcar cada candidato como Concluído (registrando a forma de pagamento) ou Não Compareceu (Falta) com opção de reagendar',
          'Controle de antecedência para repasse dos agendamentos à Polícia Federal',
        ],
      });
    }

    if (temModulo('clientes', ['modulo_clientes'])) {
      funcoes.push({
        slug: 'clientes',
        menu: 'Meus Clientes',
        titulo: 'Cadastro de Candidatos / Clientes (com Leitura de CNH/RG por IA)',
        descricao:
          'Cadastro enxuto e consulta rápida de candidatos para avaliação psicológica, com leitura automática de documento pessoal.',
        recursos: [
          'Cadastro Rápido com Nome Completo, CPF e Contato/WhatsApp (opcional)',
          'Leitura Automática por IA: clique em "Ler CNH / RG (PDF ou Foto)" ou "Tirar Foto" pelo celular para o sistema ler CNH Digital (PDF), RG antigo ou Nova CIN (JPG/PNG) e preencher Nome e CPF automaticamente',
          'Armazenamento privado do documento pessoal (CNH/RG) com visualização segura direto na ficha do candidato',
          'Busca instantânea por nome ou CPF e histórico de laudos psicológicos daquele candidato',
        ],
      });
    }

    if (temModulo('financeiro', ['fin_*'])) {
      funcoes.push({
        slug: 'financeiro',
        menu: 'Financeiro',
        titulo: 'Financeiro da Clínica',
        descricao:
          'Acompanhamento de entradas recebidas, valores a receber, faltas, ranking por despachante parceiro, despesas e lucro líquido.',
        recursos: [
          'Resumo financeiro por período com Total Recebido, A Receber, Faltas, Despesas e Lucro Líquido',
          'Detalhamento por forma de pagamento (PIX, Dinheiro, Cartão) e Ranking por Despachante Parceiro',
          'Lançamento de despesas da clínica e exportação de relatório em Excel',
        ],
      });
    }

    if (temModulo('config', ['config_*'])) {
      funcoes.push({
        slug: 'config',
        menu: 'Configurações',
        titulo: 'Configurações da Clínica & Parceiros',
        descricao:
          'Personalização dos dados da clínica, despachantes parceiros e notificações no celular.',
        recursos: [
          'Cadastro de Despachantes Parceiros para facilitar seleção nos agendamentos e ranking financeiro',
          'Configuração do valor padrão do laudo, dados da clínica e upload da logomarca (usada na Pauta do Dia em PDF)',
          'Ativação de notificações Push no celular com liberdade para escolher o horário preferido (entre 07:00 e 22:30) ou desativar o lembrete diário de Fechamento do Dia',
        ],
      });
    }

    if (ehAdmin || perms.includes('excluir_registros')) {
      especiais.push('Autorizado(a) a excluir agendamentos ou lançamentos quando necessário');
    } else {
      especiais.push('Modo seguro: sem permissão de exclusão definitiva de registros (para evitar perdas acidentais)');
    }
  } else if (dest.tipoConta === 'instrutor') {
    if (temModulo('agendamentos', ['modulo_agendamentos'])) {
      funcoes.push({
        slug: 'agendamentos',
        menu: 'Agendamentos de Laudos',
        titulo: 'Agenda de Laudos de Capacidade Técnica de Tiro (IAT)',
        descricao:
          'Organização dos agendamentos de testes de tiro no clube/estande, com pauta do dia e registro de realização.',
        recursos: [
          'Calendário interativo com visualização diária/mensal e botão "+ Agendar neste dia"',
          'Registro de clube/local, horário, despachante parceiro, espécie/calibre e valor do laudo',
          'Impressão da Pauta do Dia em PDF para levar ao estande e controle de conclusão/faltas',
        ],
      });
    }

    if (temModulo('cursos', ['modulo_cursos'])) {
      funcoes.push({
        slug: 'cursos',
        menu: 'Cursos & Treinamentos',
        titulo: 'Gestão de Cursos, Turmas & Certificados',
        descricao:
          'Criação e gerenciamento de turmas de cursos de tiro, inscrições de alunos, pagamentos e certificados.',
        recursos: [
          'Cadastro de cursos e turmas com data, local, vagas e valor',
          'Inscrição rápida de alunos, controle de presença e pagamento',
          'Emissão de documentos/PDFs das turmas e histórico por aluno',
        ],
      });
    }

    if (temModulo('clientes', ['modulo_clientes'])) {
      funcoes.push({
        slug: 'clientes',
        menu: 'Meus Clientes',
        titulo: 'Cadastro de Alunos / Candidatos (com Leitura de CNH/RG por IA)',
        descricao:
          'Cadastro rápido de alunos e candidatos para laudos de tiro e cursos, com preenchimento automático por documento.',
        recursos: [
          'Cadastro rápido com Nome, CPF e WhatsApp',
          'Leitura Automática por IA de CNH Digital (PDF) ou foto do RG/CIN (JPG/PNG) preenchendo os dados e salvando o documento em armazenamento privado',
          'Histórico de laudos de tiro e participação do aluno',
        ],
      });
    }

    if (temModulo('financeiro', ['fin_*'])) {
      funcoes.push({
        slug: 'financeiro',
        menu: 'Financeiro',
        titulo: 'Financeiro (Laudos & Cursos)',
        descricao:
          'Controle de recebimentos de laudos de tiro e cursos, valores pendentes, despesas e lucro líquido.',
        recursos: [
          'Visão consolidada de entradas, a receber, despesas e saldo líquido',
          'Ranking por despachante parceiro e exportação em planilha Excel',
        ],
      });
    }

    if (temModulo('config', ['config_*'])) {
      funcoes.push({
        slug: 'config',
        menu: 'Configurações',
        titulo: 'Configurações do Instrutor',
        descricao:
          'Personalização dos dados do IAT, clubes de atuação, valores padrão e alertas Push.',
        recursos: [
          'Cadastro de clubes/estandes, despachantes parceiros e valores de laudos',
          'Upload da logomarca e ativação de notificações Push no celular com escolha livre do horário do lembrete diário (07:00 às 22:30) ou opção de desativar',
        ],
      });
    }

    if (ehAdmin || perms.includes('excluir_registros')) {
      especiais.push('Autorizado(a) a excluir registros quando necessário');
    } else {
      especiais.push('Modo seguro: sem permissão de exclusão definitiva de registros');
    }
  } else {
    // Perfil Despachante / Escritório
    if (temModulo('painel', ['dash_*'])) {
      funcoes.push({
        slug: 'painel',
        menu: 'Painel',
        titulo: 'Painel Inicial (Dashboard & Radar de Vencimentos)',
        descricao:
          'Visão executiva do escritório com resumo diário, gargalos operacionais e alertas de vencimento de CR, CRAF, GT e Manejo IBAMA.',
        recursos: [
          'Resumo Diário e Semanal da operação (O.S. abertas, protocoladas, concluídas e laudos)',
          'Radar de Vencimentos e Fila de Cobertura de documentos (CR, CRAF, GT e Manejo)',
          'Atalhos rápidos para acompanhar gargalos e O.S. paradas',
        ],
      });
    }

    if (temModulo('rotina', ['dash_atencao_diaria'])) {
      funcoes.push({
        slug: 'rotina',
        menu: 'Rotina Diária',
        titulo: 'Rotina Diária & Acompanhamento de Processos',
        descricao:
          'Fila organizada das etapas pendentes de protocolo, conferência na Polícia Federal e serviços em espera.',
        recursos: [
          'Visualização de processos pendentes de protocolo e aguardando Polícia Federal',
          'Motivo da etapa em espera visível por cliente e atualização rápida de status',
        ],
      });
    }

    if (temModulo('clientes', ['modulo_clientes', 'modulo_clientes_cac'])) {
      funcoes.push({
        slug: 'clientes',
        menu: 'Meus Clientes',
        titulo: 'Cadastro de Clientes, Acervo & Leitura de CNH/RG por IA',
        descricao:
          'Gestão completa dos clientes CAC, acervo de armas, certidões, saldo haver e leitura automática de documentos.',
        recursos: [
          'Cadastro com Leitura Automática de CNH (PDF) ou RG/CIN (foto 1 ou 2 lados) por IA preenchendo Nome, CPF, RG, Nascimento e Filiação e salvando em cofre privado',
          'Aba Acervo & Docs: cadastro de armas por tipo/modelo, importação em lote de PDFs (CR, CRAF, GT e Manejo IBAMA) para alimentar o Radar de Vencimentos',
          'Aba Certidões Criminais, Conta Corrente / Saldo Haver (encontro de contas) e acesso rápido à senha GOV.BR',
        ],
      });
    }

    if (temModulo('ordens', ['modulo_ordens'])) {
      funcoes.push({
        slug: 'ordens',
        menu: 'Ordens de Serviço',
        titulo: 'Ordens de Serviço (O.S.)',
        descricao:
          'Abertura, acompanhamento de execução por serviço, registro de protocolos na Polícia Federal/IBAMA e emissão de PDF.',
        recursos: [
          'Abertura de O.S. com cálculo automático de valor Particular vs. Filiado e Taxa PF',
          'Controle individual por serviço (protocolo, status de execução, vínculo com arma e motivo de espera)',
          'Registro de pagamentos (incluindo baixa com Crédito/Haver) e emissão de O.S. em PDF',
        ],
      });
    }

    if (temModulo('orcamentos', ['modulo_orcamentos'])) {
      funcoes.push({
        slug: 'orcamentos',
        menu: 'Orçamentos',
        titulo: 'Orçamentos Comerciais',
        descricao:
          'Geração rápida de orçamentos em PDF com tabela particular/filiado e conversão direta em Ordem de Serviço.',
        recursos: [
          'Criação de orçamento com envio em PDF para o cliente via WhatsApp',
          'Aprovação e conversão em O.S. com 1 clique sem redigitar dados',
        ],
      });
    }

    if (temModulo('agendamentos', ['modulo_agendamentos'])) {
      funcoes.push({
        slug: 'agendamentos',
        menu: 'Agendamentos de Laudos',
        titulo: 'Agendamentos de Laudos (Tiro e Psicológico)',
        descricao:
          'Coordenação de agendamentos com psicólogos e instrutores credenciados e confirmação com o cliente.',
        recursos: [
          'Calendário de laudos de tiro e psicológico com cálculo de taxa de pista por clube/dia',
          'Envio de confirmação estruturada para o cliente pelo WhatsApp',
        ],
      });
    }

    if (temModulo('recibos', ['modulo_recibos'])) {
      funcoes.push({
        slug: 'recibos',
        menu: 'Recibos',
        titulo: 'Emissão de Recibos',
        descricao:
          'Emissão e histórico de recibos vinculados às O.S. e pagamentos recebidos.',
        recursos: [
          'Geração de recibo em PDF com assinatura e vínculo automático às O.S. quitadas',
        ],
      });
    }

    if (temModulo('agenda', ['dash_lembretes'])) {
      funcoes.push({
        slug: 'agenda',
        menu: 'Agenda / Lembretes',
        titulo: 'Agenda & Lembretes da Equipe',
        descricao:
          'Organização de lembretes internos, prazos de retorno e tarefas da equipe.',
        recursos: [
          'Criação de lembretes com data e prioridade e marcação de conclusão',
        ],
      });
    }

    if (temModulo('financeiro', ['fin_*'])) {
      funcoes.push({
        slug: 'financeiro',
        menu: 'Financeiro',
        titulo: 'Controle Financeiro',
        descricao:
          'Gestão de entradas, despesas PJ, comissões, vales e exportação financeira.',
        recursos: [
          'Visão de entradas, pendências, despesas e saldo líquido',
          'Exportação de relatórios e controle de pagamentos',
        ],
      });
    }

    if (temModulo('contabilidade', ['modulo_contabilidade'])) {
      funcoes.push({
        slug: 'contabilidade',
        menu: 'Contabilidade',
        titulo: 'Painel Contábil & Fiscal',
        descricao:
          'DRE, acompanhamento fiscal e relatórios prontos para o contador.',
        recursos: [
          'Resumo contábil mensal, teto MEI/ME e exportação de relatórios fiscais',
        ],
      });
    }

    if (temModulo('ponto', ['fin_gestao_colaboradores'])) {
      funcoes.push({
        slug: 'ponto',
        menu: 'Registro de Ponto',
        titulo: 'Registro de Ponto & Jornada',
        descricao:
          'Registro diário de jornada de trabalho e acompanhamento de horas/apuração.',
        recursos: [
          'Marcação rápida de entrada/saída e histórico do período',
        ],
      });
    }

    if (temModulo('relatorios')) {
      funcoes.push({
        slug: 'relatorios',
        menu: 'Relatórios',
        titulo: 'Relatórios Gerenciais',
        descricao:
          'Filtros avançados de serviços, processos e exportação para Excel.',
        recursos: [
          'Relatórios filtráveis por período, status, serviço e cliente com exportação em planilha',
        ],
      });
    }

    if (temModulo('config', ['config_*'])) {
      funcoes.push({
        slug: 'config',
        menu: 'Configurações',
        titulo: 'Configurações do Escritório',
        descricao:
          'Tabela de preços (particular, filiado e taxa PF), clubes, modelos de armas e notificações.',
        recursos: [
          'Tabela de Serviços e Preços com desconto percentual de filiado e emissão em PDF',
          'Configuração de modelos de armas por tipo, alertas automáticos e notificações Push no celular com horário personalizável (07:00 às 22:30) ou opção de desativar',
        ],
      });
    }

    if (ehAdmin) {
      especiais.push('Administrador do escritório: acesso completo a todos os módulos e gestão da equipe');
    } else {
      if (perms.includes('fat_geral')) especiais.push('Acesso à visualização do Faturamento Geral');
      if (perms.includes('excluir_registros')) especiais.push('Autorizado(a) a excluir registros');
      if (perms.includes('fin_gestao_colaboradores')) especiais.push('Gestão de ponto e apuração de colaboradores');
    }
  }

  const cargoLabel = ehAdmin
    ? dest.tipoConta === 'psicologa'
      ? 'Administradora (Psicóloga Titular)'
      : dest.tipoConta === 'instrutor'
        ? 'Administrador (Instrutor Titular)'
        : 'Administrador(a)'
    : ehContador
      ? 'Contabilidade / Fiscal'
      : dest.tipoConta === 'psicologa'
        ? 'Colaboradora (Recepção / Apoio da Clínica)'
        : dest.tipoConta === 'instrutor'
          ? 'Colaborador(a) (Apoio do Instrutor)'
          : 'Colaborador(a) Operacional';

  return { funcoes, especiais, cargoLabel };
}

/**
 * Gera um manual fallback 100% fiel caso a IA esteja temporariamente indisponível.
 */
export function montarManualFallbackLocal(dest: DestinatarioManual): ManualPersonalizadoGerado {
  const { funcoes, cargoLabel } = mapearFuncoesLiberadasUsuario(dest);
  const perfilLabel = obterLabelTipoConta(dest.tipoConta);
  const urlPortal = typeof window !== 'undefined' ? window.location.origin : 'https://portalgcac.com.br';

  return {
    tituloManual: `Manual de Instruções — ${perfilLabel}`,
    subtitulo: `Guia personalizado para ${dest.nome} (${dest.empresaNome})`,
    mensagemBoasVindas: `Olá, ${dest.nome}! Seja bem-vindo(a) ao Portal G-CAC na conta ${dest.empresaNome}. Este manual foi preparado sob medida para o seu perfil (${cargoLabel}) contendo apenas os recursos liberados no seu acesso, para que você comece a usar o sistema com segurança e agilidade já no primeiro dia.`,
    primeiroAcesso: [
      `Acesse o Portal G-CAC pelo navegador do computador ou celular em: ${urlPortal}`,
      `Clique em "Entrar com Google" e selecione exatamente o e-mail autorizado: ${dest.email}.`,
      'No celular Android (Chrome): toque nos 3 pontinhos do navegador e escolha "Adicionar à tela inicial" para usar como aplicativo.',
      'No iPhone (Safari): toque no botão Compartilhar (quadrado com seta para cima) e selecione "Adicionar à Tela de Início".',
    ],
    capitulos: funcoes.map((f) => ({
      titulo: f.titulo,
      resumo: f.descricao,
      passos: f.recursos.length > 0 ? f.recursos : [f.descricao],
      dicaPratica: `Acesse sempre pelo menu lateral "${f.menu}" para manter os registros atualizados em tempo real.`,
    })),
    rotinaSugerida:
      dest.tipoConta === 'psicologa'
        ? [
            'Início do dia: abra "Agendamentos de Laudos" e imprima a Pauta do Dia em PDF para conferência presencial dos candidatos.',
            'Durante o expediente: cadastre novos candidatos usando a Leitura Automática de CNH/RG (PDF ou foto) para evitar erros de digitação de CPF.',
            'Final do dia: realize o Fechamento do Dia marcando quem compareceu/pagou e quem faltou (você pode ajustar o horário do lembrete automático ou desativá-lo em Configurações).',
          ]
        : dest.tipoConta === 'instrutor'
          ? [
              'Início do dia: revise os laudos de tiro e turmas do dia em "Agendamentos de Laudos" e "Cursos & Treinamentos".',
              'Durante o atendimento: cadastre novos alunos enviando a CNH ou RG pelo leitor automático com IA.',
              'Final do dia: atualize o status dos laudos concluídos e pendências.',
            ]
          : [
              'Início do dia: verifique prioridades e prazos no painel inicial ou na Rotina Diária.',
              'Durante o atendimento: cadastre novos clientes pelo leitor automático de CNH/RG e registre cada andamento nas Ordens de Serviço.',
              'Final do dia: revise protocolos pendentes e pagamentos registrados.',
            ],
    duvidasFrequentes: [
      {
        pergunta: 'Não consigo entrar no sistema com minha conta Google. O que verificar?',
        resposta: `Confirme se está selecionando exatamente o e-mail cadastrado (${dest.email}). Se estiver logado em outro Gmail no navegador, troque a conta na tela do Google.`,
      },
      {
        pergunta: 'Posso usar pelo celular e pelo computador ao mesmo tempo?',
        resposta: 'Sim! Todos os dados ficam sincronizados em nuvem em tempo real entre computador, tablet e celular.',
      },
    ],
    geradoPorIA: false,
  };
}

/**
 * Chama a Edge Function segura "gerar-manual-usuario" para a IA redigir o manual personalizado.
 */
export async function gerarConteudoManualComIA(
  dest: DestinatarioManual
): Promise<ManualPersonalizadoGerado> {
  const { funcoes, especiais, cargoLabel } = mapearFuncoesLiberadasUsuario(dest);

  if (funcoes.length === 0) {
    throw new Error('Este usuário não possui nenhum módulo liberado para montar o manual.');
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData?.session?.access_token;

  if (!accessToken) {
    throw new Error('Sessão expirada. Faça login novamente.');
  }

  const urlPortal =
    typeof window !== 'undefined' && window.location.origin.startsWith('http')
      ? window.location.origin
      : 'https://portalgcac.com.br';

  const { data, error } = await supabase.functions.invoke('gerar-manual-usuario', {
    body: {
      empresaId: dest.empresaId,
      usuarioId: dest.usuarioId,
      destinatario: {
        nome: dest.nome,
        email: dest.email,
        role: dest.role,
        cargoLabel,
      },
      empresaNome: dest.empresaNome,
      tipoConta: dest.tipoConta,
      tipoContaLabel: obterLabelTipoConta(dest.tipoConta),
      urlPortal,
      funcoesDetalhadas: funcoes,
      permissoesEspeciais: especiais,
      observacoesAdmin: dest.observacoesAdmin?.trim() || '',
    },
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (error) {
    let detalhe = error.message || 'Falha ao consultar o gerador de manual com IA.';
    try {
      const ctx = (error as any)?.context;
      if (ctx && typeof ctx.json === 'function') {
        const bodyErr = await ctx.json();
        if (bodyErr?.erro) detalhe = bodyErr.erro;
      }
    } catch {
      // mantém detalhe padrão
    }
    throw new Error(detalhe);
  }

  if (!data?.ok || !data?.manual) {
    throw new Error(data?.erro || 'Resposta inválida da IA ao gerar manual.');
  }

  return {
    ...(data.manual as ManualPersonalizadoGerado),
    modeloUtilizado: data.modeloUtilizado,
    geradoPorIA: true,
  };
}
