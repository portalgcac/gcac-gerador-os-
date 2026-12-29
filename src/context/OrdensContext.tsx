import React, { createContext, useContext, useCallback, useState, useEffect } from 'react';
import { OrdemDeServico, StatusOS, FormaPagamento, CanalAtendimento, EventoHistorico } from '../types';
import { supabase } from '../db/supabase';
import {
  sincronizarOrdem as apiSincronizarOrdem,
  sincronizarPendentes as apiSincronizarPendentes,
  OpcoesSyncDrive,
  ResultadoSyncPendentes,
} from '../services/driveSync';
import { useAuth } from './AuthContext';
import { useStatusConexao } from '../hooks/useStatusConexao';
import { formatarData, isServicoProgramadoLiberado } from '../utils/formatters';

function formatarRotuloServico(servico?: { nome?: string; detalhes?: string; armaModelo?: string }): string {
  const nome = servico?.nome || 'Serviço';
  const detalhes = (servico?.detalhes || '').trim();
  const arma = (servico?.armaModelo || '').trim();
  const extras: string[] = [];
  if (detalhes) extras.push(detalhes);
  if (arma && !detalhes.toLowerCase().includes(arma.toLowerCase())) extras.push(arma);
  return extras.length > 0 ? `${nome} (${extras.join(' • ')})` : nome;
}

function mesclarHistoricos(
  historicoBanco: EventoHistorico[] = [],
  historicoCandidato: EventoHistorico[] = []
): EventoHistorico[] {
  const mapa = new Map<string, EventoHistorico>();
  for (const ev of historicoBanco) {
    if (ev?.id) mapa.set(ev.id, ev);
  }
  for (const ev of historicoCandidato) {
    if (ev?.id && !mapa.has(ev.id)) {
      mapa.set(ev.id, ev);
    }
  }
  return Array.from(mapa.values()).sort((a, b) => {
    const ta = a.data ? new Date(a.data).getTime() : 0;
    const tb = b.data ? new Date(b.data).getTime() : 0;
    return ta - tb;
  });
}

function normalizarTextoSync(valor?: string | null, maiusculo = false): string {
  const limpo = (valor || '').trim();
  return maiusculo ? limpo.toUpperCase() : limpo;
}

interface OrdensContextType {
  ordens: OrdemDeServico[];
  totalPendentes: number;
  criarOrdem: (dados: Omit<OrdemDeServico, 'id' | 'numero' | 'criadoEm' | 'atualizadoEm' | 'driveArquivoJsonId' | 'drivePdfId' | 'ultimaSincronizacao' | 'pendenteSincronizacao'>) => Promise<string>;
  atualizarOrdem: (id: string, dados: Partial<OrdemDeServico>) => Promise<void>;
  atualizarStatusServico: (ordemId: string, servicoId: string, novoStatus: any, protocolo?: string, arquivoUrl?: string, armaId?: string, armaModelo?: string) => Promise<{ etapaDesbloqueada?: string } | void>;
  atualizarDadosServico: (ordemId: string, servicoId: string, dadosParciais: Partial<OrdemDeServico['servicos'][0]>) => Promise<void>;
  atualizarGruServico: (ordemId: string, servicoId: string, pago: boolean) => Promise<void>;
  atualizarProtocoloServico: (ordemId: string, servicoId: string, protocolo: string) => Promise<void>;
  deletarOrdem: (id: string) => Promise<void>;
  buscarOrdem: (id: string) => Promise<OrdemDeServico | undefined>;
  registrarPagamento: (ordemId: string, valor: number, metodo: FormaPagamento, dataPagamento?: string) => Promise<void>;
  removerPagamento: (ordemId: string, pagamentoId: string) => Promise<void>;
  sincronizarComPerfil: (ordemId: string) => Promise<boolean>;
  sincronizarOrdem: (ordem: OrdemDeServico, opcoes?: OpcoesSyncDrive) => Promise<boolean>;
  sincronizarPendentes: (opcoes?: OpcoesSyncDrive) => Promise<ResultadoSyncPendentes>;
  itensFila: number;
}

const OrdensContext = createContext<OrdensContextType | null>(null);

const mapFromDB = (row: any): OrdemDeServico => {
  const servicos = row.servicos || [];
  
  // Lógica de Migração: Se houver um protocolo na raiz (antigo) e nenhum serviço tiver protocolo, 
  // movemos o protocolo da raiz para o primeiro serviço da lista.
  if (row.protocolo && servicos.length > 0 && !servicos.some((s: any) => s.protocolo)) {
    servicos[0] = { ...servicos[0], protocolo: row.protocolo };
  }

  return {
    id: row.id,
    numero: parseInt(row.numero, 10),
    nomeCliente: row.nome_cliente,
    contato: row.contato,
    cpf: row.cpf,
    senhaGov: row.senha_gov || '',
    filiadoProTiro: row.filiado_pro_tiro,
    clubeFiliado: row.clube_filiado || '',
    endereco: row.endereco || '',
    servicos: servicos,
    valor: row.valor,
    desconto: row.desconto || 0,
    valorPago: row.valor_pago || 0,
    historicoPagamentos: row.historico_pagamentos || [],
    formaPagamento: row.forma_pagamento as FormaPagamento,
    status: row.status as StatusOS,
    taxaPFTotal: row.taxa_pf_total || 0,
    canalAtendimento: row.canal_atendimento as CanalAtendimento | null,
    observacaoContato: row.observacao_contato || '',
    observacoes: row.observacoes || '',
    migrado: row.migrado || false,
    driveArquivoJsonId: row.drive_arquivo_json_id || null,
    drivePdfId: row.drive_pdf_id || null,
    ultimaSincronizacao: row.ultima_sincronizacao || null,
    pendenteSincronizacao: row.pendente_sincronizacao,
    criadoPorNome: row.criado_por_nome || '',
    concluidoPorNome: row.concluido_por_nome || '',
    usuarioId: row.usuario_id || '',
    historicoStatus: row.historico_status || [],
    criadoEm: row.criado_em,
    atualizadoEm: row.atualizado_em,
  };
};

const mapToDB = (dados: any) => {
  const payload: any = {};
  if (dados.nomeCliente !== undefined) payload.nome_cliente = String(dados.nomeCliente).toUpperCase();
  if (dados.contato !== undefined) payload.contato = dados.contato;
  if (dados.cpf !== undefined) payload.cpf = dados.cpf;
  if (dados.senhaGov !== undefined) payload.senha_gov = dados.senhaGov;
  if (dados.filiadoProTiro !== undefined) payload.filiado_pro_tiro = dados.filiadoProTiro;
  if (dados.clubeFiliado !== undefined) payload.clube_filiado = dados.clubeFiliado;
  if (dados.endereco !== undefined) payload.endereco = dados.endereco;
  if (dados.servicos !== undefined) payload.servicos = dados.servicos;
  if (dados.valor !== undefined) payload.valor = dados.valor;
  if (dados.desconto !== undefined) payload.desconto = dados.desconto;
  if (dados.valorPago !== undefined) payload.valor_pago = dados.valorPago;
  if (dados.historicoPagamentos !== undefined) payload.historico_pagamentos = dados.historicoPagamentos;
  if (dados.formaPagamento !== undefined) payload.forma_pagamento = dados.formaPagamento;
  if (dados.status !== undefined) payload.status = dados.status;
  if (dados.canalAtendimento !== undefined) payload.canal_atendimento = dados.canalAtendimento;
  if (dados.observacaoContato !== undefined) payload.observacao_contato = dados.observacaoContato;
  if (dados.observacoes !== undefined) payload.observacoes = dados.observacoes;
  if (dados.migrado !== undefined) payload.migrado = dados.migrado;
  if (dados.taxaPFTotal !== undefined) payload.taxa_pf_total = dados.taxaPFTotal;
  if (dados.criadoPorNome !== undefined) payload.criado_por_nome = dados.criadoPorNome;
  if (dados.concluidoPorNome !== undefined) payload.concluido_por_nome = dados.concluidoPorNome;
  if (dados.usuarioId !== undefined) payload.usuario_id = dados.usuarioId;
  if (dados.historicoStatus !== undefined) payload.historico_status = dados.historicoStatus;
  
  if (dados.driveArquivoJsonId !== undefined) payload.drive_arquivo_json_id = dados.driveArquivoJsonId;
  if (dados.drivePdfId !== undefined) payload.drive_pdf_id = dados.drivePdfId;
  if (dados.ultimaSincronizacao !== undefined) payload.ultima_sincronizacao = dados.ultimaSincronizacao;
  if (dados.pendenteSincronizacao !== undefined) payload.pendente_sincronizacao = dados.pendenteSincronizacao;
  
  return payload;
};

export function OrdensProvider({ children }: { children: React.ReactNode }) {
  const { usuario, estaAutenticado } = useAuth();
  const online = useStatusConexao();
  const [ordens, setOrdens] = useState<OrdemDeServico[]>(() => {
    try {
      const empresaId = usuario?.empresaId;
      if (empresaId) {
        const salvo = localStorage.getItem(`gcac_ordens_cache_${empresaId}`);
        if (salvo) return JSON.parse(salvo);
      }
    } catch {}
    return [];
  });

  // Carregar cache local ao logar/obter empresaId
  useEffect(() => {
    if (usuario?.empresaId) {
      try {
        const salvo = localStorage.getItem(`gcac_ordens_cache_${usuario.empresaId}`);
        if (salvo) {
          const parsed = JSON.parse(salvo);
          setOrdens(prev => (prev.length === 0 ? parsed : prev));
        }
      } catch {}
    }
  }, [usuario?.empresaId]);

  const adicionarEvento = useCallback((historico: any[] = [], tipo: any, descricao: string, valorAnterior?: string, valorNovo?: string) => {
    const novoEvento = {
      id: crypto.randomUUID(),
      data: new Date().toISOString(),
      usuario: usuario?.nome || 'Sistema',
      tipo,
      descricao,
      valorAnterior,
      valorNovo
    };
    return [...historico, novoEvento];
  }, [usuario]);

  const carregarOrdens = useCallback(async (tentativa = 1) => {
    if (!usuario?.empresaId || !estaAutenticado) {
      setOrdens([]);
      return;
    }

    // Se estiver explicitamente sem internet, utiliza os dados já cacheados
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      console.warn('[DEBUG Ordens] Navegador offline. Mantendo cache local de ordens de serviço.');
      return;
    }

    try {
      const { data, error } = await supabase
        .from('ordens')
        .select('*')
        .eq('empresa_id', usuario.empresaId)
        .order('numero', { ascending: false });
      
      if (error) {
        const isNetwork =
          error.code === '57014' ||
          error.message?.includes('statement timeout') ||
          error.message?.includes('Failed to fetch') ||
          error.message?.includes('NetworkError');
        
        // Retentativa automática com backoff em caso de timeout (57014) ou oscilação momentânea de rede
        if (isNetwork && tentativa <= 2) {
          console.warn(`[DEBUG Ordens] Oscilação/timeout ao carregar ordens. Retentando em 2s (tentativa ${tentativa})...`);
          setTimeout(() => carregarOrdens(tentativa + 1), 2000);
          return;
        }

        if (isNetwork) {
          console.warn('[DEBUG Ordens] Conexão indisponível ao buscar ordens no Supabase (usando dados locais):', error.message);
        } else {
          console.error('[DEBUG Ordens] Erro ao buscar ordens no supabase:', error);
        }
        return;
      }
      
      if (data) {
        const ordensMapeadas = data.map(mapFromDB);
        setOrdens(ordensMapeadas);
        try {
          localStorage.setItem(`gcac_ordens_cache_${usuario.empresaId}`, JSON.stringify(ordensMapeadas));
        } catch {}
      }
    } catch (err: any) {
      const isNetwork = err?.message?.includes('Failed to fetch') || err?.message?.includes('NetworkError');
      if (isNetwork) {
        console.warn('[DEBUG Ordens] Oscilação de rede ao requisitar ordens:', err?.message || err);
      } else {
        console.error('[DEBUG Ordens] Erro inesperado ao buscar ordens:', err);
      }
    }
  }, [usuario?.empresaId, estaAutenticado]);

  const prevOnlineRef = React.useRef(online);
  useEffect(() => {
    carregarOrdens();
  }, [carregarOrdens]);

  // Recarregar ordens automaticamente somente quando o dispositivo reconectar (offline -> online)
  useEffect(() => {
    const reconectou = !prevOnlineRef.current && online;
    prevOnlineRef.current = online;
    if (reconectou && estaAutenticado && usuario?.empresaId) {
      carregarOrdens();
    }
  }, [online, estaAutenticado, usuario?.empresaId, carregarOrdens]);

  const totalPendentes = ordens.filter(o => o.status === 'Aguardando Pagamento').length;

  const sincronizarOrdem = useCallback(async (ordem: OrdemDeServico, opcoes?: OpcoesSyncDrive): Promise<boolean> => {
    const sucesso = await apiSincronizarOrdem(ordem, opcoes);
    if (sucesso) {
      await carregarOrdens();
    }
    return sucesso;
  }, [carregarOrdens]);

  const sincronizarPendentes = useCallback(async (opcoes?: OpcoesSyncDrive): Promise<ResultadoSyncPendentes> => {
    const res = await apiSincronizarPendentes({
      empresaId: usuario?.empresaId,
      ...opcoes,
    });
    if (res.ok > 0) {
      await carregarOrdens();
    }
    return res;
  }, [carregarOrdens, usuario?.empresaId]);

  const criarOrdem = useCallback(async (
    dados: Omit<OrdemDeServico, 'id' | 'numero' | 'criadoEm' | 'atualizadoEm' | 'driveArquivoJsonId' | 'drivePdfId' | 'ultimaSincronizacao' | 'pendenteSincronizacao'>
  ): Promise<string> => {
    if (!usuario?.empresaId) throw new Error('Usuário não autenticado');

    let historicoInicial = adicionarEvento([], 'criacao', 'Ordem de serviço aberta');

    // Registrar serviços já criados com status avançado (ex.: Concluído ou Protocolado)
    for (const s of (dados.servicos || [])) {
      if (s.statusExecucao && s.statusExecucao !== 'Não Iniciado') {
        historicoInicial = adicionarEvento(
          historicoInicial,
          'status_execucao',
          `Status do serviço "${formatarRotuloServico(s)}" definido na abertura como ${s.statusExecucao}`,
          'Não Iniciado',
          s.statusExecucao
        );
      }
      if (s.protocolo && s.protocolo.trim()) {
        historicoInicial = adicionarEvento(
          historicoInicial,
          'protocolo',
          `Protocolo do serviço "${formatarRotuloServico(s)}" inserido: ${s.protocolo.trim()}`,
          undefined,
          s.protocolo.trim()
        );
      }
    }

    // Registrar pagamentos já lançados na criação da O.S.
    if (dados.historicoPagamentos && dados.historicoPagamentos.length > 0) {
      for (const p of dados.historicoPagamentos) {
        historicoInicial = adicionarEvento(
          historicoInicial,
          'pagamento',
          `Pagamento de R$ ${(Number(p.valor) || 0).toFixed(2)} registrado via ${p.metodo}`
        );
      }
    } else if ((dados.valorPago || 0) > 0) {
      historicoInicial = adicionarEvento(
        historicoInicial,
        'pagamento',
        `Pagamento de R$ ${(Number(dados.valorPago) || 0).toFixed(2)} registrado via ${dados.formaPagamento}`
      );
    }

    const payloadNovo = {
      ...mapToDB(dados),
      pendente_sincronizacao: true,
      criado_por_nome: usuario?.nome || 'Sistema',
      concluido_por_nome: dados.status === 'Pago' ? (usuario?.nome || 'Sistema') : (dados.concluidoPorNome || null),
      usuario_id: usuario?.id,
      historico_status: historicoInicial,
      empresa_id: usuario.empresaId
    };

    const { data, error } = await supabase
      .from('ordens')
      .insert([payloadNovo])
      .select()
      .single();

    if (error || !data) throw error || new Error('Falha ao criar OS');
    const ordemCriada = mapFromDB(data);

    await carregarOrdens();

    if (online && estaAutenticado) {
      // Dispara backup do Drive silenciosamente no background (assincrono sem travar)
      sincronizarOrdem(ordemCriada).catch(console.error);
    }

    return ordemCriada.id;
  }, [online, estaAutenticado, carregarOrdens, usuario, adicionarEvento, sincronizarOrdem]);

  const atualizarOrdem = useCallback(async (id: string, dados: Partial<OrdemDeServico>) => {
    // Se estiver marcando como concluída (Pago), registra quem fez a ação
    const dadosAtualizados: Partial<OrdemDeServico> = { ...dados };
    const ordemOriginal = ordens.find(o => o.id === id);
    const historicoExplicito = dados.historicoStatus !== undefined;

    let historicoEmConstrucao: EventoHistorico[] = dadosAtualizados.historicoStatus
      ? [...dadosAtualizados.historicoStatus]
      : [...(ordemOriginal?.historicoStatus || [])];
    let houveEventoNovo = historicoExplicito;

    if (dados.desconto !== undefined && ordemOriginal) {
      const novoDesconto = Number(dados.desconto) || 0;
      const descontoAnterior = Number(ordemOriginal.desconto) || 0;
      const valorOriginal = dados.valor !== undefined ? dados.valor : ordemOriginal.valor;
      const valorPago = dados.valorPago !== undefined ? dados.valorPago : (ordemOriginal.valorPago || 0);
      
      let novoStatus = dados.status !== undefined ? dados.status : ordemOriginal.status;
      let concluidoPorNome = dados.concluidoPorNome !== undefined ? dados.concluidoPorNome : ordemOriginal.concluidoPorNome;

      // Recalcular status baseado no novo saldo, exceto se for Gratuidade
      if (novoStatus !== 'Gratuidade') {
        const saldoDevedor = valorOriginal - novoDesconto - valorPago;
        if (saldoDevedor <= 0 && valorPago > 0) {
          novoStatus = 'Pago';
          concluidoPorNome = usuario?.nome || 'Sistema';
        } else if (valorPago > 0) {
          novoStatus = 'Parcialmente Pago';
        } else {
          novoStatus = 'Aguardando Pagamento';
        }
      }

      dadosAtualizados.status = novoStatus;
      dadosAtualizados.concluidoPorNome = concluidoPorNome;

      if (novoDesconto !== descontoAnterior) {
        historicoEmConstrucao = adicionarEvento(
          historicoEmConstrucao,
          'sistema',
          `Desconto alterado para R$ ${novoDesconto.toFixed(2)} (Saldo devedor recalculado)`,
          `R$ ${descontoAnterior.toFixed(2)}`,
          `R$ ${novoDesconto.toFixed(2)}`
        );
        houveEventoNovo = true;
      }
    }

    // Quando atualizarOrdem é chamado diretamente (ex.: edição pelo formulário ou edição de pagamento),
    // detecta automaticamente alterações relevantes para não deixar edições silenciosas sem rastro.
    if (ordemOriginal && !historicoExplicito) {
      // 1. Alterações nos serviços (adição, remoção, status, protocolo, GRU, responsável, valor)
      if (dadosAtualizados.servicos !== undefined) {
        const antigos = ordemOriginal.servicos || [];
        const novos = dadosAtualizados.servicos || [];
        const mapaAntigos = new Map(antigos.map(s => [s.id, s]));
        const mapaNovos = new Map(novos.map(s => [s.id, s]));

        for (const sNovo of novos) {
          const sAntigo = mapaAntigos.get(sNovo.id);
          const rotulo = formatarRotuloServico(sNovo);
          if (!sAntigo) {
            historicoEmConstrucao = adicionarEvento(
              historicoEmConstrucao,
              'edicao',
              `Serviço "${rotulo}" adicionado à O.S.`
            );
            houveEventoNovo = true;
            if (sNovo.statusExecucao && sNovo.statusExecucao !== 'Não Iniciado') {
              historicoEmConstrucao = adicionarEvento(
                historicoEmConstrucao,
                'status_execucao',
                `Status do serviço "${rotulo}" alterado para ${sNovo.statusExecucao}`,
                'Não Iniciado',
                sNovo.statusExecucao
              );
            }
          } else {
            if ((sNovo.statusExecucao || 'Não Iniciado') !== (sAntigo.statusExecucao || 'Não Iniciado')) {
              historicoEmConstrucao = adicionarEvento(
                historicoEmConstrucao,
                'status_execucao',
                `Status do serviço "${rotulo}" alterado para ${sNovo.statusExecucao || 'Não Iniciado'}`,
                sAntigo.statusExecucao || 'Não Iniciado',
                sNovo.statusExecucao || 'Não Iniciado'
              );
              houveEventoNovo = true;
            }
            if ((sNovo.protocolo || '').trim() !== (sAntigo.protocolo || '').trim()) {
              historicoEmConstrucao = adicionarEvento(
                historicoEmConstrucao,
                'protocolo',
                `Protocolo do serviço "${rotulo}" atualizado: ${(sNovo.protocolo || '').trim() || 'Removido'}`,
                (sAntigo.protocolo || '').trim() || undefined,
                (sNovo.protocolo || '').trim() || undefined
              );
              houveEventoNovo = true;
            }
            if (Boolean(sNovo.pagoGRU) !== Boolean(sAntigo.pagoGRU)) {
              const novoStatusGru = sNovo.pagoGRU ? 'PAGA' : 'PENDENTE';
              const antigoStatusGru = sAntigo.pagoGRU ? 'PAGA' : 'PENDENTE';
              historicoEmConstrucao = adicionarEvento(
                historicoEmConstrucao,
                'gru',
                `Status da GRU do serviço "${rotulo}" alterado para ${novoStatusGru}`,
                antigoStatusGru,
                novoStatusGru
              );
              houveEventoNovo = true;
            }
            if ((sNovo.responsavelNome || '').trim() !== (sAntigo.responsavelNome || '').trim()) {
              historicoEmConstrucao = adicionarEvento(
                historicoEmConstrucao,
                'edicao',
                `Responsável do serviço "${rotulo}" alterado`,
                (sAntigo.responsavelNome || '').trim() || 'Não definido',
                (sNovo.responsavelNome || '').trim() || 'Não definido'
              );
              houveEventoNovo = true;
            }
            if ((Number(sNovo.valor) || 0) !== (Number(sAntigo.valor) || 0)) {
              historicoEmConstrucao = adicionarEvento(
                historicoEmConstrucao,
                'edicao',
                `Valor do serviço "${rotulo}" alterado`,
                `R$ ${(Number(sAntigo.valor) || 0).toFixed(2)}`,
                `R$ ${(Number(sNovo.valor) || 0).toFixed(2)}`
              );
              houveEventoNovo = true;
            }
          }
        }

        for (const sAntigo of antigos) {
          if (!mapaNovos.has(sAntigo.id)) {
            historicoEmConstrucao = adicionarEvento(
              historicoEmConstrucao,
              'edicao',
              `Serviço "${formatarRotuloServico(sAntigo)}" removido da O.S.`
            );
            houveEventoNovo = true;
          }
        }
      }

      // 2. Alterações no histórico de pagamentos (adição, remoção, troca de data/método/valor)
      if (dadosAtualizados.historicoPagamentos !== undefined) {
        const pagsAntigos = ordemOriginal.historicoPagamentos || [];
        const pagsNovos = dadosAtualizados.historicoPagamentos || [];
        const mapaPagsAntigos = new Map(pagsAntigos.map(p => [p.id, p]));
        const mapaPagsNovos = new Map(pagsNovos.map(p => [p.id, p]));

        for (const pNovo of pagsNovos) {
          const pAntigo = mapaPagsAntigos.get(pNovo.id);
          if (!pAntigo) {
            historicoEmConstrucao = adicionarEvento(
              historicoEmConstrucao,
              'pagamento',
              `Pagamento de R$ ${(Number(pNovo.valor) || 0).toFixed(2)} registrado via ${pNovo.metodo}`
            );
            houveEventoNovo = true;
          } else {
            if (pNovo.metodo !== pAntigo.metodo) {
              historicoEmConstrucao = adicionarEvento(
                historicoEmConstrucao,
                'pagamento',
                `Forma do pagamento de R$ ${(Number(pNovo.valor) || 0).toFixed(2)} alterada`,
                pAntigo.metodo,
                pNovo.metodo
              );
              houveEventoNovo = true;
            }
            if (formatarData(pNovo.data) !== formatarData(pAntigo.data)) {
              historicoEmConstrucao = adicionarEvento(
                historicoEmConstrucao,
                'pagamento',
                `Data do pagamento de R$ ${(Number(pNovo.valor) || 0).toFixed(2)} (${pNovo.metodo}) alterada`,
                formatarData(pAntigo.data),
                formatarData(pNovo.data)
              );
              houveEventoNovo = true;
            }
            if ((Number(pNovo.valor) || 0) !== (Number(pAntigo.valor) || 0)) {
              historicoEmConstrucao = adicionarEvento(
                historicoEmConstrucao,
                'pagamento',
                `Valor do pagamento (${pNovo.metodo}) alterado`,
                `R$ ${(Number(pAntigo.valor) || 0).toFixed(2)}`,
                `R$ ${(Number(pNovo.valor) || 0).toFixed(2)}`
              );
              houveEventoNovo = true;
            }
          }
        }

        for (const pAntigo of pagsAntigos) {
          if (!mapaPagsNovos.has(pAntigo.id)) {
            historicoEmConstrucao = adicionarEvento(
              historicoEmConstrucao,
              'pagamento',
              `Pagamento de R$ ${(Number(pAntigo.valor) || 0).toFixed(2)} (${pAntigo.metodo}) removido`
            );
            houveEventoNovo = true;
          }
        }
      }

      // 3. Alterações em forma de pagamento principal (quando sem mudança nos itens de pagamento)
      if (
        dadosAtualizados.formaPagamento !== undefined &&
        dadosAtualizados.formaPagamento !== ordemOriginal.formaPagamento &&
        dadosAtualizados.historicoPagamentos === undefined
      ) {
        historicoEmConstrucao = adicionarEvento(
          historicoEmConstrucao,
          'edicao',
          `Forma de pagamento alterada para ${dadosAtualizados.formaPagamento}`,
          ordemOriginal.formaPagamento,
          dadosAtualizados.formaPagamento
        );
        houveEventoNovo = true;
      }

      // 4. Alterações em valor total, observações ou dados do cliente na O.S.
      if (
        dadosAtualizados.valor !== undefined &&
        Number(dadosAtualizados.valor) !== Number(ordemOriginal.valor)
      ) {
        historicoEmConstrucao = adicionarEvento(
          historicoEmConstrucao,
          'edicao',
          `Valor total da O.S. alterado`,
          `R$ ${(Number(ordemOriginal.valor) || 0).toFixed(2)}`,
          `R$ ${(Number(dadosAtualizados.valor) || 0).toFixed(2)}`
        );
        houveEventoNovo = true;
      }

      if (
        dadosAtualizados.observacoes !== undefined &&
        (dadosAtualizados.observacoes || '').trim() !== (ordemOriginal.observacoes || '').trim()
      ) {
        historicoEmConstrucao = adicionarEvento(
          historicoEmConstrucao,
          'edicao',
          'Observações da O.S. atualizadas'
        );
        houveEventoNovo = true;
      }

      const dadosClienteMudaram =
        (dadosAtualizados.nomeCliente !== undefined && normalizarTextoSync(dadosAtualizados.nomeCliente, true) !== normalizarTextoSync(ordemOriginal.nomeCliente, true)) ||
        (dadosAtualizados.contato !== undefined && normalizarTextoSync(dadosAtualizados.contato) !== normalizarTextoSync(ordemOriginal.contato)) ||
        (dadosAtualizados.endereco !== undefined && normalizarTextoSync(dadosAtualizados.endereco, true) !== normalizarTextoSync(ordemOriginal.endereco, true)) ||
        (dadosAtualizados.senhaGov !== undefined && normalizarTextoSync(dadosAtualizados.senhaGov) !== normalizarTextoSync(ordemOriginal.senhaGov)) ||
        (dadosAtualizados.filiadoProTiro !== undefined && Boolean(dadosAtualizados.filiadoProTiro) !== Boolean(ordemOriginal.filiadoProTiro)) ||
        (dadosAtualizados.clubeFiliado !== undefined && normalizarTextoSync(dadosAtualizados.clubeFiliado, true) !== normalizarTextoSync(ordemOriginal.clubeFiliado, true));

      if (dadosClienteMudaram) {
        historicoEmConstrucao = adicionarEvento(
          historicoEmConstrucao,
          'edicao',
          'Dados do cliente atualizados na O.S.'
        );
        houveEventoNovo = true;
      }
    }

    if (dadosAtualizados.status && ordemOriginal && dadosAtualizados.status !== ordemOriginal.status) {
      historicoEmConstrucao = adicionarEvento(
        historicoEmConstrucao, 
        'status_os', 
        `Status da OS alterado para ${dadosAtualizados.status}`,
        ordemOriginal.status,
        dadosAtualizados.status
      );
      houveEventoNovo = true;
    }

    if (dadosAtualizados.status === 'Pago' && ordemOriginal?.status !== 'Pago') {
      dadosAtualizados.concluidoPorNome = usuario?.nome || 'Sistema';
    }

    // Merge seguro com o histórico mais recente do banco para evitar sobrescrita concorrente
    if (houveEventoNovo) {
      try {
        const { data: atualDb } = await supabase
          .from('ordens')
          .select('historico_status')
          .eq('id', id)
          .maybeSingle();
        const historicoBanco: EventoHistorico[] = Array.isArray(atualDb?.historico_status)
          ? atualDb.historico_status
          : (ordemOriginal?.historicoStatus || []);
        dadosAtualizados.historicoStatus = mesclarHistoricos(historicoBanco, historicoEmConstrucao);
      } catch {
        dadosAtualizados.historicoStatus = historicoEmConstrucao;
      }
    }

    const { data, error } = await supabase
      .from('ordens')
      .update({
        ...mapToDB(dadosAtualizados),
        pendente_sincronizacao: true,
        atualizado_em: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    
    await carregarOrdens();

    if (online && estaAutenticado && data) {
      sincronizarOrdem(mapFromDB(data)).catch(console.error);
    }
  }, [online, estaAutenticado, carregarOrdens, ordens, usuario, adicionarEvento, sincronizarOrdem]);

  const atualizarStatusServico = useCallback(async (ordemId: string, servicoId: string, novoStatus: any, protocolo?: string, arquivoUrl?: string, armaId?: string, armaModelo?: string) => {
    const ordem = ordens.find(o => o.id === ordemId);
    if (!ordem) return;

    const servicoOriginal = ordem.servicos.find(s => s.id === servicoId);
    const armaIdEfetiva = armaId || servicoOriginal?.armaId;
    const armaModeloEfetivo = armaModelo || servicoOriginal?.armaModelo;

    let novosServicos = ordem.servicos.map(s => 
      s.id === servicoId 
        ? { 
            ...s, 
            statusExecucao: novoStatus,
            ...(protocolo !== undefined ? { protocolo } : {}),
            ...(arquivoUrl !== undefined ? { arquivoUrl } : {}),
            ...(armaId !== undefined ? { armaId } : {}),
            ...(armaModelo !== undefined ? { armaModelo } : {}),
            ...(novoStatus !== 'Aguardando Etapa / Programado' && (s.dataProgramada || s.motivoEspera)
              ? { dataProgramada: undefined, motivoEspera: undefined }
              : {})
          } 
        : s
    );

    // Herança inteligente de arma entre etapas da mesma O.S. (ex: CRAF -> Guia de Tráfego)
    if (armaIdEfetiva) {
      novosServicos = novosServicos.map(s => {
        if (s.id !== servicoId && !s.armaId) {
          const n = s.nome.toLowerCase();
          if (
            n.includes('craf') ||
            n.includes('guia') ||
            n.includes('tráfego') ||
            n.includes('trafego') ||
            n.includes('transferência') ||
            n.includes('transferencia') ||
            n.includes('apostilamento')
          ) {
            return { ...s, armaId: armaIdEfetiva, armaModelo: armaModeloEfetivo };
          }
        }
        return s;
      });
    }

    const rotuloServico = formatarRotuloServico({
      nome: servicoOriginal?.nome,
      detalhes: servicoOriginal?.detalhes,
      armaModelo: armaModeloEfetivo
    });

    let novoHistorico = adicionarEvento(
      ordem.historicoStatus,
      'status_execucao',
      `Status do serviço "${rotuloServico}" alterado para ${novoStatus}`,
      servicoOriginal?.statusExecucao,
      novoStatus
    );

    if (protocolo) {
      novoHistorico = adicionarEvento(
        novoHistorico,
        'protocolo',
        `Protocolo do serviço "${rotuloServico}" inserido: ${protocolo}`,
        servicoOriginal?.protocolo,
        protocolo
      );
    }

    if (arquivoUrl) {
      novoHistorico = adicionarEvento(
        novoHistorico,
        'arquivo_conclusao',
        `Documento de conclusão do serviço "${rotuloServico}" anexado`,
        undefined,
        'Anexado'
      );
    }

    // Efeito Dominó: Ao concluir uma etapa, libera automaticamente a próxima etapa que estava em "Aguardando Etapa / Programado"
    let etapaDesbloqueada: string | undefined;
    if (novoStatus === 'Concluído') {
      const idxConcluido = novosServicos.findIndex(s => s.id === servicoId);
      const idxProximaEtapa = novosServicos.findIndex((s, idx) => 
        idx > idxConcluido && 
        s.statusExecucao === 'Aguardando Etapa / Programado' && 
        (!s.dataProgramada || isServicoProgramadoLiberado(s.dataProgramada))
      );
      const idxAlvo = idxProximaEtapa !== -1 
        ? idxProximaEtapa 
        : novosServicos.findIndex(s => 
            s.id !== servicoId && 
            s.statusExecucao === 'Aguardando Etapa / Programado' && 
            (!s.dataProgramada || isServicoProgramadoLiberado(s.dataProgramada))
          );

      if (idxAlvo !== -1) {
        const etapaAlvo = novosServicos[idxAlvo];
        etapaDesbloqueada = etapaAlvo.nome;
        novosServicos[idxAlvo] = {
          ...etapaAlvo,
          statusExecucao: 'Não Iniciado',
          dataProgramada: undefined,
        };
        novoHistorico = adicionarEvento(
          novoHistorico,
          'status_execucao',
          `⚡ Efeito Dominó: Etapa "${formatarRotuloServico(etapaAlvo)}" liberada automaticamente para a Fila de Protocolar após conclusão de "${rotuloServico}"`,
          'Aguardando Etapa / Programado',
          'Não Iniciado'
        );
      }
    }

    await atualizarOrdem(ordemId, { 
      servicos: novosServicos,
      historicoStatus: novoHistorico
    });

    return { etapaDesbloqueada };
  }, [ordens, atualizarOrdem, adicionarEvento]);

  const atualizarDadosServico = useCallback(async (ordemId: string, servicoId: string, dadosParciais: Partial<OrdemDeServico['servicos'][0]>) => {
    const ordem = ordens.find(o => o.id === ordemId);
    if (!ordem) return;

    const servicoOriginal = ordem.servicos.find(s => s.id === servicoId);
    if (!servicoOriginal) return;

    const novosServicos = ordem.servicos.map(s =>
      s.id === servicoId ? { ...s, ...dadosParciais } : s
    );

    let novoHistorico = ordem.historicoStatus || [];
    const rotuloServico = formatarRotuloServico({ ...servicoOriginal, ...dadosParciais });
    if (dadosParciais.statusExecucao && dadosParciais.statusExecucao !== servicoOriginal.statusExecucao) {
      novoHistorico = adicionarEvento(
        novoHistorico,
        'status_execucao',
        `Status do serviço "${rotuloServico}" alterado para ${dadosParciais.statusExecucao}`,
        servicoOriginal.statusExecucao,
        dadosParciais.statusExecucao
      );
    }
    if (dadosParciais.dataProgramada !== undefined && dadosParciais.dataProgramada !== servicoOriginal.dataProgramada) {
      novoHistorico = adicionarEvento(
        novoHistorico,
        'sistema',
        dadosParciais.dataProgramada
          ? `Serviço "${rotuloServico}" programado para ${dadosParciais.dataProgramada}`
          : `Agendamento futuro removido do serviço "${rotuloServico}"`
      );
    }
    if (dadosParciais.motivoEspera !== undefined && (dadosParciais.motivoEspera || '') !== (servicoOriginal.motivoEspera || '')) {
      novoHistorico = adicionarEvento(
        novoHistorico,
        'sistema',
        dadosParciais.motivoEspera
          ? `Motivo da espera de "${rotuloServico}": ${dadosParciais.motivoEspera}`
          : `Motivo da espera removido de "${rotuloServico}"`
      );
    }

    await atualizarOrdem(ordemId, {
      servicos: novosServicos,
      historicoStatus: novoHistorico
    });
  }, [ordens, atualizarOrdem, adicionarEvento]);

  const atualizarGruServico = useCallback(async (ordemId: string, servicoId: string, pago: boolean) => {
    const ordem = ordens.find(o => o.id === ordemId);
    if (!ordem) return;

    const novosServicos = ordem.servicos.map(s => 
      s.id === servicoId ? { ...s, pagoGRU: pago } : s
    );

    const servico = ordem.servicos.find(s => s.id === servicoId);
    const novoStatus = pago ? 'PAGA' : 'PENDENTE';
    const statusAnterior = servico?.pagoGRU ? 'PAGA' : 'PENDENTE';
    const novoHistorico = adicionarEvento(
      ordem.historicoStatus,
      'gru',
      `Status da GRU do serviço "${formatarRotuloServico(servico)}" alterado para ${novoStatus}`,
      statusAnterior,
      novoStatus
    );

    await atualizarOrdem(ordemId, { 
      servicos: novosServicos,
      historicoStatus: novoHistorico
    });
  }, [ordens, atualizarOrdem, adicionarEvento]);

  const atualizarProtocoloServico = useCallback(async (ordemId: string, servicoId: string, protocolo: string) => {
    const ordem = ordens.find(o => o.id === ordemId);
    if (!ordem) return;

    const novosServicos = ordem.servicos.map(s => 
      s.id === servicoId ? { ...s, protocolo } : s
    );

    const servico = ordem.servicos.find(s => s.id === servicoId);
    const novoHistorico = adicionarEvento(
      ordem.historicoStatus,
      'protocolo',
      `Protocolo do serviço "${formatarRotuloServico(servico)}" atualizado: ${protocolo}`,
      servico?.protocolo,
      protocolo
    );

    await atualizarOrdem(ordemId, { 
      servicos: novosServicos,
      historicoStatus: novoHistorico
    });
  }, [ordens, atualizarOrdem, adicionarEvento]);

  const deletarOrdem = useCallback(async (id: string) => {
    const { error } = await supabase
      .from('ordens')
      .delete()
      .eq('id', id);

    if (error) throw error;
    await carregarOrdens();
  }, [carregarOrdens]);

  const buscarOrdem = useCallback(async (id: string) => {
    if (!usuario?.empresaId) return undefined;
    const { data, error } = await supabase
      .from('ordens')
      .select('*')
      .eq('id', id)
      .eq('empresa_id', usuario.empresaId)
      .single();

    if (error || !data) return undefined;
    return mapFromDB(data);
  }, [usuario]);

  const registrarPagamento = useCallback(async (ordemId: string, valor: number, metodo: FormaPagamento, dataPagamento?: string) => {
    const ordem = ordens.find(o => o.id === ordemId);
    if (!ordem) return;

    let dataFinal = new Date().toISOString();
    if (dataPagamento) {
      if (dataPagamento.includes('T')) {
        dataFinal = dataPagamento;
      } else {
        const partes = dataPagamento.split('-');
        if (partes.length === 3) {
          const ano = parseInt(partes[0], 10);
          const mes = parseInt(partes[1], 10) - 1;
          const dia = parseInt(partes[2], 10);
          dataFinal = new Date(ano, mes, dia, 12, 0, 0).toISOString();
        }
      }
    }

    const novoPagamento = {
      id: crypto.randomUUID(),
      valor,
      metodo,
      data: dataFinal
    };

    const novoHistorico = [...(ordem.historicoPagamentos || []), novoPagamento];
    const novoValorPago = Number(novoHistorico.reduce((acc, p) => acc + (Number(p.valor) || 0), 0).toFixed(2));
    
    let novoStatus: StatusOS = ordem.status;
    let concluidoPorNome = ordem.concluidoPorNome;

    const valorCobrado = Number(Math.max(0, (Number(ordem.valor) || 0) - (Number(ordem.desconto) || 0)).toFixed(2));
    if (valorCobrado > 0 && novoValorPago >= valorCobrado - 0.005) {
      novoStatus = 'Pago';
      concluidoPorNome = usuario?.nome || 'Sistema';
    } else if (novoValorPago > 0) {
      novoStatus = 'Parcialmente Pago';
    } else if (ordem.status !== 'Gratuidade') {
      novoStatus = 'Aguardando Pagamento';
    }

    await atualizarOrdem(ordemId, {
      valorPago: novoValorPago,
      historicoPagamentos: novoHistorico,
      status: novoStatus,
      concluidoPorNome: concluidoPorNome,
      formaPagamento: metodo, // Atualiza forma principal com o último método
      historicoStatus: adicionarEvento(
        ordem.historicoStatus,
        'pagamento',
        `Pagamento de R$ ${valor.toFixed(2)} registrado via ${metodo}`
      )
    });
  }, [ordens, atualizarOrdem, usuario, adicionarEvento]);

  const removerPagamento = useCallback(async (ordemId: string, pagamentoId: string) => {
    const ordem = ordens.find(o => o.id === ordemId);
    if (!ordem) return;

    const pagamentoRemovido = (ordem.historicoPagamentos || []).find(p => p.id === pagamentoId);
    const novoHistorico = (ordem.historicoPagamentos || []).filter(p => p.id !== pagamentoId);
    const novoValorPago = Number(novoHistorico.reduce((acc, p) => acc + (Number(p.valor) || 0), 0).toFixed(2));
    
    let novoStatus: StatusOS = ordem.status === 'Gratuidade' ? 'Gratuidade' : 'Aguardando Pagamento';
    const valorCobrado = Number(Math.max(0, (Number(ordem.valor) || 0) - (Number(ordem.desconto) || 0)).toFixed(2));
    if (valorCobrado > 0 && novoValorPago >= valorCobrado - 0.005) {
      novoStatus = 'Pago';
    } else if (novoValorPago > 0) {
      novoStatus = 'Parcialmente Pago';
    }

    await atualizarOrdem(ordemId, {
      valorPago: novoValorPago,
      historicoPagamentos: novoHistorico,
      status: novoStatus,
      historicoStatus: pagamentoRemovido
        ? adicionarEvento(
            ordem.historicoStatus,
            'pagamento',
            `Pagamento de R$ ${(Number(pagamentoRemovido.valor) || 0).toFixed(2)} (${pagamentoRemovido.metodo}) removido`
          )
        : undefined
    });
  }, [ordens, atualizarOrdem, adicionarEvento]);
 
  const sincronizarComPerfil = useCallback(async (ordemId: string): Promise<boolean> => {
    try {
      const ordem = ordens.find(o => o.id === ordemId);
      if (!ordem) return false;
      if (!usuario?.empresaId) return false;

      // Buscar cliente pelo CPF (que é único e confiável)
      const { data: cliente, error } = await supabase
        .from('clientes')
        .select('*')
        .eq('cpf', ordem.cpf)
        .eq('empresa_id', usuario.empresaId)
        .maybeSingle();

      if (error || !cliente) return false;

      // Verifica com normalização se há diferença real (evita loops de sincronização)
      const houveMudancaReal =
        normalizarTextoSync(cliente.nome, true) !== normalizarTextoSync(ordem.nomeCliente, true) ||
        normalizarTextoSync(cliente.contato) !== normalizarTextoSync(ordem.contato) ||
        normalizarTextoSync(cliente.senha_gov) !== normalizarTextoSync(ordem.senhaGov) ||
        normalizarTextoSync(cliente.endereco, true) !== normalizarTextoSync(ordem.endereco, true) ||
        Boolean(cliente.filiado_pro_tiro) !== Boolean(ordem.filiadoProTiro) ||
        normalizarTextoSync(cliente.clube_filiado, true) !== normalizarTextoSync(ordem.clubeFiliado, true);

      if (!houveMudancaReal) return false;

      // Atualizar a ordem com os dados mais recentes do cliente
      await atualizarOrdem(ordemId, {
        nomeCliente: normalizarTextoSync(cliente.nome, true),
        contato: normalizarTextoSync(cliente.contato),
        senhaGov: normalizarTextoSync(cliente.senha_gov),
        endereco: normalizarTextoSync(cliente.endereco, true),
        filiadoProTiro: Boolean(cliente.filiado_pro_tiro),
        clubeFiliado: normalizarTextoSync(cliente.clube_filiado, true),
        historicoStatus: adicionarEvento(
          ordem.historicoStatus,
          'sistema',
          'Dados do cliente sincronizados com o perfil do cadastro'
        )
      });

      return true;
    } catch (err) {
      console.error('Erro ao sincronizar com perfil:', err);
      return false;
    }
  }, [ordens, atualizarOrdem, adicionarEvento, usuario]);

  return (
    <OrdensContext.Provider value={{
      ordens,
      totalPendentes,
      criarOrdem,
      atualizarOrdem,
      atualizarStatusServico,
      atualizarDadosServico,
      atualizarGruServico,
      atualizarProtocoloServico,
      deletarOrdem,
      buscarOrdem,
      registrarPagamento,
      removerPagamento,
      sincronizarComPerfil,
      sincronizarOrdem,
      sincronizarPendentes,
      itensFila: ordens.filter(o => o.pendenteSincronizacao).length,
    }}>
      {children}
    </OrdensContext.Provider>
  );
}

export function useOrdens(): OrdensContextType {
  const ctx = useContext(OrdensContext);
  if (!ctx) throw new Error('useOrdens deve ser usado dentro de OrdensProvider');
  return ctx;
}
