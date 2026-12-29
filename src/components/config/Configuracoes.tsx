import React, { useState, useEffect, useCallback, useRef } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useStatusConexao } from '../../hooks/useStatusConexao';
import { useOrdens } from '../../context/OrdensContext';
import { useServicos } from '../../context/ServicosContext';
import { useClientes } from '../../context/ClientesContext';
import { useAgendamentos } from '../../context/AgendamentosContext';
import { 
  LogOut, Cloud, RefreshCw, User, Wifi, WifiOff, ShieldCheck, 
  Plus, Settings2, Edit2, Trash2, BadgeDollarSign, ChevronDown,
  HelpCircle, FileText, CheckSquare, Square, DownloadCloud,
  ShieldAlert, Shield, Target, MapPin, Calendar, Download,
  Link2, Unlink, Landmark, Loader2, Bell, BellOff, Smartphone, CheckCircle2,
  Upload, Database, Printer, FileDown, Percent
} from 'lucide-react';
import { supabase } from '../../db/supabase';
import { Notificacao, useNotificacao } from '../common/Notificacao';
import { ModalServico } from './ModalServico';
import { ModalCategoria } from './ModalCategoria';
import { GestaoUsuarios } from './GestaoUsuarios';
import { GerenciadorOrdemMenu } from './GerenciadorOrdemMenu';
import { ConfiguracoesPsicologa } from './ConfiguracoesPsicologa';
import { ConfiguracoesInstrutor } from './ConfiguracoesInstrutor';
import { formatarMoeda, formatarData } from '../../utils/formatters';
import { compressImage, fileToBase64, uploadBase64File } from '../../utils/fileUtils';
import { ServicoConfig, CategoriaServico } from '../../types';
import { CONTEUDO_MANUAL } from '../../services/manualService';
import { baixarManualPdf } from '../../services/geradorPdfManual';
import { baixarPdfTabelaPrecos, imprimirPdfTabelaPrecos } from '../../services/geradorPdfTabelaPrecos';
import { isLaudoExame } from '../../utils/categoriaHelper';
import {
  ModoArredondamentoPreco,
  calcularDescontoPercentual,
  calcularValorFiliadoPorPercentual,
  formatarPercentualDesconto,
} from '../../utils/precificacaoHelper';
import { TIPOS_ARMA_PADRAO, inferirTipoArmaPorModelo } from '../../data/catalogoArmas';
import { exportarAcervoPdf, exportarAcervoExcel } from '../../services/geradorExportacaoAcervo';
import { incrementarExportacao } from '../../services/adminCacService';
import { buscarVinculosCAC, revogarVinculo } from '../../services/vinculosService';
import {
  ativarNotificacoesPush,
  desativarNotificacoesPush,
  verificarSubscriptionAtiva,
  verificarStatusPermissao,
  suportaPushNotification,
  enviarNotificacaoTeste,
  isIOS,
  isPWAInstalado
} from '../../services/pushNotificationService';
import { ControleHorarioPushDiario } from './ControleHorarioPushDiario';

export function Configuracoes() {
  const { usuario } = useAuth();
  if (usuario?.tipoConta === 'psicologa') {
    return <ConfiguracoesPsicologa />;
  }
  if (usuario?.tipoConta === 'instrutor') {
    return <ConfiguracoesInstrutor />;
  }
  return <ConfiguracoesPadrao />;
}

function ConfiguracoesPadrao() {
  const { usuario, logout, refreshUsuario, temAcessoRecurso } = useAuth();
  const isCac = usuario?.tipoConta === 'cac_individual';
  const { ordens, sincronizarPendentes } = useOrdens();
  const { servicos, atualizarServico, atualizarServicosEmLote, deletarServico } = useServicos();
  const { 
    clientes, buscarArmas, buscarGts, buscarManejos,
    opcoesArmas, carregandoOpcoes, criarOpcaoArma, atualizarOpcaoArma, classificarModelosAutomaticamente, deletarOpcaoArma
  } = useClientes();
  const { 
    locais, criarLocal, atualizarLocal, deletarLocal,
    profissionais, criarProfissional, atualizarProfissional, deletarProfissional 
  } = useAgendamentos();

  const [laudosExpandido, setLaudosExpandido] = useState(false);
  const [tabLaudosAtiva, setTabLaudosAtiva] = useState<'profissional' | 'local'>('profissional');
  const [modalLocalAberto, setModalLocalAberto] = useState(false);
  const [localEditando, setLocalEditando] = useState<{ id?: string, nome: string, taxaPistaDia: number, ativo: boolean } | null>(null);
  const [modalProfissionalAberto, setModalProfissionalAberto] = useState(false);
  const [profissionalEditando, setProfissionalEditando] = useState<{ id?: string, nome: string, tipo: 'Tiro' | 'Psicológico', locaisIds: string[], valorLaudo: number, ativo: boolean } | null>(null);

  const itensFila = ordens.filter(o => o.pendenteSincronizacao).length;
  
  const online = useStatusConexao();
  const navigate = useNavigate();
  const { estado: notif, mostrar, fechar } = useNotificacao();
  const [sincronizando, setSincronizando] = useState(false);
  
  // Controle de Modal de Serviços
  const [modalAberto, setModalAberto] = useState(false);
  const [servicoEditando, setServicoEditando] = useState<ServicoConfig | null>(null);
  const [gerandoTabelaPrecos, setGerandoTabelaPrecos] = useState<'pdf' | 'imprimir' | null>(null);

  // Controle de Desconto Percentual para Filiados (em lote e por serviço)
  const [descontoLotePct, setDescontoLotePct] = useState<string>(() => localStorage.getItem('gcac_desconto_filiado_padrao') || '10');
  const [pularLaudosNoLote, setPularLaudosNoLote] = useState(true);
  const [arredondamentoLote, setArredondamentoLote] = useState<ModoArredondamentoPreco>('exato');
  const [aplicandoDescontoLote, setAplicandoDescontoLote] = useState(false);
  const [descontosInline, setDescontosInline] = useState<Record<string, string>>({});
  const [salvandoDescontoId, setSalvandoDescontoId] = useState<string | null>(null);

  // Controle de Modal de Categorias
  const [modalCategoriaAberto, setModalCategoriaAberto] = useState(false);
  const [categoriaEditando, setCategoriaEditando] = useState<CategoriaServico | null>(null);
  // Controle de Seções Retráteis
  const [servicosExpandido, setServicosExpandido] = useState(false);
  const [usuariosExpandido, setUsuariosExpandido] = useState(false);
  const [manualExpandido, setManualExpandido] = useState(false);
  const [empresaExpandido, setEmpresaExpandido] = useState(false);
  const [alertasExpandido, setAlertasExpandido] = useState(false);
  const [otimizacaoExpandido, setOtimizacaoExpandido] = useState(false);
  const [opcoesArmasExpandido, setOpcoesArmasExpandido] = useState(false);
  const [tipoOpcaoAtiva, setTipoOpcaoAtiva] = useState<'modelo' | 'calibre' | 'fabricante' | 'clube'>('modelo');
  
  // Controle de modal de opções de armas
  const [modalOpcaoAberta, setModalOpcaoAberta] = useState(false);
  const [opcaoEditando, setOpcaoEditando] = useState<{ id?: string, tipo: 'modelo' | 'calibre' | 'fabricante' | 'clube', nome: string, tipoArma?: string } | null>(null);
  const [textoNovaOpcao, setTextoNovaOpcao] = useState('');
  const [tipoArmaNovaOpcao, setTipoArmaNovaOpcao] = useState<string>('PISTOLA');
  const [filtroTipoArmaModelo, setFiltroTipoArmaModelo] = useState<string>('TODOS');
  const [salvandoTipoModeloId, setSalvandoTipoModeloId] = useState<string | null>(null);
  const [classificandoModelos, setClassificandoModelos] = useState(false);
  
  const [migrando, setMigrando] = useState(false);
  const [progressoMigracao, setProgressoMigracao] = useState('');

  const salvarAlertaEmpresa = async (chave: string, valor: string) => {
    localStorage.setItem(chave, valor);
    mostrar('sucesso', 'Prazo de alerta atualizado!');

    if (usuario?.empresaId) {
      let dbColumn = '';
      if (chave === 'config_alerta_cr') dbColumn = 'alerta_cr';
      else if (chave === 'config_alerta_craf') dbColumn = 'alerta_craf';
      else if (chave === 'config_alerta_gt') dbColumn = 'alerta_gt';
      else if (chave === 'config_alerta_manejo') dbColumn = 'alerta_manejo';
      else if (chave === 'config_alerta_ibama_cr') dbColumn = 'alerta_ibama_cr';

      if (dbColumn) {
        const valNum = parseInt(valor, 10);
        if (!isNaN(valNum)) {
          try {
            const { error } = await supabase
              .from('empresas')
              .update({ [dbColumn]: valNum })
              .eq('id', usuario.empresaId);
            if (error) throw error;
            await refreshUsuario();
          } catch (e) {
            console.error('Erro ao salvar no banco:', e);
          }
        }
      }
    }
  };

  const handleMigrarArquivosParaStorage = async () => {
    if (!usuario?.empresaId) return;
    if (!window.confirm('Deseja iniciar a migração de documentos antigos para o Supabase Storage? Isso removerá as imagens/PDFs pesados de dentro do banco de dados e os converterá em links rápidos. Esse processo pode demorar alguns minutos dependendo do volume de dados.')) {
      return;
    }

    setMigrando(true);
    setProgressoMigracao('Iniciando migração...');

    try {
      let totalMigrados = 0;

      // 1. Clientes
      setProgressoMigracao('Buscando clientes para migração...');
      const { data: dbClientes, error: errC } = await supabase
        .from('clientes')
        .select('id, nome, cr_url, cr_ibama_url')
        .eq('empresa_id', usuario.empresaId);
      
      if (errC) throw errC;

      if (dbClientes) {
        const clientesParaMigrar = dbClientes.filter(c => 
          (c.cr_url && c.cr_url.startsWith('data:')) || 
          (c.cr_ibama_url && c.cr_ibama_url.startsWith('data:'))
        );

        for (let i = 0; i < clientesParaMigrar.length; i++) {
          const c = clientesParaMigrar[i];
          setProgressoMigracao(`Migrando documentos do cliente (${i + 1}/${clientesParaMigrar.length}): ${c.nome}...`);

          let crUrl = c.cr_url;
          let crIbamaUrl = c.cr_ibama_url;

          if (crUrl && crUrl.startsWith('data:')) {
            const ext = crUrl.split(';base64,')[0]?.split(':')[1]?.split('/')[1] || 'pdf';
            const path = `${usuario.empresaId}/clientes/${c.id}/cr_${uuidv4()}.${ext}`;
            crUrl = await uploadBase64File(crUrl, 'documentos-clientes', path) || '';
          }

          if (crIbamaUrl && crIbamaUrl.startsWith('data:')) {
            const ext = crIbamaUrl.split(';base64,')[0]?.split(':')[1]?.split('/')[1] || 'pdf';
            const path = `${usuario.empresaId}/clientes/${c.id}/cr_ibama_${uuidv4()}.${ext}`;
            crIbamaUrl = await uploadBase64File(crIbamaUrl, 'documentos-clientes', path) || '';
          }

          const { error: errUpdate } = await supabase
            .from('clientes')
            .update({ cr_url: crUrl || null, cr_ibama_url: crIbamaUrl || null })
            .eq('id', c.id);

          if (errUpdate) console.error(`Erro ao atualizar cr do cliente ${c.nome}:`, errUpdate);
          else totalMigrados++;
        }
      }

      // 2. Armas
      setProgressoMigracao('Buscando armas para migração...');
      const { data: dbArmas, error: errA } = await supabase
        .from('armas')
        .select('id, cliente_id, craf_url, numero_serie')
        .eq('empresa_id', usuario.empresaId);

      if (errA) throw errA;

      if (dbArmas) {
        const armasParaMigrar = dbArmas.filter(a => a.craf_url && a.craf_url.startsWith('data:'));

        for (let i = 0; i < armasParaMigrar.length; i++) {
          const a = armasParaMigrar[i];
          setProgressoMigracao(`Migrando CRAF da arma (${i + 1}/${armasParaMigrar.length}) Série ${a.numero_serie}...`);

          let crafUrl = a.craf_url;
          const ext = crafUrl.split(';base64,')[0]?.split(':')[1]?.split('/')[1] || 'pdf';
          const path = `${usuario.empresaId}/clientes/${a.cliente_id}/armas/${a.id}/craf_${uuidv4()}.${ext}`;
          crafUrl = await uploadBase64File(crafUrl, 'documentos-clientes', path) || '';

          const { error: errUpdate } = await supabase
            .from('armas')
            .update({ craf_url: crafUrl || null })
            .eq('id', a.id);

          if (errUpdate) console.error(`Erro ao atualizar craf da arma ${a.id}:`, errUpdate);
          else totalMigrados++;
        }
      }

      // 3. Guias de Tráfego
      setProgressoMigracao('Buscando guias de tráfego para migração...');
      const { data: dbGts, error: errG } = await supabase
        .from('guias_trafego')
        .select('id, arma_id, arquivo_url')
        .eq('empresa_id', usuario.empresaId);

      if (errG) throw errG;

      if (dbGts) {
        const gtsParaMigrar = dbGts.filter(g => g.arquivo_url && g.arquivo_url.startsWith('data:'));

        for (let i = 0; i < gtsParaMigrar.length; i++) {
          const g = gtsParaMigrar[i];
          setProgressoMigracao(`Migrando Guia de Tráfego (${i + 1}/${gtsParaMigrar.length})...`);

          let arquivoUrl = g.arquivo_url;
          const ext = arquivoUrl.split(';base64,')[0]?.split(':')[1]?.split('/')[1] || 'pdf';
          const path = `${usuario.empresaId}/armas/${g.arma_id}/gts/${g.id}/gt_${uuidv4()}.${ext}`;
          arquivoUrl = await uploadBase64File(arquivoUrl, 'documentos-clientes', path) || '';

          const { error: errUpdate } = await supabase
            .from('guias_trafego')
            .update({ arquivo_url: arquivoUrl || null })
            .eq('id', g.id);

          if (errUpdate) console.error(`Erro ao atualizar gt ${g.id}:`, errUpdate);
          else totalMigrados++;
        }
      }

      // 4. Autorizações de Manejo
      setProgressoMigracao('Buscando autorizações de manejo para migração...');
      const { data: dbManejos, error: errM } = await supabase
        .from('autorizacoes_manejo')
        .select('id, cliente_id, nome_fazenda, arquivo_url')
        .eq('empresa_id', usuario.empresaId);

      if (errM) throw errM;

      if (dbManejos) {
        const manejosParaMigrar = dbManejos.filter(m => m.arquivo_url && m.arquivo_url.startsWith('data:'));

        for (let i = 0; i < manejosParaMigrar.length; i++) {
          const m = manejosParaMigrar[i];
          setProgressoMigracao(`Migrando Autorização de Manejo (${i + 1}/${manejosParaMigrar.length}): ${m.nome_fazenda}...`);

          let arquivoUrl = m.arquivo_url;
          const ext = arquivoUrl.split(';base64,')[0]?.split(':')[1]?.split('/')[1] || 'pdf';
          const path = `${usuario.empresaId}/clientes/${m.cliente_id}/manejos/${m.id}/manejo_${uuidv4()}.${ext}`;
          arquivoUrl = await uploadBase64File(arquivoUrl, 'documentos-clientes', path) || '';

          const { error: errUpdate } = await supabase
            .from('autorizacoes_manejo')
            .update({ arquivo_url: arquivoUrl || null })
            .eq('id', m.id);

          if (errUpdate) console.error(`Erro ao atualizar manejo ${m.id}:`, errUpdate);
          else totalMigrados++;
        }
      }

      setProgressoMigracao(`Concluído! Total de arquivos migrados com sucesso: ${totalMigrados}`);
      mostrar('sucesso', 'Migração concluída com sucesso! Recarregando a página...');
      setTimeout(() => {
        window.location.reload();
      }, 2000);
    } catch (e: any) {
      console.error('Erro na migração:', e);
      setProgressoMigracao(`Falha na migração: ${e.message}`);
      mostrar('erro', 'Falha ao migrar arquivos: ' + e.message);
    } finally {
      setMigrando(false);
    }
  };
  
  const [formEmpresa, setFormEmpresa] = useState({
    razaoSocial: usuario?.dadosEmpresa?.razaoSocialFantasia || '',
    cnpj: usuario?.dadosEmpresa?.cnpj || '',
    endereco: usuario?.dadosEmpresa?.endereco || '',
    telefone: usuario?.dadosEmpresa?.contatoTelefone || '',
    responsavel: usuario?.dadosEmpresa?.responsavelNome || '',
    clubeParceiro: usuario?.dadosEmpresa?.clubeParceiroPadrao || '',
    logoUrl: usuario?.dadosEmpresa?.logoUrl || '',
    mensagemAlertaCraf: usuario?.dadosEmpresa?.mensagemAlertaCraf || ''
  });
  const [salvandoEmpresa, setSalvandoEmpresa] = useState(false);
  const [processandoLogo, setProcessandoLogo] = useState(false);
  const fileInputLogoRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (usuario?.dadosEmpresa && !empresaExpandido) {
      setFormEmpresa({
        razaoSocial: usuario.dadosEmpresa.razaoSocialFantasia || '',
        cnpj: usuario.dadosEmpresa.cnpj || '',
        endereco: usuario.dadosEmpresa.endereco || '',
        telefone: usuario.dadosEmpresa.contatoTelefone || '',
        responsavel: usuario.dadosEmpresa.responsavelNome || '',
        clubeParceiro: usuario.dadosEmpresa.clubeParceiroPadrao || '',
        logoUrl: usuario.dadosEmpresa.logoUrl || '',
        mensagemAlertaCraf: usuario.dadosEmpresa.mensagemAlertaCraf || ''
      });
    }
  }, [usuario?.dadosEmpresa, empresaExpandido]);

  const handleSalvarEmpresa = async () => {
    if (!usuario?.empresaId) {
      mostrar('erro', 'ID da empresa não localizado. Recarregue a página.');
      return;
    }
    setSalvandoEmpresa(true);
    try {
      const { error } = await supabase
        .from('empresas')
        .update({
          clube_parceiro_padrao: formEmpresa.clubeParceiro.trim().toUpperCase(),
          razao_social_fantasia: formEmpresa.razaoSocial.trim(),
          responsavel_nome: formEmpresa.responsavel.trim(),
          contato_telefone: formEmpresa.telefone.trim(),
          endereco: formEmpresa.endereco.trim(),
          cnpj: formEmpresa.cnpj.trim(),
          logo_url: formEmpresa.logoUrl || null,
          mensagem_alerta_craf: formEmpresa.mensagemAlertaCraf.trim() || null
        })
        .eq('id', usuario.empresaId);

      if (error) throw error;

      mostrar('sucesso', 'Dados da empresa e logotipo atualizados com sucesso!');
      await refreshUsuario();
      setEmpresaExpandido(false);
    } catch (e: any) {
      console.error(e);
      mostrar('erro', 'Falha ao salvar dados da empresa: ' + e.message);
    } finally {
      setSalvandoEmpresa(false);
    }
  };
  
  // Controle de Seleção do Manual
  const [secoesSelecionadas, setSecoesSelecionadas] = useState<string[]>(CONTEUDO_MANUAL.map(s => s.id));
  const [gerandoManual, setGerandoManual] = useState(false);

  // Configurações do CAC / Empresa sincronizadas
  const getSanitizedAlerta = (key: string, defaultValue: string, dbValue?: number) => {
    if (dbValue !== undefined && dbValue !== null) return String(dbValue);
    if (typeof window === 'undefined') return defaultValue;
    const val = localStorage.getItem(key);
    if (!val) return defaultValue;
    const parsed = parseInt(val, 10);
    if (isNaN(parsed) || parsed < 1 || parsed > 60) return defaultValue;
    return val;
  };

  const [alertaCr, setAlertaCr] = useState(() => getSanitizedAlerta('config_alerta_cr', '60', usuario?.dadosEmpresa?.alertaCr));
  const [alertaCraf, setAlertaCraf] = useState(() => getSanitizedAlerta('config_alerta_craf', '60', usuario?.dadosEmpresa?.alertaCraf));
  const [alertaGt, setAlertaGt] = useState(() => getSanitizedAlerta('config_alerta_gt', '20', usuario?.dadosEmpresa?.alertaGt));
  const [alertaManejo, setAlertaManejo] = useState(() => getSanitizedAlerta('config_alerta_manejo', '7', usuario?.dadosEmpresa?.alertaManejo));
  const [alertaCrIbama, setAlertaCrIbama] = useState(() => getSanitizedAlerta('config_alerta_ibama_cr', '30', usuario?.dadosEmpresa?.alertaCrIbama));
  const [ocultarIbama, setOcultarIbama] = useState(() => {
    if (usuario?.dadosEmpresa?.ocultarIbama !== undefined && usuario?.dadosEmpresa?.ocultarIbama !== null) {
      return usuario.dadosEmpresa.ocultarIbama;
    }
    return typeof window !== 'undefined' ? localStorage.getItem('config_ocultar_ibama') === 'true' : false;
  });

  useEffect(() => {
    if (usuario?.dadosEmpresa) {
      const de = usuario.dadosEmpresa;
      if (de.alertaCr !== undefined && de.alertaCr !== null) setAlertaCr(String(de.alertaCr));
      if (de.alertaCraf !== undefined && de.alertaCraf !== null) setAlertaCraf(String(de.alertaCraf));
      if (de.alertaGt !== undefined && de.alertaGt !== null) setAlertaGt(String(de.alertaGt));
      if (de.alertaManejo !== undefined && de.alertaManejo !== null) setAlertaManejo(String(de.alertaManejo));
      if (de.alertaCrIbama !== undefined && de.alertaCrIbama !== null) setAlertaCrIbama(String(de.alertaCrIbama));
      if (de.ocultarIbama !== undefined && de.ocultarIbama !== null) setOcultarIbama(de.ocultarIbama);
    }
  }, [usuario?.dadosEmpresa]);
  const [exportando, setExportando] = useState(false);

  // Push Notifications
  const [pushAtivo, setPushAtivo] = useState(false);
  const [pushCarregando, setPushCarregando] = useState(false);
  const [pushPermissao, setPushPermissao] = useState<NotificationPermission | 'unsupported'>('default');
  const [pushInstalado, setPushInstalado] = useState(false);

  useEffect(() => {
    // Verificar estado atual das notificações ao carregar
    if (suportaPushNotification()) {
      setPushPermissao(verificarStatusPermissao());
      verificarSubscriptionAtiva().then(setPushAtivo);
    } else {
      setPushPermissao('unsupported');
    }
    setPushInstalado(isPWAInstalado());
  }, []);

  // Vínculos do CAC
  const [vinculosCac, setVinculosCac] = useState<any[]>([]);
  const [carregandoVinculos, setCarregandoVinculos] = useState(false);

  const carregarVinculosCac = useCallback(async () => {
    if (!usuario?.empresaId || !isCac) return;
    setCarregandoVinculos(true);
    const dados = await buscarVinculosCAC(usuario.empresaId);
    setVinculosCac(dados.filter(d => d.status === 'ativo'));
    setCarregandoVinculos(false);
  }, [usuario, isCac]);

  useEffect(() => {
    if (isCac) {
      carregarVinculosCac();
    }
  }, [isCac, carregarVinculosCac]);

  const handleRevogarVinculoCac = async (vinculoId: string, despachanteNome: string) => {
    if (!usuario?.empresaId || !confirm(`Deseja revogar o acesso do despachante "${despachanteNome}" ao seu acervo?`)) return;
    const res = await revogarVinculo(vinculoId, 'cac', usuario.empresaId);
    if (res.sucesso) {
      mostrar('sucesso', 'Acesso revogado com sucesso!');
      carregarVinculosCac();
    } else {
      mostrar('erro', res.erro || 'Falha ao revogar acesso.');
    }
  };

  const handleTogglePermissaoEdicao = async (vinculoId: string, permitir: boolean) => {
    try {
      const termoTexto = permitir 
        ? 'Estou ciente e autorizo este despachante a gerenciar, atualizar e editar os dados do meu acervo.' 
        : null;
      
      const { error } = await supabase
        .from('vinculos_despachante_cac')
        .update({ 
          permite_edicao: permitir,
          autorizado_edicao_em: permitir ? new Date().toISOString() : null,
          termo_aceito_texto: termoTexto
        })
        .eq('id', vinculoId);

      if (error) throw error;
      mostrar('sucesso', permitir ? 'Permissão de edição concedida!' : 'Permissão de edição removida.');
      carregarVinculosCac();
    } catch (err: any) {
      console.error(err);
      mostrar('erro', 'Erro ao alterar permissão de edição.');
    }
  };

  const salvarConfiguracoesCac = async (chave: string, valor: string) => {
    localStorage.setItem(chave, valor);
    mostrar('sucesso', 'Configuração de prazo atualizada!');

    if (usuario?.empresaId) {
      let dbColumn = '';
      if (chave === 'config_alerta_cr') dbColumn = 'alerta_cr';
      else if (chave === 'config_alerta_craf') dbColumn = 'alerta_craf';
      else if (chave === 'config_alerta_gt') dbColumn = 'alerta_gt';
      else if (chave === 'config_alerta_manejo') dbColumn = 'alerta_manejo';
      else if (chave === 'config_alerta_ibama_cr') dbColumn = 'alerta_ibama_cr';

      if (dbColumn) {
        const valNum = parseInt(valor, 10);
        if (!isNaN(valNum)) {
          try {
            const { error } = await supabase
              .from('empresas')
              .update({ [dbColumn]: valNum })
              .eq('id', usuario.empresaId);
            if (error) throw error;
            await refreshUsuario();
          } catch (e) {
            console.error('Erro ao salvar no banco:', e);
          }
        }
      }
    }
  };

  const handleToggleIbama = async (checked: boolean) => {
    setOcultarIbama(checked);
    localStorage.setItem('config_ocultar_ibama', String(checked));
    mostrar('sucesso', checked ? 'Monitoramento IBAMA/SIMAF desativado.' : 'Monitoramento IBAMA/SIMAF ativado.');

    if (usuario?.empresaId) {
      try {
        const { error } = await supabase
          .from('empresas')
          .update({ ocultar_ibama: checked })
          .eq('id', usuario.empresaId);
        if (error) throw error;
        await refreshUsuario();
      } catch (e) {
        console.error('Erro ao salvar no banco:', e);
      }
    }
  };

  const handleExportarPdf = async () => {
    const cliente = clientes.find(c => c.cpf && c.cpf.trim() !== '') || clientes[0];
    if (!cliente) {
      mostrar('erro', 'Perfil de acervo não encontrado.');
      return;
    }
    setExportando(true);
    try {
      const armas = await buscarArmas(cliente.id, cliente.empresaId);
      const armasComGts = await Promise.all(armas.map(async (arma) => {
        const gts = await buscarGts(arma.id);
        return { ...arma, gts };
      }));
      const manejos = await buscarManejos(cliente.id, cliente.empresaId);

      const perfil = {
        nome: cliente.nome,
        cpf: cliente.cpf,
        contato: cliente.contato,
        cr: cliente.numeroCr,
        vencimentoCr: cliente.vencimentoCr,
        crIbama: cliente.numeroCrIbama,
        vencimentoCrIbama: cliente.vencimentoCrIbama,
        endereco: cliente.endereco,
        crTiroDesportivo: cliente.crTiroDesportivo,
        crCaca: cliente.crCaca,
        crColecionamento: cliente.crColecionamento
      };

      await exportarAcervoPdf(perfil, armasComGts, manejos);
      mostrar('sucesso', 'PDF do acervo gerado com sucesso!');
      // Rastreia exportação para o painel admin
      if (usuario?.email) incrementarExportacao(usuario.email).catch(() => {});
    } catch (e) {
      console.error(e);
      mostrar('erro', 'Falha ao exportar PDF.');
    } finally {
      setExportando(false);
    }
  };

  const handleExportarExcel = async () => {
    const cliente = clientes.find(c => c.cpf && c.cpf.trim() !== '') || clientes[0];
    if (!cliente) {
      mostrar('erro', 'Perfil de acervo não encontrado.');
      return;
    }
    setExportando(true);
    try {
      const armas = await buscarArmas(cliente.id, cliente.empresaId);
      const armasComGts = await Promise.all(armas.map(async (arma) => {
        const gts = await buscarGts(arma.id);
        return { ...arma, gts };
      }));
      const manejos = await buscarManejos(cliente.id, cliente.empresaId);

      const perfil = {
        nome: cliente.nome,
        cpf: cliente.cpf,
        contato: cliente.contato,
        cr: cliente.numeroCr,
        vencimentoCr: cliente.vencimentoCr,
        crIbama: cliente.numeroCrIbama,
        vencimentoCrIbama: cliente.vencimentoCrIbama,
        endereco: cliente.endereco,
        crTiroDesportivo: cliente.crTiroDesportivo,
        crCaca: cliente.crCaca,
        crColecionamento: cliente.crColecionamento
      };

      await exportarAcervoExcel(perfil, armasComGts, manejos);
      mostrar('sucesso', 'Planilha Excel gerada com sucesso!');
      // Rastreia exportação para o painel admin
      if (usuario?.email) incrementarExportacao(usuario.email).catch(() => {});
    } catch (e) {
      console.error(e);
      mostrar('erro', 'Falha ao exportar Excel.');
    } finally {
      setExportando(false);
    }
  };

  const handleExportarAcervo = async () => {
    const cliente = clientes.find(c => c.cpf && c.cpf.trim() !== '') || clientes[0];
    if (!cliente) {
      mostrar('erro', 'Perfil de acervo não encontrado.');
      return;
    }
    setExportando(true);
    try {
      const armas = await buscarArmas(cliente.id, cliente.empresaId);
      const armasComGts = await Promise.all(armas.map(async (arma) => {
        const gts = await buscarGts(arma.id);
        return { ...arma, gts };
      }));
      const manejos = await buscarManejos(cliente.id, cliente.empresaId);

      const backup = {
        exportadoEm: new Date().toISOString(),
        perfil: {
          nome: cliente.nome,
          cpf: cliente.cpf,
          contato: cliente.contato,
          cr: cliente.numeroCr,
          vencimentoCr: cliente.vencimentoCr,
          crIbama: cliente.numeroCrIbama,
          vencimentoCrIbama: cliente.vencimentoCrIbama,
          endereco: cliente.endereco
        },
        armas: armasComGts.map(a => ({
          tipo: a.tipo,
          modelo: a.modelo,
          calibre: a.calibre,
          fabricante: a.fabricante,
          numeroSerie: a.numeroSerie,
          numeroSigma: a.numeroSigma,
          acervo: a.acervo,
          vencimentoCraf: a.vencimentoCraf,
          gts: a.gts.map(g => ({
            tipo: g.tipo,
            vencimento: g.vencimento,
            destino: g.destino
          }))
        })),
        manejos: manejos.map(m => ({
          fazenda: m.nomeFazenda,
          proprietario: m.nomeProprietario,
          car: m.numeroCar,
          cidade: m.cidade,
          vencimento: m.vencimento,
          status: m.status
        }))
      };

      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `backup_acervo_gcac_${cliente.nome.toLowerCase().replace(/\s+/g, '_')}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
      mostrar('sucesso', 'Backup baixado com sucesso!');
      // Rastreia exportação para o painel admin
      if (usuario?.email) incrementarExportacao(usuario.email).catch(() => {});
    } catch (e) {
      console.error(e);
      mostrar('erro', 'Falha ao exportar acervo.');
    } finally {
      setExportando(false);
    }
  };

  const toggleSecao = (id: string) => {
    setSecoesSelecionadas(prev => 
      prev.includes(id) ? prev.filter(s => s !== id) : [...prev, id]
    );
  };

  const selecionarTodas = () => setSecoesSelecionadas(CONTEUDO_MANUAL.map(s => s.id));
  const limparTodas = () => setSecoesSelecionadas([]);

  const handleGerarManual = async () => {
    if (secoesSelecionadas.length === 0) {
      mostrar('aviso', 'Selecione ao menos uma seção para o manual.');
      return;
    }
    setGerandoManual(true);
    try {
      await baixarManualPdf(secoesSelecionadas);
      mostrar('sucesso', 'Manual gerado com sucesso!');
    } catch (e) {
      mostrar('erro', 'Erro ao gerar o manual.');
    } finally {
      setGerandoManual(false);
    }
  };

  const handleSincronizarTudo = async () => {
    if (!online || !usuario) {
      mostrar('aviso', 'Você precisa estar online e logado para sincronizar.');
      return;
    }
    setSincronizando(true);
    try {
      const { ok, erro, precisaReconectar, motivo } = await sincronizarPendentes({ interativo: true });
      if (precisaReconectar) {
        mostrar('aviso', motivo || 'Sessão do Google Drive expirada. Autorize o popup do Google ou entre novamente com Google.');
      } else if (erro === 0 && ok > 0) {
        mostrar('sucesso', `${ok} OS enviada${ok > 1 ? 's' : ''} pro Google Drive com sucesso!`);
      } else if (erro === 0 && ok === 0) {
        mostrar('info', 'Nenhuma OS pendente para sincronizar.');
      } else {
        mostrar('aviso', `${ok} sincronizadas, ${erro} com falha.`);
      }
    } finally {
      setSincronizando(false);
    }
  };

  const handleExcluirServico = async (s: ServicoConfig) => {
    if (window.confirm(`Tem certeza que deseja excluir o serviço "${s.nome}"?`)) {
      try {
        await deletarServico(s.id);
        mostrar('sucesso', 'Serviço excluído com sucesso.');
      } catch {
        mostrar('erro', 'Erro ao excluir serviço.');
      }
    }
  };

  const abrirNovoServico = () => {
    setServicoEditando(null);
    setModalAberto(true);
  };

  const abrirEditarServico = (s: ServicoConfig) => {
    setServicoEditando(s);
    setModalAberto(true);
  };

  const handleAplicarDescontoEmLote = async () => {
    const pct = Math.max(0, Math.min(100, parseFloat(descontoLotePct.replace(',', '.')) || 0));
    localStorage.setItem('gcac_desconto_filiado_padrao', descontoLotePct.replace('.', ','));

    const categoriasEmpresa = usuario?.dadosEmpresa?.categoriasServico || [];
    const alvos = servicos.filter(s => {
      if ((Number(s.valorPadrao) || 0) <= 0) return false;
      if (pularLaudosNoLote && isLaudoExame(s.categoria || '', categoriasEmpresa)) return false;
      return true;
    });

    if (alvos.length === 0) {
      mostrar('aviso', 'Nenhum serviço elegível para recalcular com este filtro.');
      return;
    }

    const msgConfirm = `Aplicar ${formatarPercentualDesconto(pct)} de desconto para Filiados em ${alvos.length} serviço(s)?\n\nO Preço Filiado será recalculado automaticamente a partir do Preço Base${pularLaudosNoLote ? ' (mantendo Laudos sem alteração)' : ''}.`;
    if (!window.confirm(msgConfirm)) return;

    setAplicandoDescontoLote(true);
    try {
      const atualizacoes = alvos.map(s => ({
        id: s.id,
        valorFiliado: calcularValorFiliadoPorPercentual(s.valorPadrao, pct, arredondamentoLote),
      }));
      await atualizarServicosEmLote(atualizacoes);
      setDescontosInline({});
      mostrar('sucesso', `Desconto de ${formatarPercentualDesconto(pct)} aplicado em ${alvos.length} serviço(s)!`);
    } catch (e) {
      console.error('Erro ao aplicar desconto em lote:', e);
      mostrar('erro', 'Falha ao atualizar preços de filiado em lote.');
    } finally {
      setAplicandoDescontoLote(false);
    }
  };

  const handleSalvarDescontoInline = async (servico: ServicoConfig) => {
    const raw = descontosInline[servico.id];
    if (raw === undefined) return;

    const pctNovo = Math.max(0, Math.min(100, parseFloat(raw.replace(',', '.')) || 0));
    const pctAtual = calcularDescontoPercentual(servico.valorPadrao, servico.valorFiliado);
    const novoValorFiliado = calcularValorFiliadoPorPercentual(servico.valorPadrao, pctNovo, arredondamentoLote);

    if (Math.abs(pctNovo - pctAtual) < 0.05 && Math.abs(novoValorFiliado - (servico.valorFiliado || 0)) < 0.01) {
      setDescontosInline(prev => {
        const next = { ...prev };
        delete next[servico.id];
        return next;
      });
      return;
    }

    setSalvandoDescontoId(servico.id);
    try {
      await atualizarServico(servico.id, { valorFiliado: novoValorFiliado });
      setDescontosInline(prev => {
        const next = { ...prev };
        delete next[servico.id];
        return next;
      });
      mostrar('sucesso', `${servico.nome}: Filiado atualizado para ${formatarMoeda(novoValorFiliado)} (-${formatarPercentualDesconto(pctNovo)})`);
    } catch (e) {
      console.error('Erro ao atualizar desconto do serviço:', e);
      mostrar('erro', 'Erro ao salvar porcentagem de desconto do serviço.');
    } finally {
      setSalvandoDescontoId(null);
    }
  };

  const handleBaixarPdfTabelaPrecos = async () => {
    if (servicos.length === 0) {
      mostrar('aviso', 'Cadastre ao menos um serviço antes de gerar o PDF.');
      return;
    }
    setGerandoTabelaPrecos('pdf');
    try {
      await baixarPdfTabelaPrecos(servicos, {
        dadosEmpresa: usuario?.dadosEmpresa,
        empresaId: usuario?.empresaId,
        usuarioEmail: usuario?.email,
        tipoConta: usuario?.tipoConta,
      });
      mostrar('sucesso', 'PDF da tabela de preços gerado com sucesso!');
    } catch (e) {
      console.error('Erro ao gerar PDF da tabela de preços:', e);
      mostrar('erro', 'Falha ao gerar o PDF da tabela de preços.');
    } finally {
      setGerandoTabelaPrecos(null);
    }
  };

  const handleImprimirTabelaPrecos = async () => {
    if (servicos.length === 0) {
      mostrar('aviso', 'Cadastre ao menos um serviço antes de imprimir a tabela.');
      return;
    }
    setGerandoTabelaPrecos('imprimir');
    try {
      await imprimirPdfTabelaPrecos(servicos, {
        dadosEmpresa: usuario?.dadosEmpresa,
        empresaId: usuario?.empresaId,
        usuarioEmail: usuario?.email,
        tipoConta: usuario?.tipoConta,
      });
    } catch (e) {
      console.error('Erro ao imprimir tabela de preços:', e);
      mostrar('erro', 'Falha ao abrir impressão da tabela de preços.');
    } finally {
      setGerandoTabelaPrecos(null);
    }
  };

  const categorias = usuario?.dadosEmpresa?.categoriasServico || [
    { id: 'honorario', nome: 'Honorário', calculaComoServico: true },
    { id: 'laudo', nome: 'Laudo', calculaComoServico: false }
  ];

  const abrirNovaCategoria = () => {
    setCategoriaEditando(null);
    setModalCategoriaAberto(true);
  };

  const abrirEditarCategoria = (cat: CategoriaServico) => {
    setCategoriaEditando(cat);
    setModalCategoriaAberto(true);
  };

  const handleSalvarCategoria = async (dados: { nome: string; calculaComoServico: boolean }) => {
    if (!usuario?.empresaId) return;

    let novasCategorias: CategoriaServico[] = [];

    const nomeFormatado = dados.nome.trim();

    if (categoriaEditando) {
      if (categoriaEditando.id === 'honorario' || categoriaEditando.id === 'laudo') {
        mostrar('erro', 'As categorias padrão não podem ser editadas.');
        return;
      }
      novasCategorias = categorias.map(c => 
        c.id === categoriaEditando.id 
          ? { ...c, nome: nomeFormatado, calculaComoServico: dados.calculaComoServico } 
          : c
      );
    } else {
      const existe = categorias.some(c => c.nome.toUpperCase() === nomeFormatado.toUpperCase());
      if (existe) {
        mostrar('erro', 'Já existe uma categoria com este nome.');
        return;
      }

      const novaCat: CategoriaServico = {
        id: uuidv4(),
        nome: nomeFormatado,
        calculaComoServico: dados.calculaComoServico
      };
      novasCategorias = [...categorias, novaCat];
    }

    try {
      const { error } = await supabase
        .from('empresas')
        .update({
          categorias_servico: novasCategorias
        })
        .eq('id', usuario.empresaId);

      if (error) throw error;

      mostrar('sucesso', 'Categorias atualizadas com sucesso!');
      await refreshUsuario();
    } catch (err: any) {
      console.error(err);
      mostrar('erro', 'Erro ao salvar categoria: ' + err.message);
    }
  };

  const handleExcluirCategoria = async (cat: CategoriaServico) => {
    if (!usuario?.empresaId) return;

    if (cat.id === 'honorario' || cat.id === 'laudo') {
      mostrar('erro', 'As categorias padrão não podem ser excluídas.');
      return;
    }

    const usaCategoria = servicos.some(s => (s.categoria || '').trim().toUpperCase() === cat.nome.trim().toUpperCase());
    if (usaCategoria) {
      mostrar('erro', `Não é possível excluir esta categoria pois ela está vinculada a serviços.`);
      return;
    }

    if (!window.confirm(`Tem certeza que deseja excluir a categoria "${cat.nome}"?`)) {
      return;
    }

    const novasCategorias = categorias.filter(c => c.id !== cat.id);

    try {
      const { error } = await supabase
        .from('empresas')
        .update({
          categorias_servico: novasCategorias
        })
        .eq('id', usuario.empresaId);

      if (error) throw error;

      mostrar('sucesso', 'Categoria excluída com sucesso!');
      await refreshUsuario();
    } catch (err: any) {
      console.error(err);
      mostrar('erro', 'Erro ao excluir categoria: ' + err.message);
    }
  };

  if (isCac) {
    return (
      <div className="max-w-2xl mx-auto space-y-6 animate-fade-in pb-20">
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Settings2 className="text-brand-blue" />
          Configurações do Atirador
        </h1>
        <p className="text-gray-400 text-sm">Personalize os alertas de prazos, monitoramento de documentos e faça backup do seu acervo.</p>

        {/* ── Painel de Alertas ── */}
        <div className="card space-y-5">
          <div className="flex items-center gap-2 pb-3 border-b border-brand-dark-5">
            <ShieldAlert className="text-brand-blue-light" size={18} />
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">Prazos de Alerta e Antecedência</h2>
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Alerta CR */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">CR (Exército/PF)</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={alertaCr}
                  onChange={e => {
                    let val = e.target.value;
                    if (val !== '') {
                      const num = parseInt(val, 10);
                      if (num < 1) val = '1';
                      if (num > 60) val = '60';
                    }
                    setAlertaCr(val);
                  }}
                  onBlur={() => salvarConfiguracoesCac('config_alerta_cr', alertaCr)}
                  className="input font-bold text-sm w-20 text-center"
                  placeholder="Ex: 60"
                />
                <span className="text-xs text-gray-400">dias de antecedência</span>
              </div>
              <p className="text-[10px] text-gray-500 font-bold uppercase tracking-wider leading-normal">
                Defina de 1 a 60 dias de antecedência para o alerta.
              </p>
            </div>

            {/* Alerta CRAF */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">CRAF (Armas)</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={alertaCraf}
                  onChange={e => {
                    let val = e.target.value;
                    if (val !== '') {
                      const num = parseInt(val, 10);
                      if (num < 1) val = '1';
                      if (num > 60) val = '60';
                    }
                    setAlertaCraf(val);
                  }}
                  onBlur={() => salvarConfiguracoesCac('config_alerta_craf', alertaCraf)}
                  className="input font-bold text-sm w-20 text-center"
                  placeholder="Ex: 60"
                />
                <span className="text-xs text-gray-400">dias de antecedência</span>
              </div>
              <p className="text-[10px] text-gray-500 font-bold uppercase tracking-wider leading-normal">
                Defina de 1 a 60 dias de antecedência para o alerta.
              </p>
            </div>

            {/* Alerta GT */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Guia de Tráfego (GT)</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={alertaGt}
                  onChange={e => {
                    let val = e.target.value;
                    if (val !== '') {
                      const num = parseInt(val, 10);
                      if (num < 1) val = '1';
                      if (num > 60) val = '60';
                    }
                    setAlertaGt(val);
                  }}
                  onBlur={() => salvarConfiguracoesCac('config_alerta_gt', alertaGt)}
                  className="input font-bold text-sm w-20 text-center"
                  placeholder="Ex: 20"
                />
                <span className="text-xs text-gray-400">dias de antecedência</span>
              </div>
              <p className="text-[10px] text-gray-500 font-bold uppercase tracking-wider leading-normal">
                Defina de 1 a 60 dias de antecedência para o alerta.
              </p>
            </div>

            {/* Alerta Manejo */}
            {!ocultarIbama && (
              <div className="space-y-1.5 animate-fade-in">
                <label className="text-xs font-bold text-gray-400 uppercase">SIMAF / Manejo</label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={alertaManejo}
                    onChange={e => {
                      let val = e.target.value;
                      if (val !== '') {
                        const num = parseInt(val, 10);
                        if (num < 1) val = '1';
                        if (num > 60) val = '60';
                      }
                      setAlertaManejo(val);
                    }}
                    onBlur={() => salvarConfiguracoesCac('config_alerta_manejo', alertaManejo)}
                    className="input font-bold text-sm w-20 text-center"
                    placeholder="Ex: 7"
                  />
                  <span className="text-xs text-gray-400">dias de antecedência</span>
                </div>
                <p className="text-[10px] text-gray-500 font-bold uppercase tracking-wider leading-normal">
                  Defina de 1 a 60 dias de antecedência para o alerta.
                </p>
              </div>
            )}

            {/* Alerta CR IBAMA */}
            {!ocultarIbama && (
              <div className="space-y-1.5 animate-fade-in">
                <label className="text-xs font-bold text-gray-400 uppercase">CR IBAMA</label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={alertaCrIbama}
                    onChange={e => {
                      let val = e.target.value;
                      if (val !== '') {
                        const num = parseInt(val, 10);
                        if (num < 1) val = '1';
                        if (num > 60) val = '60';
                      }
                      setAlertaCrIbama(val);
                    }}
                    onBlur={() => salvarConfiguracoesCac('config_alerta_ibama_cr', alertaCrIbama)}
                    className="input font-bold text-sm w-20 text-center"
                    placeholder="Ex: 30"
                  />
                  <span className="text-xs text-gray-400">dias de antecedência</span>
                </div>
                <p className="text-[10px] text-gray-500 font-bold uppercase tracking-wider leading-normal">
                  Defina de 1 a 60 dias de antecedência para o alerta. (O alerta mudará para 'Renovável' automaticamente após o vencimento).
                </p>
              </div>
            )}
          </div>
        </div>

        {/* ── Monitoramento IBAMA / SIMAF ── */}
        <div className="card space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="text-brand-blue-light" size={18} />
              <div>
                <h2 className="text-sm font-bold text-white tracking-wider">Monitoramento IBAMA / SIMAF</h2>
                <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest mt-0.5">
                  Desative caso você não utilize autorizações de caça/manejo
                </p>
              </div>
            </div>
            
            <button 
              onClick={() => handleToggleIbama(!ocultarIbama)}
              className={`w-12 h-6 rounded-full flex items-center transition-all p-1 ${
                ocultarIbama ? 'bg-brand-dark-5 justify-start' : 'bg-brand-green justify-end'
              }`}
            >
              <div className="w-4 h-4 rounded-full bg-white shadow-md" />
            </button>
          </div>
        </div>

        {/* ── Notificações Push ── */}
        <div className="card space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-brand-dark-5">
            <Bell className="text-brand-blue" size={18} />
            <div>
              <h2 className="text-sm font-bold text-white uppercase tracking-wider">Notificações no Celular</h2>
              <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest mt-0.5">
                Alertas de vencimento direto na sua tela
              </p>
            </div>
          </div>

          {/* Status atual */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {pushAtivo ? (
                <div className="w-2.5 h-2.5 rounded-full bg-brand-green animate-pulse" />
              ) : (
                <div className="w-2.5 h-2.5 rounded-full bg-gray-600" />
              )}
              <p className="text-sm font-bold text-white">
                {pushPermissao === 'unsupported'
                  ? 'Não suportado neste navegador'
                  : pushPermissao === 'denied'
                  ? 'Notificações bloqueadas'
                  : pushAtivo
                  ? 'Notificações ativadas neste dispositivo'
                  : 'Notificações desativadas'}
              </p>
            </div>
          </div>

          {/* Aviso de bloqueio */}
          {pushPermissao === 'denied' && (
            <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-3 text-xs text-red-400">
              <strong>Permissão bloqueada.</strong> Vá nas configurações do navegador/celular,
              encontre este site e ative as notificações manualmente. Depois volte aqui e ative.
            </div>
          )}

          {/* Aviso iOS sem instalar */}
          {isIOS() && !pushInstalado && pushPermissao !== 'denied' && (
            <div className="bg-brand-blue/10 border border-brand-blue/20 rounded-xl p-3 space-y-2">
              <p className="text-xs font-bold text-white flex items-center gap-2">
                <Smartphone size={14} className="text-brand-blue" />
                iPhone detectado — instale o app primeiro
              </p>
              <p className="text-xs text-gray-400 leading-relaxed">
                No Safari, toque no ícone <strong className="text-white">Compartilhar ↑</strong> e escolha
                <strong className="text-white"> "Adicionar à Tela de Início"</strong>.
                Depois abra o app pela tela inicial e ative as notificações aqui.
              </p>
            </div>
          )}

          {/* Botões de ação */}
          {pushPermissao !== 'denied' && pushPermissao !== 'unsupported' && (
            <div className="flex flex-wrap gap-2">
              {!pushAtivo ? (
                <button
                  onClick={async () => {
                    if (!usuario?.empresaId) return;
                    setPushCarregando(true);
                    const resultado = await ativarNotificacoesPush(usuario.empresaId);
                    if (resultado.sucesso) {
                      setPushAtivo(true);
                      setPushPermissao('granted');
                      await enviarNotificacaoTeste();
                      mostrar('sucesso', 'Notificações ativadas! Você receberá alertas de vencimentos.');
                    } else {
                      mostrar('erro', resultado.erro || 'Erro ao ativar notificações.');
                    }
                    setPushCarregando(false);
                  }}
                  disabled={pushCarregando || (isIOS() && !pushInstalado)}
                  className="btn-primary flex items-center gap-2 text-xs py-2.5"
                >
                  {pushCarregando ? <Loader2 size={14} className="animate-spin" /> : <Bell size={14} />}
                  {pushCarregando ? 'Ativando...' : 'Ativar Notificações neste Celular'}
                </button>
              ) : (
                <>
                  <button
                    onClick={async () => {
                      await enviarNotificacaoTeste();
                      mostrar('sucesso', 'Notificação de teste enviada!');
                    }}
                    className="btn-ghost flex items-center gap-2 text-xs py-2.5 border border-brand-dark-5"
                  >
                    <CheckCircle2 size={14} className="text-brand-green" /> Testar Notificação
                  </button>
                  <button
                    onClick={async () => {
                      if (!usuario?.empresaId) return;
                      setPushCarregando(true);
                      await desativarNotificacoesPush(usuario.empresaId);
                      setPushAtivo(false);
                      mostrar('info', 'Notificações desativadas neste dispositivo.');
                      setPushCarregando(false);
                    }}
                    disabled={pushCarregando}
                    className="btn-ghost flex items-center gap-2 text-xs py-2.5 text-red-400 border border-red-500/20 hover:bg-red-500/10"
                  >
                    <BellOff size={14} /> Desativar
                  </button>
                </>
              )}
            </div>
          )}

          <ControleHorarioPushDiario
            horarioPadrao="09:00"
            accent="blue"
            descricaoAtivo="Disparo de alertas de vencimentos (quando houver prazo no dia)"
            onNotificar={(tipo, msg) => mostrar(tipo, msg)}
          />
        </div>

        {/* ── Exportar & Backup do Acervo ── */}
        <div className="card space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-brand-dark-5">
            <Download className="text-brand-green" size={18} />
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">Exportar & Backup do Acervo</h2>
          </div>
          <p className="text-xs text-gray-400 leading-relaxed">
            Faça o download imediato das informações do seu acervo para arquivamento, controle ou impressão.
          </p>
          
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button 
              onClick={handleExportarPdf}
              disabled={exportando}
              className="btn-primary justify-center py-3 text-xs"
            >
              Exportar em PDF (Imprimir)
            </button>
            <button 
              onClick={handleExportarExcel}
              disabled={exportando}
              className="btn-primary justify-center py-3 text-xs bg-brand-green/20 hover:bg-brand-green/30 border-brand-green/30 text-brand-green"
            >
              Exportar em Excel
            </button>
            <button 
              onClick={handleExportarAcervo}
              disabled={exportando}
              className="btn-ghost justify-center py-3 text-xs border-brand-dark-5 text-gray-400 hover:text-white"
            >
              Backup Digital (JSON)
            </button>
          </div>
        </div>

        {/* ── Despachantes Autorizados (Apenas CAC) ── */}
        <div className="card space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-brand-dark-5">
            <Link2 className="text-brand-blue-light" size={18} />
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">Despachantes Autorizados</h2>
          </div>
          <p className="text-xs text-gray-400 leading-relaxed">
            Profissionais autorizados por você a visualizar os dados do seu acervo para gestão de documentos e controle de vencimentos.
          </p>

          {carregandoVinculos ? (
            <div className="flex justify-center py-4">
              <div className="w-5 h-5 border-2 border-brand-blue border-t-transparent rounded-full animate-spin" />
            </div>
          ) : vinculosCac.length === 0 ? (
            <div className="bg-brand-dark-4 border border-brand-dark-5 rounded-xl p-4 text-center">
              <p className="text-xs text-gray-500">Nenhum despachante autorizado no momento.</p>
              <p className="text-[10px] text-gray-600 mt-1">
                Quando um despachante solicitar acesso usando seu CPF, um aviso aparecerá na parte superior da sua tela para você autorizar.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {vinculosCac.map(v => (
                <div key={v.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-brand-dark-4 border border-brand-dark-5 rounded-xl p-4">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">{v.despachante_nome}</p>
                    <p className="text-[10px] text-gray-500">Autorizado em {formatarData(v.respondido_em || v.solicitado_em)}</p>
                  </div>
                  <div className="flex items-center gap-4 shrink-0 justify-between sm:justify-end">
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <input 
                        type="checkbox" 
                        checked={!!v.permite_edicao} 
                        onChange={(e) => handleTogglePermissaoEdicao(v.id, e.target.checked)}
                        className="rounded border-brand-dark-5 text-brand-blue bg-brand-dark-3 focus:ring-0 w-3.5 h-3.5"
                      />
                      <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Permitir Edição</span>
                    </label>
                    <button
                      onClick={() => handleRevogarVinculoCac(v.id, v.despachante_nome)}
                      className="btn-ghost py-1 px-2.5 text-[10px] border border-red-500/20 hover:border-red-500/40 text-red-400 font-bold hover:bg-red-500/10 flex items-center gap-1"
                    >
                      <Unlink size={10} /> Revogar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── Perfil da Conta ── */}
        <div className="card space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-brand-dark-5">
            <User className="text-gray-400" size={18} />
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">Perfil da Conta</h2>
          </div>
          {usuario && (
            <div className="flex items-center gap-3">
              <img src={usuario.fotoPerfil} alt={usuario.nome} className="w-12 h-12 rounded-full border border-brand-blue/30" />
              <div className="flex-1 overflow-hidden">
                <p className="font-semibold text-white truncate">{usuario.nome}</p>
                <p className="text-xs text-gray-400 truncate">{usuario.email}</p>
                <span className="text-[10px] text-brand-blue-light bg-brand-blue/10 px-2 py-0.5 rounded border border-brand-blue/20 font-bold uppercase tracking-wider inline-block mt-1">
                  Perfil Individual CAC
                </span>
              </div>
              
              <button onClick={logout} className="btn-danger btn-sm">
                Sair da Conta
              </button>
            </div>
          )}
        </div>

        <div className="text-center text-[10px] text-gray-600 uppercase tracking-widest pt-4">
          Portal G CAC Atirador v3.0
        </div>
        <Notificacao {...notif} onFechar={fechar} />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6 animate-fade-in">
      <h1 className="text-2xl font-bold text-white">Configurações e Serviços</h1>

      {/* ── Dados da Empresa & Clube Parceiro ── */}
      {usuario?.role === 'admin' && usuario?.tipoConta === 'empresa' && (
        <div className="card space-y-4">
          <div 
            className="flex items-center justify-between cursor-pointer group"
            onClick={() => setEmpresaExpandido(!empresaExpandido)}
          >
            <div className="flex items-center gap-2">
              <div className={`p-1.5 rounded-lg transition-colors ${empresaExpandido ? 'bg-brand-blue/20 text-brand-blue-light' : 'bg-brand-dark-4 text-gray-500 group-hover:text-white'}`}>
                <Landmark size={16} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white tracking-wider">
                  Dados da Empresa & Clube Parceiro
                </h2>
                {!empresaExpandido && (
                  <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">
                    Razão Social, Contato, Endereço e Clube Parceiro Padrão • Clique para editar
                  </p>
                )}
              </div>
            </div>
            <div className={`text-gray-500 transition-transform duration-300 ${empresaExpandido ? 'rotate-180' : ''}`}>
              <ChevronDown size={20} />
            </div>
          </div>

          {empresaExpandido && (
            <div className="animate-slide-down space-y-4 pt-3 border-t border-brand-dark-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="label">Razão Social / Nome Fantasia</label>
                  <input 
                    type="text" 
                    className="input" 
                    value={formEmpresa.razaoSocial} 
                    onChange={e => setFormEmpresa({...formEmpresa, razaoSocial: e.target.value})} 
                    placeholder="Ex: GCAC Despachante Bélico"
                  />
                </div>
                <div className="space-y-1">
                  <label className="label">CNPJ</label>
                  <input 
                    type="text" 
                    className="input" 
                    value={formEmpresa.cnpj} 
                    onChange={e => setFormEmpresa({...formEmpresa, cnpj: e.target.value})} 
                    placeholder="00.000.000/0000-00"
                  />
                </div>
                <div className="space-y-1">
                  <label className="label">Nome do Responsável</label>
                  <input 
                    type="text" 
                    className="input" 
                    value={formEmpresa.responsavel} 
                    onChange={e => setFormEmpresa({...formEmpresa, responsavel: e.target.value})} 
                    placeholder="Ex: Guilherme Gomes"
                  />
                </div>
                <div className="space-y-1">
                  <label className="label">Telefone / Whatsapp</label>
                  <input 
                    type="text" 
                    className="input" 
                    value={formEmpresa.telefone} 
                    onChange={e => setFormEmpresa({...formEmpresa, telefone: e.target.value})} 
                    placeholder="(64) 9.9995-9865"
                  />
                </div>
                <div className="col-span-1 sm:col-span-2 space-y-1">
                  <label className="label">Endereço Comercial</label>
                  <input 
                    type="text" 
                    className="input" 
                    value={formEmpresa.endereco} 
                    onChange={e => setFormEmpresa({...formEmpresa, endereco: e.target.value})} 
                    placeholder="Endereço exato impresso no cabeçalho dos PDFs"
                  />
                </div>
                <div className="col-span-1 sm:col-span-2 space-y-1 border-t border-brand-dark-5 pt-3">
                  <label className="label text-brand-blue-light font-bold">Clube de Tiro Parceiro Padrão</label>
                  <input 
                    type="text" 
                    className="input uppercase font-bold text-white bg-brand-dark-3" 
                    value={formEmpresa.clubeParceiro} 
                    onChange={e => setFormEmpresa({...formEmpresa, clubeParceiro: e.target.value})} 
                    placeholder="Ex: CLUBE DE TIRO E CAÇA PRÓ TIRO"
                  />
                  <p className="text-[10px] text-gray-500 italic mt-1">
                    Este clube será o selecionado por padrão quando você marcar o switch "Filiado" nas Ordens de Serviço, Orçamentos e Clientes. Ele também aparecerá no cabeçalho das impressões em PDF.
                  </p>
                </div>


                <div className="col-span-1 sm:col-span-2 space-y-2 border-t border-brand-dark-5 pt-3">
                  <label className="label text-brand-blue-light font-bold">Logotipo Personalizado da Empresa</label>
                  <div className="flex flex-col sm:flex-row items-center gap-4 bg-brand-dark-3/55 p-3 rounded-lg border border-brand-dark-5">
                    <div className="w-24 h-24 rounded-lg bg-brand-dark-4 border border-brand-dark-5 flex items-center justify-center overflow-hidden relative group">
                      {formEmpresa.logoUrl ? (
                        <>
                          <img src={formEmpresa.logoUrl} alt="Logo" className="w-full h-full object-contain p-1" />
                          <button
                            type="button"
                            onClick={() => {
                              setFormEmpresa(prev => ({ ...prev, logoUrl: '' }));
                              mostrar('info', 'Logotipo removido da pré-visualização. Clique em "Salvar Alterações" para confirmar.');
                            }}
                            className="absolute inset-0 bg-red-600/80 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-white text-[10px] font-bold"
                            title="Remover Logotipo"
                          >
                            Remover
                          </button>
                        </>
                      ) : (
                        <div className="text-gray-600 flex flex-col items-center justify-center gap-1">
                          <Landmark size={24} />
                          <span className="text-[8px] uppercase font-bold tracking-wider">Sem Logo</span>
                        </div>
                      )}
                    </div>
                    <div className="flex-1 space-y-2 w-full">
                      <input
                        ref={fileInputLogoRef}
                        type="file"
                        accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml,image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setProcessandoLogo(true);
                          try {
                            const compressedBase64 = await compressImage(file, 350, 350, 0.85);
                            setFormEmpresa(prev => ({ ...prev, logoUrl: compressedBase64 }));
                            mostrar('sucesso', 'Logotipo carregado na pré-visualização! Clique em "Salvar Alterações" para salvar.');
                          } catch (err: any) {
                            console.error('Erro ao comprimir imagem, tentando base64 direto:', err);
                            try {
                              const rawBase64 = await fileToBase64(file);
                              setFormEmpresa(prev => ({ ...prev, logoUrl: rawBase64 }));
                              mostrar('sucesso', 'Logotipo carregado na pré-visualização! Clique em "Salvar Alterações" para salvar.');
                            } catch (fallbackErr) {
                              console.error('Falha ao processar arquivo:', fallbackErr);
                              mostrar('erro', 'Falha ao processar imagem selecionada.');
                            }
                          } finally {
                            setProcessandoLogo(false);
                            if (e.target) e.target.value = '';
                          }
                        }}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => fileInputLogoRef.current?.click()}
                          disabled={processandoLogo}
                          className="btn-secondary py-2 px-3 cursor-pointer inline-flex items-center gap-2 text-xs w-full sm:w-auto justify-center bg-brand-dark-4 hover:bg-brand-dark-5 border border-brand-dark-5 text-white rounded disabled:opacity-50"
                        >
                          {processandoLogo ? <Loader2 size={14} className="animate-spin text-brand-blue" /> : <Upload size={14} />}
                          {processandoLogo ? 'Processando imagem...' : 'Escolher Logotipo'}
                        </button>
                        {formEmpresa.logoUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setFormEmpresa(prev => ({ ...prev, logoUrl: '' }));
                              mostrar('info', 'Logotipo removido. Clique em "Salvar Alterações" para confirmar.');
                            }}
                            className="py-2 px-3 inline-flex items-center gap-1.5 text-xs text-red-400 hover:text-red-300 hover:bg-red-500/10 border border-red-500/20 rounded transition-colors"
                          >
                            <Trash2 size={13} />
                            Remover Logotipo
                          </button>
                        )}
                      </div>
                      <p className="text-[10px] text-gray-500 leading-normal">
                        PNG, JPG ou WEBP. Dimensão máxima recomendada de 350x350px. Imagens grandes serão redimensionadas e comprimidas localmente de forma automática.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button 
                  onClick={() => setEmpresaExpandido(false)} 
                  className="btn-ghost flex-1 py-2.5"
                  disabled={salvandoEmpresa}
                >
                  Cancelar
                </button>
                <button 
                  onClick={handleSalvarEmpresa} 
                  className="btn-primary flex-1 py-2.5 flex items-center justify-center gap-2"
                  disabled={salvandoEmpresa || !formEmpresa.razaoSocial.trim() || !formEmpresa.clubeParceiro.trim()}
                >
                  {salvandoEmpresa && <Loader2 size={16} className="animate-spin text-white" />}
                  {salvandoEmpresa ? 'Salvando...' : 'Salvar Alterações'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Ordem das Opções do Menu Lateral ── */}
      <GerenciadorOrdemMenu usuario={usuario} temAcessoRecurso={temAcessoRecurso} onNotificar={mostrar} />

      {/* ── Alertas de Vencimento (empresa/colaborador) ── */}
      {temAcessoRecurso('config_alertas_vencimento') && (
        <div className="card space-y-4">
          <div
            className="flex items-center justify-between cursor-pointer group"
            onClick={() => setAlertasExpandido(!alertasExpandido)}
          >
            <div className="flex items-center gap-2">
              <div className={`p-1.5 rounded-lg transition-colors ${alertasExpandido ? 'bg-yellow-500/20 text-yellow-400' : 'bg-brand-dark-4 text-gray-500 group-hover:text-white'}`}>
                <ShieldAlert size={16} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white tracking-wider">
                  Alertas de Prazos de Vencimento
                </h2>
                {!alertasExpandido && (
                  <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">
                    Configure antecedência dos alertas de CR, CRAF, GT e Manejo • Clique para editar
                  </p>
                )}
              </div>
            </div>
            <div className={`text-gray-500 transition-transform duration-300 ${alertasExpandido ? 'rotate-180' : ''}`}>
              <ChevronDown size={20} />
            </div>
          </div>

          {alertasExpandido && (
            <div className="animate-slide-down space-y-4 pt-3 border-t border-brand-dark-5">
              <p className="text-[10px] text-gray-400 leading-relaxed">
                Defina com quantos dias de antecedência o sistema deve alertar sobre o vencimento de cada documento.
                Estas configurações são <strong className="text-white">pessoais</strong> e ficam salvas neste dispositivo.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* CR */}
                <div className="bg-brand-dark-4 border border-brand-dark-5 rounded-xl p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <Shield size={14} className="text-brand-blue-light" />
                    <span className="text-xs font-bold text-white uppercase tracking-wider">CR / CRAF</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number" min={1} max={60}
                      value={alertaCr}
                      onChange={e => {
                        let val = e.target.value;
                        if (val !== '') {
                          const num = parseInt(val, 10);
                          if (num < 1) val = '1';
                          if (num > 60) val = '60';
                        }
                        setAlertaCr(val);
                      }}
                      className="input text-center font-bold w-20 text-sm"
                    />
                    <span className="text-xs text-gray-400">dias antes (1 a 60)</span>
                    <button
                      onClick={() => salvarAlertaEmpresa('config_alerta_cr', alertaCr)}
                      className="btn-primary btn-sm ml-auto px-3"
                    >Salvar</button>
                  </div>
                  <p className="text-[9px] text-gray-500 font-bold uppercase leading-tight">
                    Defina de 1 a 60 dias de antecedência para o alerta.
                  </p>
                </div>
                {/* CRAF */}
                <div className="bg-brand-dark-4 border border-brand-dark-5 rounded-xl p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <Target size={14} className="text-brand-blue-light" />
                    <span className="text-xs font-bold text-white uppercase tracking-wider">Renovação CRAF</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number" min={1} max={60}
                      value={alertaCraf}
                      onChange={e => {
                        let val = e.target.value;
                        if (val !== '') {
                          const num = parseInt(val, 10);
                          if (num < 1) val = '1';
                          if (num > 60) val = '60';
                        }
                        setAlertaCraf(val);
                      }}
                      className="input text-center font-bold w-20 text-sm"
                    />
                    <span className="text-xs text-gray-400">dias antes (1 a 60)</span>
                    <button
                      onClick={() => salvarAlertaEmpresa('config_alerta_craf', alertaCraf)}
                      className="btn-primary btn-sm ml-auto px-3"
                    >Salvar</button>
                  </div>
                  <p className="text-[9px] text-gray-500 font-bold uppercase leading-tight">
                    Defina de 1 a 60 dias de antecedência para o alerta.
                  </p>
                </div>
                {/* GT */}
                <div className="bg-brand-dark-4 border border-brand-dark-5 rounded-xl p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <MapPin size={14} className="text-yellow-400" />
                    <span className="text-xs font-bold text-white uppercase tracking-wider">Guia de Tráfego (GT)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number" min={1} max={60}
                      value={alertaGt}
                      onChange={e => {
                        let val = e.target.value;
                        if (val !== '') {
                          const num = parseInt(val, 10);
                          if (num < 1) val = '1';
                          if (num > 60) val = '60';
                        }
                        setAlertaGt(val);
                      }}
                      className="input text-center font-bold w-20 text-sm"
                    />
                    <span className="text-xs text-gray-400">dias antes (1 a 60)</span>
                    <button
                      onClick={() => salvarAlertaEmpresa('config_alerta_gt', alertaGt)}
                      className="btn-primary btn-sm ml-auto px-3"
                    >Salvar</button>
                  </div>
                  <p className="text-[9px] text-gray-500 font-bold uppercase leading-tight">
                    Defina de 1 a 60 dias de antecedência para o alerta.
                  </p>
                </div>
                {/* Manejo */}
                <div className="bg-brand-dark-4 border border-brand-dark-5 rounded-xl p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <Calendar size={14} className="text-brand-green" />
                    <span className="text-xs font-bold text-white uppercase tracking-wider">Aut. de Manejo</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number" min={1} max={60}
                      value={alertaManejo}
                      onChange={e => {
                        let val = e.target.value;
                        if (val !== '') {
                          const num = parseInt(val, 10);
                          if (num < 1) val = '1';
                          if (num > 60) val = '60';
                        }
                        setAlertaManejo(val);
                      }}
                      className="input text-center font-bold w-20 text-sm"
                    />
                    <span className="text-xs text-gray-400">dias antes (1 a 60)</span>
                    <button
                      onClick={() => salvarAlertaEmpresa('config_alerta_manejo', alertaManejo)}
                      className="btn-primary btn-sm ml-auto px-3"
                    >Salvar</button>
                  </div>
                  <p className="text-[9px] text-gray-500 font-bold uppercase leading-tight">
                    Defina de 1 a 60 dias de antecedência para o alerta.
                  </p>
                </div>
                {/* CR IBAMA */}
                <div className="bg-brand-dark-4 border border-brand-dark-5 rounded-xl p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <Shield size={14} className="text-teal-400" />
                    <span className="text-xs font-bold text-white uppercase tracking-wider">CR IBAMA</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number" min={1} max={60}
                      value={alertaCrIbama}
                      onChange={e => {
                        let val = e.target.value;
                        if (val !== '') {
                          const num = parseInt(val, 10);
                          if (num < 1) val = '1';
                          if (num > 60) val = '60';
                        }
                        setAlertaCrIbama(val);
                      }}
                      className="input text-center font-bold w-20 text-sm"
                    />
                    <span className="text-xs text-gray-400">dias antes (1 a 60)</span>
                    <button
                      onClick={() => salvarAlertaEmpresa('config_alerta_ibama_cr', alertaCrIbama)}
                      className="btn-primary btn-sm ml-auto px-3"
                    >Salvar</button>
                  </div>
                  <p className="text-[9px] text-gray-500 font-bold uppercase leading-tight">
                    Defina de 1 a 60 dias de antecedência para o alerta. (O alerta mudará para 'Renovável' automaticamente após o vencimento).
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Manual de Instruções ── */}
      {temAcessoRecurso('config_manual') && (
      <div className="card space-y-4">
        <div 
          className="flex items-center justify-between cursor-pointer group"
          onClick={() => setManualExpandido(!manualExpandido)}
        >
          <div className="flex items-center gap-2">
            <div className={`p-1.5 rounded-lg transition-colors ${manualExpandido ? 'bg-brand-blue/20 text-brand-blue-light' : 'bg-brand-dark-4 text-gray-500 group-hover:text-white'}`}>
              <HelpCircle size={16} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white tracking-wider">
                Manual de Instruções Update
              </h2>
              {!manualExpandido && (
                <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">
                  Gere um guia em PDF modular para treinamento • Clique para ver opções
                </p>
              )}
            </div>
          </div>
          <div className={`text-gray-500 transition-transform duration-300 ${manualExpandido ? 'rotate-180' : ''}`}>
            <ChevronDown size={20} />
          </div>
        </div>

        {manualExpandido && (
          <div className="animate-slide-down space-y-5 pt-3 border-t border-brand-dark-5">
            <div className="flex items-center justify-between gap-4 bg-brand-dark-4 p-3 rounded-lg border border-brand-dark-5">
              <div className="flex flex-col">
                <span className="text-xs font-bold text-white uppercase tracking-wider">Seleção de Módulos</span>
                <span className="text-[10px] text-gray-500">Escolha quais capítulos incluir no seu manual personalizado.</span>
              </div>
              <div className="flex gap-2">
                <button onClick={selecionarTodas} className="text-[10px] font-bold text-brand-blue-light hover:underline">Selecionar Tudo</button>
                <span className="text-gray-700">|</span>
                <button onClick={limparTodas} className="text-[10px] font-bold text-gray-500 hover:text-white transition-colors">Limpar</button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {CONTEUDO_MANUAL.map(secao => {
                const ativa = secoesSelecionadas.includes(secao.id);
                return (
                  <button 
                    key={secao.id}
                    onClick={() => toggleSecao(secao.id)}
                    className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-all ${
                      ativa 
                        ? 'bg-brand-blue/10 border-brand-blue/30 text-white' 
                        : 'bg-brand-dark-4/40 border-brand-dark-5 text-gray-500 grayscale opacity-60 hover:grayscale-0 hover:opacity-100 hover:border-gray-700'
                    }`}
                  >
                    {ativa ? <CheckSquare size={16} className="text-brand-blue-light" /> : <Square size={16} />}
                    <div className="flex flex-col overflow-hidden">
                      <span className="text-xs font-bold truncate">{secao.titulo.replace(/^\d+\.\s*/, '')}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              onClick={handleGerarManual}
              disabled={gerandoManual}
              className="btn-primary w-full py-3.5 shadow-lg shadow-brand-blue/20"
            >
              <DownloadCloud size={18} className={gerandoManual ? 'animate-bounce' : ''} />
              {gerandoManual ? 'Gerando PDF...' : 'Gerar Manual Personalizado'}
            </button>
          </div>
        )}
      </div>
      )}

      {/* ── Equipe & Colaboradores do Escritório (Apenas Admin) ── */}
      {usuario?.role === 'admin' && (
        <div className="card space-y-4">
          <div 
            className="flex items-center justify-between cursor-pointer group"
            onClick={() => setUsuariosExpandido(!usuariosExpandido)}
          >
            <div className="flex items-center gap-2">
              <div className={`p-1.5 rounded-lg transition-colors ${usuariosExpandido ? 'bg-brand-blue/20 text-brand-blue-light' : 'bg-brand-dark-4 text-gray-500 group-hover:text-white'}`}>
                <ShieldCheck size={16} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white tracking-wider">
                  Equipe & Colaboradores do Escritório
                </h2>
                {!usuariosExpandido && (
                  <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">
                    Gerencie os colaboradores autorizados e seus acessos no seu escritório central • Clique para expandir
                  </p>
                )}
              </div>
            </div>
            <div className={`text-gray-500 transition-transform duration-300 ${usuariosExpandido ? 'rotate-180' : ''}`}>
              <ChevronDown size={20} />
            </div>
          </div>
          {usuariosExpandido && (
            <div className="animate-slide-down pt-2 border-t border-brand-dark-5">
              <GestaoUsuarios modo="escritorio" />
            </div>
          )}
        </div>
      )}

      {/* ── Gerenciador de Serviços ── */}
      {(usuario?.role === 'admin' || temAcessoRecurso('config_servicos')) && (
      <div className="card space-y-4">
        <div 
          className="flex items-center justify-between cursor-pointer group"
          onClick={() => setServicosExpandido(!servicosExpandido)}
        >
          <div className="flex items-center gap-2">
            <div className={`p-1.5 rounded-lg transition-colors ${servicosExpandido ? 'bg-brand-blue/20 text-brand-blue-light' : 'bg-brand-dark-4 text-gray-500 group-hover:text-white'}`}>
              <Settings2 size={16} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white tracking-wider flex items-center gap-2">
                Gerenciar Serviços e Taxas
              </h2>
              {!servicosExpandido && (
                <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">
                  {servicos.length} serviços cadastrados • Clique para gerenciar
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-3">
            {servicosExpandido && (
              <button 
                onClick={(e) => { e.stopPropagation(); abrirNovoServico(); }} 
                className="btn-primary btn-sm px-3 animate-fade-in"
              >
                <Plus size={14} /> Novo Serviço
              </button>
            )}
            <div className={`text-gray-500 transition-transform duration-300 ${servicosExpandido ? 'rotate-180' : ''}`}>
              <ChevronDown size={20} />
            </div>
          </div>
        </div>

        {servicosExpandido && (
          <div className="animate-slide-down space-y-4 pt-2 border-t border-brand-dark-5">
            {servicos.length > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-brand-dark-4/80 border border-brand-dark-5 rounded-xl p-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white uppercase tracking-wider">
                    Tabela de Preços dos Serviços
                  </p>
                  <p className="text-[11px] text-gray-400">
                    Exibe nome dos serviços, <strong className="text-gray-200">Preço Base</strong>, <strong className="text-brand-green">Desc. (%)</strong>, <strong className="text-brand-blue-light">Filiados</strong> e <strong className="text-yellow-400">Taxa PF</strong>.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleImprimirTabelaPrecos}
                    disabled={gerandoTabelaPrecos !== null}
                    className="btn-ghost btn-sm px-3 border border-brand-dark-5 hover:border-brand-blue/50 hover:text-brand-blue-light disabled:opacity-50"
                  >
                    {gerandoTabelaPrecos === 'imprimir' ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Printer size={14} />
                    )}
                    Imprimir
                  </button>
                  <button
                    type="button"
                    onClick={handleBaixarPdfTabelaPrecos}
                    disabled={gerandoTabelaPrecos !== null}
                    className="btn-sm px-3 rounded-lg bg-brand-green/15 hover:bg-brand-green/25 text-brand-green border border-brand-green/30 font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    {gerandoTabelaPrecos === 'pdf' ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <FileDown size={14} />
                    )}
                    Gerar PDF
                  </button>
                </div>
              </div>
            )}

            {servicos.length > 0 && (
              <div className="bg-brand-dark-4/80 border border-brand-green/25 rounded-xl p-3.5 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                      <Percent size={14} className="text-brand-green" />
                      Desconto Percentual para Filiados (Aplicação em Lote)
                    </p>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                      Defina o percentual padrão (ex: 10% ou 12%) para calcular o <strong className="text-brand-blue-light">Preço Filiado</strong> sobre o Preço Base — ou edite a <strong className="text-brand-green">% individual</strong> direto em cada linha da tabela.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="flex items-center gap-1 bg-brand-dark-3 border border-brand-dark-5 rounded-lg px-2 py-1">
                      <input
                        type="text"
                        value={descontoLotePct}
                        onChange={e => setDescontoLotePct(e.target.value.replace(/[^\d,]/g, ''))}
                        className="w-12 bg-transparent text-white text-xs font-black text-right focus:outline-none"
                        placeholder="10"
                      />
                      <span className="text-xs font-bold text-brand-green">%</span>
                    </div>
                    {['10', '12', '15'].map(p => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setDescontoLotePct(p)}
                        className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                          descontoLotePct.replace(',', '.') === p
                            ? 'bg-brand-green/20 text-brand-green border-brand-green/40'
                            : 'bg-brand-dark-3 text-gray-400 border-brand-dark-5 hover:text-white'
                        }`}
                      >
                        {p}%
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={handleAplicarDescontoEmLote}
                      disabled={aplicandoDescontoLote}
                      className="btn-sm px-3 rounded-lg bg-brand-green text-black hover:bg-brand-green-light font-bold flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {aplicandoDescontoLote ? <Loader2 size={13} className="animate-spin" /> : <Percent size={13} />}
                      Aplicar na Tabela
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-brand-dark-5/80 text-[11px] text-gray-400">
                  <label className="flex items-center gap-1.5 cursor-pointer hover:text-gray-200">
                    <input
                      type="checkbox"
                      checked={pularLaudosNoLote}
                      onChange={e => setPularLaudosNoLote(e.target.checked)}
                      className="checkbox checkbox-xs checkbox-primary"
                    />
                    Não alterar Laudos / exames de terceiros
                  </label>
                  <div className="flex items-center gap-1.5">
                    <span>Arredondamento:</span>
                    <select
                      value={arredondamentoLote}
                      onChange={e => setArredondamentoLote(e.target.value as ModoArredondamentoPreco)}
                      className="bg-brand-dark-3 border border-brand-dark-5 rounded px-2 py-0.5 text-[11px] text-gray-200 font-semibold focus:outline-none"
                    >
                      <option value="exato">Centavos exatos</option>
                      <option value="inteiro">Inteiro (sem centavos)</option>
                      <option value="multiplo5">Múltiplo de R$ 5,00</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {servicos.length === 0 ? (
              <div className="text-center py-8 bg-brand-dark-4 border border-brand-dark-5 rounded-xl">
                <p className="text-sm text-gray-500">Nenhum serviço cadastrado ainda.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-gray-500 text-xs uppercase bg-brand-dark-3/50">
                    <tr>
                      <th className="px-3 py-2 font-bold">Serviço</th>
                      <th className="px-3 py-2 font-bold whitespace-nowrap">Preço Base</th>
                      <th className="px-3 py-2 font-bold text-brand-green whitespace-nowrap">Desc. Filiado (%)</th>
                      <th className="px-3 py-2 font-bold text-brand-blue-light whitespace-nowrap">Preço Filiado</th>
                      <th className="px-3 py-2 font-bold text-yellow-500/80 whitespace-nowrap">Taxa PF</th>
                      <th className="px-3 py-2 font-bold text-brand-blue-light/80 whitespace-nowrap">Lucro Real</th>
                      <th className="px-3 py-2 font-bold text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-dark-5">
                    {servicos.map(s => {
                      const pctAtual = calcularDescontoPercentual(s.valorPadrao, s.valorFiliado);
                      const valorInputPct =
                        descontosInline[s.id] !== undefined
                          ? descontosInline[s.id]
                          : pctAtual > 0
                          ? pctAtual.toString().replace('.', ',')
                          : '0';
                      const pctPreview = Math.max(0, Math.min(100, parseFloat(valorInputPct.replace(',', '.')) || 0));
                      const valorFiliadoExibido =
                        descontosInline[s.id] !== undefined
                          ? calcularValorFiliadoPorPercentual(s.valorPadrao, pctPreview, arredondamentoLote)
                          : (s.valorFiliado && s.valorFiliado > 0 ? s.valorFiliado : s.valorPadrao);
                      const lucroBase = s.valorPadrao - s.taxaPF;
                      const lucroFiliado = valorFiliadoExibido - s.taxaPF;

                      return (
                        <tr key={s.id} className="hover:bg-brand-dark-4 transition-colors">
                          <td className="px-3 py-3 font-medium text-white min-w-[180px] leading-tight py-4">
                            <div className="flex items-center gap-1.5">
                              <span>{s.nome}</span>
                              {s.vinculaArma && (
                                <span className="text-[9px] bg-amber-500/10 text-amber-500 border border-amber-500/20 px-1 py-0.5 rounded font-black uppercase tracking-wider" title="Exige vinculação de arma de fogo">
                                  ⚔️ Arma
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-brand-green font-bold whitespace-nowrap">
                            {formatarMoeda(s.valorPadrao)}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <div className="inline-flex items-center gap-1 bg-brand-dark-3 border border-brand-dark-5 focus-within:border-brand-green rounded-lg px-2 py-1">
                              <input
                                type="text"
                                value={valorInputPct}
                                onChange={e =>
                                  setDescontosInline(prev => ({
                                    ...prev,
                                    [s.id]: e.target.value.replace(/[^\d,]/g, ''),
                                  }))
                                }
                                onBlur={() => handleSalvarDescontoInline(s)}
                                onKeyDown={e => {
                                  if (e.key === 'Enter') {
                                    e.currentTarget.blur();
                                  }
                                }}
                                disabled={salvandoDescontoId === s.id}
                                className="w-11 bg-transparent text-brand-green text-xs font-black text-right focus:outline-none"
                                title="Digite o percentual de desconto para filiados e pressione Enter"
                              />
                              <span className="text-[11px] font-bold text-gray-400">
                                {salvandoDescontoId === s.id ? <Loader2 size={11} className="animate-spin" /> : '%'}
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-brand-blue-light font-bold whitespace-nowrap">
                            {formatarMoeda(valorFiliadoExibido)}
                          </td>
                          <td className="px-3 py-3 text-yellow-400/80 whitespace-nowrap">
                            {formatarMoeda(s.taxaPF)}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <div className="text-brand-blue-light/90 font-semibold leading-tight">
                              {formatarMoeda(lucroBase)}
                            </div>
                            {pctPreview > 0 && (
                              <div className="text-[10px] text-gray-400">
                                Fil.: <span className="text-gray-300 font-semibold">{formatarMoeda(lucroFiliado)}</span>
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3 text-right whitespace-nowrap">
                            <button onClick={() => abrirEditarServico(s)} className="p-1.5 text-gray-400 hover:text-brand-blue-light">
                              <Edit2 size={14} />
                            </button>
                            <button onClick={() => handleExcluirServico(s)} className="p-1.5 text-gray-400 hover:text-red-400">
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            
            <div className="bg-brand-dark-4 rounded-lg p-3 flex gap-2 border border-brand-dark-5">
              <BadgeDollarSign size={16} className="text-brand-green/70 shrink-0 mt-0.5" />
              <p className="text-xs text-gray-400 leading-relaxed">
                Configure o **Valor de Venda** sugerido e a **Taxa PF** interna. O valor da taxa será subtraído do bruto no Painel para mostrar seu **Lucro Real**.
              </p>
            </div>

            {/* Categorias de Serviços */}
            <div className="border-t border-brand-dark-5 pt-6 mt-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider">Categorias de Serviço</h3>
                  <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest mt-0.5">
                    Defina se cada categoria é receita da empresa ou repasse externo/laudo
                  </p>
                </div>
                <button 
                  type="button"
                  onClick={abrirNovaCategoria}
                  className="btn-secondary btn-sm px-3 bg-brand-dark-4 hover:bg-brand-dark-5 border border-brand-dark-5 text-white rounded flex items-center gap-1.5"
                >
                  <Plus size={14} /> Nova Categoria
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-gray-500 text-xs uppercase bg-brand-dark-3/50">
                    <tr>
                      <th className="px-3 py-2 font-bold">Categoria</th>
                      <th className="px-3 py-2 font-bold">Cálculo Financeiro</th>
                      <th className="px-3 py-2 font-bold text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-dark-5">
                    {categorias.map(cat => (
                      <tr key={cat.id} className="hover:bg-brand-dark-4 transition-colors">
                        <td className="px-3 py-3 font-medium text-white py-4 flex items-center gap-2">
                          <span className="font-bold">{cat.nome.toUpperCase()}</span>
                          {(cat.id === 'honorario' || cat.id === 'laudo') && (
                            <span className="text-[8px] bg-brand-dark-5 px-1.5 py-0.5 rounded text-gray-400 font-bold tracking-widest uppercase">Padrão</span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          {cat.calculaComoServico ? (
                            <span className="text-xs font-semibold text-brand-green bg-brand-green/10 border border-brand-green/20 px-2 py-0.5 rounded-full uppercase">
                              Receita / Honorários da Empresa
                            </span>
                          ) : (
                            <span className="text-xs font-semibold text-amber-500 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-full uppercase">
                              Repasse Externo / Laudos
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <button 
                            type="button"
                            onClick={() => abrirEditarCategoria(cat)} 
                            className="p-1.5 text-gray-400 hover:text-brand-blue-light"
                            title="Editar Categoria"
                          >
                            <Edit2 size={14} />
                          </button>
                          {cat.id !== 'honorario' && cat.id !== 'laudo' && (
                            <button 
                              type="button"
                              onClick={() => handleExcluirCategoria(cat)} 
                              className="p-1.5 text-gray-400 hover:text-red-400"
                              title="Excluir Categoria"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
      )}

      {/* ── Notificações Push ── */}
      {temAcessoRecurso('config_notificacoes_push') && (
      <div className="card space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-brand-dark-5">
          <Bell className="text-brand-blue" size={18} />
          <div>
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">Notificações no Celular</h2>
            <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest mt-0.5">
              Alertas de vencimento direto na sua tela
            </p>
          </div>
        </div>

        {/* Status atual */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {pushAtivo ? (
              <div className="w-2.5 h-2.5 rounded-full bg-brand-green animate-pulse" />
            ) : (
              <div className="w-2.5 h-2.5 rounded-full bg-gray-600" />
            )}
            <p className="text-sm font-bold text-white">
              {pushPermissao === 'unsupported'
                ? 'Não suportado neste navegador'
                : pushPermissao === 'denied'
                ? 'Notificações bloqueadas'
                : pushAtivo
                ? 'Notificações ativadas neste dispositivo'
                : 'Notificações desativadas'}
            </p>
          </div>
        </div>

        {/* Aviso de bloqueio */}
        {pushPermissao === 'denied' && (
          <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-3 text-xs text-red-400">
            <strong>Permissão bloqueada.</strong> Vá nas configurações do navegador/celular,
            encontre este site e ative as notificações manualmente. Depois volte aqui e ative.
          </div>
        )}

        {/* Aviso iOS sem instalar */}
        {isIOS() && !pushInstalado && pushPermissao !== 'denied' && (
          <div className="bg-brand-blue/10 border border-brand-blue/20 rounded-xl p-3 space-y-2">
            <p className="text-xs font-bold text-white flex items-center gap-2">
              <Smartphone size={14} className="text-brand-blue" />
              iPhone detectado — instale o app primeiro
            </p>
            <p className="text-xs text-gray-400 leading-relaxed">
              No Safari, toque no ícone <strong className="text-white">Compartilhar ↑</strong> e escolha
              <strong className="text-white"> "Adicionar à Tela de Início"</strong>.
              Depois abra o app pela tela inicial e ative as notificações aqui.
            </p>
          </div>
        )}

        {/* Botões de ação */}
        {pushPermissao !== 'denied' && pushPermissao !== 'unsupported' && (
          <div className="flex flex-wrap gap-2">
            {!pushAtivo ? (
              <button
                onClick={async () => {
                  if (!usuario?.empresaId) return;
                  setPushCarregando(true);
                  const resultado = await ativarNotificacoesPush(usuario.empresaId);
                  if (resultado.sucesso) {
                    setPushAtivo(true);
                    setPushPermissao('granted');
                    await enviarNotificacaoTeste();
                    mostrar('sucesso', 'Notificações ativadas! Você receberá alertas de vencimentos.');
                  } else {
                    mostrar('erro', resultado.erro || 'Erro ao ativar notificações.');
                  }
                  setPushCarregando(false);
                }}
                disabled={pushCarregando || (isIOS() && !pushInstalado)}
                className="btn-primary flex items-center gap-2 text-xs py-2.5"
              >
                {pushCarregando ? <Loader2 size={14} className="animate-spin" /> : <Bell size={14} />}
                {pushCarregando ? 'Ativando...' : 'Ativar Notificações neste Celular'}
              </button>
            ) : (
              <>
                <button
                  onClick={async () => {
                    await enviarNotificacaoTeste();
                    mostrar('sucesso', 'Notificação de teste enviada!');
                  }}
                  className="btn-ghost flex items-center gap-2 text-xs py-2.5 border border-brand-dark-5"
                >
                  <CheckCircle2 size={14} className="text-brand-green" /> Testar Notificação
                </button>
                <button
                  onClick={async () => {
                    if (!usuario?.empresaId) return;
                    setPushCarregando(true);
                    await desativarNotificacoesPush(usuario.empresaId);
                    setPushAtivo(false);
                    mostrar('info', 'Notificações desativadas neste dispositivo.');
                    setPushCarregando(false);
                  }}
                  disabled={pushCarregando}
                  className="btn-ghost flex items-center gap-2 text-xs py-2.5 text-red-400 border border-red-500/20 hover:bg-red-500/10"
                >
                  <BellOff size={14} /> Desativar
                </button>
              </>
            )}
          </div>
        )}

        <ControleHorarioPushDiario
          horarioPadrao="09:00"
          accent="blue"
          descricaoAtivo="Disparo de alertas de vencimentos (quando houver prazo no dia)"
          onNotificar={(tipo, msg) => mostrar(tipo, msg)}
        />
      </div>
      )}

      {/* ── Modelos, Calibres e Fabricantes de Armas ── */}
      {!isCac && (
        <div className="card space-y-4">
          <div 
            className="flex items-center justify-between cursor-pointer group"
            onClick={() => setOpcoesArmasExpandido(!opcoesArmasExpandido)}
          >
            <div className="flex items-center gap-2">
              <div className={`p-1.5 rounded-lg transition-colors ${opcoesArmasExpandido ? 'bg-brand-blue/20 text-brand-blue-light' : 'bg-brand-dark-4 text-gray-500 group-hover:text-white'}`}>
                <Target size={16} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white tracking-wider">
                  Modelos, Calibres e Fabricantes de Armas
                </h2>
                {!opcoesArmasExpandido && (
                  <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest text-left">
                    Gerenciar listas de seleção permitidas para o cadastro de armas
                  </p>
                )}
              </div>
            </div>
            <div className={`text-gray-500 transition-transform duration-300 ${opcoesArmasExpandido ? 'rotate-180' : ''}`}>
              <ChevronDown size={20} />
            </div>
          </div>

          {opcoesArmasExpandido && (
            <div className="animate-slide-down space-y-4 pt-3 border-t border-brand-dark-5">
              {/* Abas */}
              <div className="flex gap-2 border-b border-brand-dark-5 pb-2">
                {(['modelo', 'calibre', 'fabricante', 'clube'] as const).map(tipo => (
                  <button
                    key={tipo}
                    type="button"
                    onClick={() => setTipoOpcaoAtiva(tipo)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all uppercase ${
                      tipoOpcaoAtiva === tipo 
                        ? 'bg-brand-blue text-white shadow-md shadow-brand-blue/20' 
                        : 'bg-brand-dark-4 text-gray-400 hover:text-white'
                    }`}
                  >
                    {tipo === 'modelo' ? 'Modelos' : tipo === 'calibre' ? 'Calibres' : tipo === 'fabricante' ? 'Fabricantes' : 'Clubes de Tiro'}
                  </button>
                ))}
              </div>

              {/* Botão de Adicionar e Filtro por Tipo de Arma (quando na aba Modelos) */}
              <div className="flex flex-wrap justify-between items-center gap-2">
                <p className="text-xs text-gray-400">
                  {tipoOpcaoAtiva === 'modelo'
                    ? 'Cada modelo vinculado ao seu Tipo de Arma aparece automaticamente filtrado ao cadastrar armas no perfil do cliente.'
                    : `Lista de ${tipoOpcaoAtiva === 'calibre' ? 'calibres' : tipoOpcaoAtiva === 'fabricante' ? 'fabricantes' : 'clubes de tiro'} cadastrados.`}
                </p>
                <div className="flex items-center gap-2">
                  {tipoOpcaoAtiva === 'modelo' &&
                    opcoesArmas.some(o => o.tipo === 'modelo' && !o.tipoArma) && (
                      <button
                        type="button"
                        disabled={classificandoModelos}
                        onClick={async () => {
                          setClassificandoModelos(true);
                          try {
                            const res = await classificarModelosAutomaticamente();
                            if (res.identificados > 0) {
                              mostrar('sucesso', `${res.identificados} modelo(s) classificado(s) automaticamente!`);
                            } else {
                              mostrar('aviso', 'Nenhum novo modelo pôde ser identificado automaticamente. Defina o tipo manualmente na coluna ao lado.');
                            }
                          } catch (err: any) {
                            mostrar('erro', err?.message || 'Erro ao classificar modelos.');
                          } finally {
                            setClassificandoModelos(false);
                          }
                        }}
                        className="btn-ghost py-1.5 px-3 text-xs border border-amber-500/30 text-amber-300 hover:bg-amber-500/10 flex items-center gap-1.5 font-bold"
                      >
                        {classificandoModelos && <Loader2 size={13} className="animate-spin" />}
                        Identificar Tipos
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => {
                      const tipoInicial =
                        filtroTipoArmaModelo !== 'TODOS' && filtroTipoArmaModelo !== 'SEM_TIPO'
                          ? filtroTipoArmaModelo
                          : 'PISTOLA';
                      setOpcaoEditando({ tipo: tipoOpcaoAtiva, nome: '', tipoArma: tipoInicial });
                      setTextoNovaOpcao('');
                      setTipoArmaNovaOpcao(tipoInicial);
                      setModalOpcaoAberta(true);
                    }}
                    className="btn-primary py-1.5 px-3 text-xs flex items-center gap-1.5 font-bold"
                  >
                    <Plus size={14} />
                    Cadastrar Novo
                  </button>
                </div>
              </div>

              {tipoOpcaoAtiva === 'modelo' && (() => {
                const todosModelos = opcoesArmas.filter(o => o.tipo === 'modelo');
                const qtdSemTipo = todosModelos.filter(o => !o.tipoArma).length;
                const opcoesFiltro = [
                  { id: 'TODOS', label: `Todos (${todosModelos.length})` },
                  ...TIPOS_ARMA_PADRAO.map(t => ({
                    id: t,
                    label: `${t} (${todosModelos.filter(m => m.tipoArma === t).length})`,
                  })),
                  ...(qtdSemTipo > 0 ? [{ id: 'SEM_TIPO', label: `Sem Tipo (${qtdSemTipo})` }] : []),
                ];
                return (
                  <div className="flex flex-wrap gap-1.5">
                    {opcoesFiltro.map(f => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setFiltroTipoArmaModelo(f.id)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border transition-colors ${
                          filtroTipoArmaModelo === f.id
                            ? f.id === 'SEM_TIPO'
                              ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                              : 'bg-brand-blue/20 text-brand-blue-light border-brand-blue/40'
                            : 'bg-brand-dark-4 text-gray-400 border-brand-dark-5 hover:text-white'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                );
              })()}

              {/* Lista de Itens */}
              <div className="max-h-72 overflow-y-auto overflow-x-auto border border-brand-dark-5 rounded-xl scrollbar-thin scrollbar-thumb-slate-800">
                {(() => {
                  const itensFiltrados = opcoesArmas.filter(o => {
                    if (o.tipo !== tipoOpcaoAtiva) return false;
                    if (tipoOpcaoAtiva !== 'modelo') return true;
                    if (filtroTipoArmaModelo === 'TODOS') return true;
                    if (filtroTipoArmaModelo === 'SEM_TIPO') return !o.tipoArma;
                    return o.tipoArma === filtroTipoArmaModelo;
                  });

                  if (itensFiltrados.length === 0) {
                    return (
                      <div className="p-8 text-center text-xs text-gray-500 font-bold uppercase">
                        Nenhum item cadastrado para este filtro.
                      </div>
                    );
                  }

                  return (
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-brand-dark-3 text-[10px] text-gray-500 font-bold uppercase tracking-wider border-b border-brand-dark-5">
                          <th className="p-3">Nome</th>
                          {tipoOpcaoAtiva === 'modelo' && <th className="p-3">Tipo de Arma</th>}
                          <th className="p-3 text-right">Ações</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-brand-dark-5">
                        {itensFiltrados.map(item => (
                          <tr key={item.id} className="hover:bg-brand-dark-4 transition-colors">
                            <td className="p-3 text-xs text-white font-medium uppercase">{item.nome}</td>
                            {tipoOpcaoAtiva === 'modelo' && (
                              <td className="p-2.5">
                                <select
                                  value={item.tipoArma || ''}
                                  disabled={salvandoTipoModeloId === item.id}
                                  onChange={async e => {
                                    const novoTipo = e.target.value;
                                    setSalvandoTipoModeloId(item.id);
                                    try {
                                      await atualizarOpcaoArma(item.id, item.nome, novoTipo);
                                      mostrar('sucesso', `${item.nome} atualizado para ${novoTipo || 'Sem tipo'}.`);
                                    } catch (err: any) {
                                      mostrar('erro', err?.message || 'Erro ao atualizar tipo do modelo.');
                                    } finally {
                                      setSalvandoTipoModeloId(null);
                                    }
                                  }}
                                  className={`text-[11px] font-bold uppercase rounded-lg px-2.5 py-1 border bg-brand-dark-3 focus:outline-none cursor-pointer transition-colors ${
                                    item.tipoArma === 'PISTOLA'
                                      ? 'text-brand-blue-light border-brand-blue/30'
                                      : item.tipoArma === 'REVÓLVER'
                                      ? 'text-amber-300 border-amber-500/30'
                                      : item.tipoArma === 'CARABINA / FUZIL'
                                      ? 'text-brand-green border-brand-green/30'
                                      : item.tipoArma === 'ESPINGARDA'
                                      ? 'text-purple-300 border-purple-500/30'
                                      : 'text-red-300 border-red-500/40'
                                  }`}
                                >
                                  <option value="" className="bg-brand-dark-3 text-gray-300">
                                    SEM TIPO DEFINIDO...
                                  </option>
                                  {TIPOS_ARMA_PADRAO.map(t => (
                                    <option key={t} value={t} className="bg-brand-dark-3 text-white">
                                      {t}
                                    </option>
                                  ))}
                                </select>
                              </td>
                            )}
                            <td className="p-3 text-right">
                              <div className="flex gap-2 justify-end">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpcaoEditando({ id: item.id, tipo: item.tipo, nome: item.nome, tipoArma: item.tipoArma });
                                    setTextoNovaOpcao(item.nome);
                                    setTipoArmaNovaOpcao(item.tipoArma || 'PISTOLA');
                                    setModalOpcaoAberta(true);
                                  }}
                                  className="text-gray-400 hover:text-brand-blue-light transition-colors"
                                  title="Editar"
                                >
                                  <Edit2 size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (!window.confirm(`Tem certeza que deseja excluir o item "${item.nome}"?`)) return;
                                    try {
                                      await deletarOpcaoArma(item.id);
                                      mostrar('sucesso', 'Item excluído com sucesso!');
                                    } catch (err: any) {
                                      mostrar('erro', 'Erro ao excluir item: ' + err.message);
                                    }
                                  }}
                                  className="text-gray-400 hover:text-red-500 transition-colors"
                                  title="Excluir"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  );
                })()}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Locais e Profissionais de Laudo ── */}
      {!isCac && (
        <div className="card space-y-4">
          <div 
            className="flex items-center justify-between cursor-pointer group"
            onClick={() => setLaudosExpandido(!laudosExpandido)}
          >
            <div className="flex items-center gap-2">
              <div className={`p-1.5 rounded-lg transition-colors ${laudosExpandido ? 'bg-brand-blue/20 text-brand-blue-light' : 'bg-brand-dark-4 text-gray-500 group-hover:text-white'}`}>
                <MapPin size={16} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white tracking-wider">
                  Instrutores, Psicólogos e Locais de Laudo
                </h2>
                {!laudosExpandido && (
                  <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest text-left">
                    Gerenciar profissionais credenciados (tiro/psicologia) e locais de aplicação de laudos
                  </p>
                )}
              </div>
            </div>
            <div className={`text-gray-500 transition-transform duration-300 ${laudosExpandido ? 'rotate-180' : ''}`}>
              <ChevronDown size={20} />
            </div>
          </div>

          {laudosExpandido && (
            <div className="animate-slide-down space-y-4 pt-3 border-t border-brand-dark-5">
              {/* Abas */}
              <div className="flex gap-2 border-b border-brand-dark-5 pb-2">
                <button
                  type="button"
                  onClick={() => setTabLaudosAtiva('profissional')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all uppercase ${
                    tabLaudosAtiva === 'profissional'
                      ? 'bg-brand-blue text-white shadow-md shadow-brand-blue/20'
                      : 'bg-brand-dark-4 text-gray-400 hover:text-white'
                  }`}
                >
                  Profissionais (Instrutores/Psicólogos)
                </button>
                <button
                  type="button"
                  onClick={() => setTabLaudosAtiva('local')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all uppercase ${
                    tabLaudosAtiva === 'local'
                      ? 'bg-brand-blue text-white shadow-md shadow-brand-blue/20'
                      : 'bg-brand-dark-4 text-gray-400 hover:text-white'
                  }`}
                >
                  Locais de Atendimento
                </button>
              </div>

              {tabLaudosAtiva === 'local' ? (
                <>
                  {/* Locais */}
                  <div className="flex justify-between items-center">
                    <p className="text-xs text-gray-400">
                      Locais cadastrados para a realização dos laudos.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setLocalEditando({ nome: '', taxaPistaDia: 0, ativo: true });
                        setModalLocalAberto(true);
                      }}
                      className="btn-primary py-1.5 px-3 text-xs flex items-center gap-1.5 font-bold"
                    >
                      <Plus size={14} />
                      Novo Local
                    </button>
                  </div>

                  <div className="max-h-60 overflow-y-auto overflow-x-auto border border-brand-dark-5 rounded-xl scrollbar-thin scrollbar-thumb-slate-800">
                    {locais.length === 0 ? (
                      <div className="p-8 text-center text-xs text-gray-500 font-bold uppercase">
                        Nenhum local cadastrado.
                      </div>
                    ) : (
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-brand-dark-3 text-[10px] text-gray-500 font-bold uppercase tracking-wider border-b border-brand-dark-5">
                            <th className="p-3">Nome</th>
                            <th className="p-3">Taxa Pista / Dia</th>
                            <th className="p-3">Status</th>
                            <th className="p-3 text-right">Ações</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-brand-dark-5">
                          {locais.map(item => (
                            <tr key={item.id} className="hover:bg-brand-dark-4 transition-colors">
                              <td className="p-3 text-xs text-white font-medium uppercase">{item.nome}</td>
                              <td className="p-3 text-xs font-mono">
                                {(item.taxaPistaDia || 0) > 0 ? (
                                  <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold">
                                    R$ {Number(item.taxaPistaDia).toFixed(2).replace('.', ',')} / dia
                                  </span>
                                ) : (
                                  <span className="text-gray-500">Isento (R$ 0,00)</span>
                                )}
                              </td>
                              <td className="p-3 text-xs">
                                <span className={`px-1.5 py-0.5 rounded text-[8px] font-bold uppercase tracking-wider ${item.ativo ? 'bg-brand-green/10 text-brand-green border border-brand-green/20' : 'bg-red-500/10 text-red-400 border border-red-500/20'}`}>
                                  {item.ativo ? 'Ativo' : 'Inativo'}
                                </span>
                              </td>
                              <td className="p-3 text-right">
                                <div className="flex gap-2 justify-end">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setLocalEditando({ id: item.id, nome: item.nome, taxaPistaDia: Number(item.taxaPistaDia) || 0, ativo: item.ativo });
                                      setModalLocalAberto(true);
                                    }}
                                    className="text-gray-400 hover:text-brand-blue-light transition-colors"
                                    title="Editar"
                                  >
                                    <Edit2 size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      if (!window.confirm(`Tem certeza que deseja excluir o local "${item.nome}"?`)) return;
                                      try {
                                        await deletarLocal(item.id);
                                        mostrar('sucesso', 'Local excluído com sucesso!');
                                      } catch (err: any) {
                                        mostrar('erro', 'Erro ao excluir local: ' + err.message);
                                      }
                                    }}
                                    className="text-gray-400 hover:text-red-500 transition-colors"
                                    title="Excluir"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </>
              ) : (
                <>
                  {/* Profissionais */}
                  <div className="flex justify-between items-center">
                    <p className="text-xs text-gray-400">
                      Instrutores de Tiro e Psicólogos credenciados.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setProfissionalEditando({ nome: '', tipo: 'Tiro', locaisIds: [], valorLaudo: 0, ativo: true });
                        setModalProfissionalAberto(true);
                      }}
                      className="btn-primary py-1.5 px-3 text-xs flex items-center gap-1.5 font-bold"
                    >
                      <Plus size={14} />
                      Novo Profissional
                    </button>
                  </div>

                  <div className="max-h-60 overflow-y-auto overflow-x-auto border border-brand-dark-5 rounded-xl scrollbar-thin scrollbar-thumb-slate-800">
                    {profissionais.length === 0 ? (
                      <div className="p-8 text-center text-xs text-gray-500 font-bold uppercase">
                        Nenhum profissional cadastrado.
                      </div>
                    ) : (
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-brand-dark-3 text-[10px] text-gray-500 font-bold uppercase tracking-wider border-b border-brand-dark-5">
                            <th className="p-3">Nome</th>
                            <th className="p-3">Especialidade</th>
                            <th className="p-3">Valor / Laudo</th>
                            <th className="p-3">Locais Atendidos</th>
                            <th className="p-3">Status</th>
                            <th className="p-3 text-right">Ações</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-brand-dark-5">
                          {profissionais.map(item => {
                            const nomesLocais = item.locaisIds
                              .map(id => locais.find(l => l.id === id)?.nome)
                              .filter(Boolean)
                              .join(', ');

                            return (
                              <tr key={item.id} className="hover:bg-brand-dark-4 transition-colors">
                                <td className="p-3 text-xs text-white font-medium uppercase">{item.nome}</td>
                                <td className="p-3 text-xs text-white uppercase font-semibold">
                                  <span className={`px-1.5 py-0.5 rounded text-[8px] font-bold ${item.tipo === 'Psicológico' ? 'bg-purple-500/20 text-purple-400' : 'bg-orange-500/20 text-orange-400'}`}>
                                    {item.tipo === 'Psicológico' ? 'Psicologia' : 'Armamento/Tiro'}
                                  </span>
                                </td>
                                <td className="p-3 text-xs font-mono">
                                  {(item.valorLaudo || 0) > 0 ? (
                                    <span className="text-emerald-400 font-bold">
                                      R$ {Number(item.valorLaudo).toFixed(2).replace('.', ',')}
                                    </span>
                                  ) : (
                                    <span className="text-gray-500 italic">A definir</span>
                                  )}
                                </td>
                                <td className="p-3 text-xs text-gray-400 max-w-[200px] truncate uppercase font-medium" title={nomesLocais}>
                                  {nomesLocais || <span className="italic text-gray-600">Nenhum vinculado</span>}
                                </td>
                                <td className="p-3 text-xs">
                                  <span className={`px-1.5 py-0.5 rounded text-[8px] font-bold uppercase tracking-wider ${item.ativo ? 'bg-brand-green/10 text-brand-green border border-brand-green/20' : 'bg-red-500/10 text-red-400 border border-red-500/20'}`}>
                                    {item.ativo ? 'Ativo' : 'Inativo'}
                                  </span>
                                </td>
                                <td className="p-3 text-right">
                                  <div className="flex gap-2 justify-end">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setProfissionalEditando({
                                          id: item.id,
                                          nome: item.nome,
                                          tipo: item.tipo,
                                          locaisIds: item.locaisIds,
                                          valorLaudo: Number(item.valorLaudo) || 0,
                                          ativo: item.ativo
                                        });
                                        setModalProfissionalAberto(true);
                                      }}
                                      className="text-gray-400 hover:text-brand-blue-light transition-colors"
                                      title="Editar"
                                    >
                                      <Edit2 size={14} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        if (!window.confirm(`Tem certeza que deseja excluir o profissional "${item.nome}"?`)) return;
                                        try {
                                          await deletarProfissional(item.id);
                                          mostrar('sucesso', 'Profissional excluído com sucesso!');
                                        } catch (err: any) {
                                          mostrar('erro', 'Erro ao excluir profissional: ' + err.message);
                                        }
                                      }}
                                      className="text-gray-400 hover:text-red-500 transition-colors"
                                      title="Excluir"
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── Otimização de Armazenamento (Banco -> Storage) ── */}
      {!isCac && (
        <div className="card space-y-4 mb-5">
          <div 
            className="flex items-center justify-between cursor-pointer group"
            onClick={() => setOtimizacaoExpandido(!otimizacaoExpandido)}
          >
            <div className="flex items-center gap-2">
              <div className={`p-1.5 rounded-lg transition-colors ${otimizacaoExpandido ? 'bg-brand-blue/20 text-brand-blue-light' : 'bg-brand-dark-4 text-gray-500 group-hover:text-white'}`}>
                <Database className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white tracking-wider">
                  Otimização de Banco de Dados (Storage)
                </h2>
                {!otimizacaoExpandido && (
                  <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">
                    Migre documentos antigos do banco de dados para o Storage para acelerar o sistema
                  </p>
                )}
              </div>
            </div>
            <div className={`text-gray-500 transition-transform duration-300 ${otimizacaoExpandido ? 'rotate-180' : ''}`}>
              <ChevronDown size={20} />
            </div>
          </div>

          {otimizacaoExpandido && (
            <div className="animate-slide-down space-y-4 pt-3 border-t border-brand-dark-5">
              <p className="text-xs text-gray-400 leading-relaxed">
                Transfere arquivos pesados salvos antigamente no banco de dados para a nuvem do Supabase Storage. Isso reduzirá drasticamente o consumo de banda e tornará o carregamento de "Meus Clientes" instantâneo.
              </p>
              
              {progressoMigracao && (
                <div className="bg-brand-dark-4 p-3 rounded-lg border border-brand-dark-5 font-mono text-[10px] text-brand-blue-light whitespace-pre-wrap">
                  {progressoMigracao}
                </div>
              )}

              <button
                onClick={handleMigrarArquivosParaStorage}
                disabled={migrando}
                className="btn-primary w-full py-2.5 flex items-center justify-center gap-2"
              >
                {migrando ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
                {migrando ? 'Migrando Arquivos...' : 'Iniciar Otimização'}
              </button>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        {/* ── Conta Google ── */}
        <div className="card space-y-4 h-fit">
          <h2 className="text-sm font-bold text-gray-400 uppercase tracking-wider flex items-center gap-2">
            <User size={14} />
            Conta Google
          </h2>

          {usuario ? (
            <div className="flex items-center gap-3">
              <img src={usuario.fotoPerfil} alt={usuario.nome} className="w-10 h-10 rounded-full border border-brand-blue/30" />
              <div className="flex-1 overflow-hidden">
                <p className="font-semibold text-white truncate">{usuario.nome}</p>
                <p className="text-xs text-gray-400 truncate">{usuario.email}</p>
              </div>
            </div>
          ) : (
            <p className="text-gray-400 text-sm">Nenhuma conta conectada</p>
          )}

          <div className={`flex items-center gap-2 text-[10px] px-2 py-1.5 rounded-lg ${
            online ? 'bg-brand-green/10 text-brand-green border border-brand-green/20'
                   : 'bg-red-500/10 text-red-400 border border-red-500/20'
          }`}>
            {online ? <Wifi size={10} /> : <WifiOff size={10} />}
            {online ? 'Online' : 'Offline'}
          </div>

          {usuario && (
            <button onClick={logout} className="btn-danger btn-sm w-full justify-center">
              <LogOut size={14} /> Sair
            </button>
          )}
        </div>

        {/* ── Sincronização ── */}
        <div className="card space-y-4">
          <h2 className="text-sm font-bold text-gray-400 uppercase tracking-wider flex items-center gap-2">
            <Cloud size={14} />
            Backup Drive
          </h2>

          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="bg-brand-dark-4 rounded-lg p-2.5">
              <p className="text-xl font-black text-white">{ordens.length}</p>
              <p className="text-[10px] text-gray-500 mt-1 uppercase">Total OS</p>
            </div>
            <div className="bg-brand-dark-4 rounded-lg p-2.5">
              <p className="text-xl font-black text-yellow-400">{itensFila}</p>
              <p className="text-[10px] text-gray-500 mt-1 uppercase">Pendentes</p>
            </div>
          </div>

          <button
            onClick={handleSincronizarTudo}
            disabled={sincronizando || !online || !usuario || itensFila === 0}
            className="btn-primary w-full justify-center btn-sm"
          >
            <RefreshCw size={14} className={sincronizando ? 'animate-spin' : ''} />
            {sincronizando ? 'Sincronizando...' : 'Fazer Backup'}
          </button>

          <p className="text-[10px] text-gray-600 flex items-start gap-1.5">
            <ShieldCheck size={10} className="text-brand-green shrink-0 mt-0.5" />
            Backup automático ativo via GCAC_OS_Sync/
          </p>
        </div>
      </div>

      <div className="text-center text-[10px] text-gray-600 pb-2 uppercase tracking-widest">
        v3.0 — Gestão Financeira Completa
      </div>

      <ModalServico 
        aberto={modalAberto} 
        fechar={() => setModalAberto(false)} 
        servicoParaEditar={servicoEditando} 
      />
      <ModalCategoria
        aberto={modalCategoriaAberto}
        fechar={() => setModalCategoriaAberto(false)}
        categoriaParaEditar={categoriaEditando}
        onSalvar={handleSalvarCategoria}
      />

      {/* Modal para Adicionar/Editar Opção de Arma */}
      {modalOpcaoAberta && opcaoEditando && (
        <div className="fixed inset-0 z-[115] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setModalOpcaoAberta(false)} />
          <div className="card w-full max-w-md shadow-2xl relative z-10 animate-scale-up border border-brand-dark-5 bg-brand-dark-2">
            <button 
              onClick={() => setModalOpcaoAberta(false)} 
              className="absolute top-4 right-4 text-gray-400 hover:text-white"
            >
              <Plus size={20} className="rotate-45" />
            </button>

            <h2 className="text-xl font-bold text-white mb-6">
              {opcaoEditando.id ? 'Editar Item' : 'Novo Item'} ({
                opcaoEditando.tipo === 'modelo' ? 'Modelo' 
                : opcaoEditando.tipo === 'calibre' ? 'Calibre' 
                : opcaoEditando.tipo === 'fabricante' ? 'Fabricante' 
                : 'Clube de Tiro'
              })
            </h2>

            <form 
              onSubmit={async (e) => {
                e.preventDefault();
                if (!textoNovaOpcao.trim()) return;
                try {
                  const tipoArmaSalvar = opcaoEditando.tipo === 'modelo' ? tipoArmaNovaOpcao : undefined;
                  if (opcaoEditando.id) {
                    await atualizarOpcaoArma(opcaoEditando.id, textoNovaOpcao.trim(), tipoArmaSalvar);
                    mostrar('sucesso', 'Item atualizado com sucesso!');
                  } else {
                    await criarOpcaoArma(opcaoEditando.tipo, textoNovaOpcao.trim(), tipoArmaSalvar);
                    mostrar('sucesso', 'Item cadastrado com sucesso!');
                  }
                  setModalOpcaoAberta(false);
                } catch (err: any) {
                  mostrar('erro', err.message || 'Erro ao salvar item.');
                }
              }} 
              className="space-y-4"
            >
              <div>
                <label className="label">Nome / Descrição</label>
                <input 
                  type="text" 
                  className="input uppercase font-bold" 
                  placeholder={
                    opcaoEditando.tipo === 'modelo' ? 'Ex: G2C, PUMA, RT 85, PUMP MILITARY' 
                    : opcaoEditando.tipo === 'calibre' ? 'Ex: 9MM, .38 SPL' 
                    : opcaoEditando.tipo === 'fabricante' ? 'Ex: TAURUS, CBC'
                    : 'Ex: CLUBE DE TIRO E CAÇA PRÓ TIRO'
                  }
                  value={textoNovaOpcao}
                  onChange={e => {
                    const val = e.target.value;
                    setTextoNovaOpcao(val);
                    if (opcaoEditando.tipo === 'modelo' && !opcaoEditando.id) {
                      const sugerido = inferirTipoArmaPorModelo(val);
                      if (sugerido) setTipoArmaNovaOpcao(sugerido);
                    }
                  }}
                  required
                  autoFocus
                />
              </div>

              {opcaoEditando.tipo === 'modelo' && (
                <div>
                  <label className="label">Tipo de Arma</label>
                  <div className="grid grid-cols-2 gap-2">
                    {TIPOS_ARMA_PADRAO.map(t => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTipoArmaNovaOpcao(t)}
                        className={`px-3 py-2 rounded-lg text-xs font-bold uppercase border transition-all text-center ${
                          tipoArmaNovaOpcao === t
                            ? 'bg-brand-blue/20 text-white border-brand-blue shadow-sm shadow-brand-blue/20'
                            : 'bg-brand-dark-3 text-gray-400 border-brand-dark-5 hover:text-white'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-gray-400 mt-1.5">
                    Este modelo aparecerá somente quando você selecionar <strong className="text-white">{tipoArmaNovaOpcao}</strong> no cadastro de armas do cliente.
                  </p>
                </div>
              )}

              <div className="flex gap-3 pt-4">
                <button 
                  type="button" 
                  onClick={() => setModalOpcaoAberta(false)} 
                  className="btn-ghost flex-1"
                >
                  Cancelar
                </button>
                <button 
                  type="submit" 
                  className="btn-primary flex-1 font-bold"
                >
                  Salvar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal para Adicionar/Editar Local */}
      {modalLocalAberto && localEditando && (
        <div className="fixed inset-0 z-[115] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setModalLocalAberto(false)} />
          <div className="card w-full max-w-md shadow-2xl relative z-10 animate-scale-up border border-brand-dark-5 bg-brand-dark-2">
            <button 
              onClick={() => setModalLocalAberto(false)} 
              className="absolute top-4 right-4 text-gray-400 hover:text-white"
            >
              <Plus size={20} className="rotate-45" />
            </button>

            <h2 className="text-xl font-bold text-white mb-6">
              {localEditando.id ? 'Editar Local' : 'Novo Local'}
            </h2>

            <form 
              onSubmit={async (e) => {
                e.preventDefault();
                if (!localEditando.nome.trim()) return;
                try {
                  if (localEditando.id) {
                    await atualizarLocal(localEditando.id, {
                      nome: localEditando.nome.trim(),
                      taxaPistaDia: Number(localEditando.taxaPistaDia) || 0,
                      ativo: localEditando.ativo
                    });
                    mostrar('sucesso', 'Local atualizado com sucesso!');
                  } else {
                    await criarLocal({
                      nome: localEditando.nome.trim(),
                      taxaPistaDia: Number(localEditando.taxaPistaDia) || 0,
                      ativo: localEditando.ativo
                    });
                    mostrar('sucesso', 'Local cadastrado com sucesso!');
                  }
                  setModalLocalAberto(false);
                } catch (err: any) {
                  mostrar('erro', err.message || 'Erro ao salvar local.');
                }
              }} 
              className="space-y-4"
            >
              <div>
                <label className="label">Nome do Local</label>
                <input 
                  type="text" 
                  className="input uppercase font-bold" 
                  placeholder="Ex: CLUBE PRO TIRO, CLINICA METRA"
                  value={localEditando.nome}
                  onChange={e => setLocalEditando({ ...localEditando, nome: e.target.value })}
                  required
                  autoFocus
                />
              </div>

              <div>
                <label className="label">Taxa de Uso de Pista / Dia (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="input font-mono"
                  placeholder="0,00 (Ex: 50,00 para Pró-Tiro / Hunter)"
                  value={localEditando.taxaPistaDia}
                  onChange={e => setLocalEditando({ ...localEditando, taxaPistaDia: parseFloat(e.target.value) || 0 })}
                />
                <p className="text-[11px] text-gray-500 mt-1">
                  Cobrada apenas <strong>1 vez por dia</strong> por candidato neste clube, mesmo que ele faça vários laudos de tiro na mesma data. Deixe 0 se o clube não cobrar.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setLocalEditando({ ...localEditando, ativo: !localEditando.ativo })}
                  className="flex items-center gap-2 text-xs font-semibold text-gray-400 hover:text-white transition-colors"
                >
                  {localEditando.ativo ? <CheckSquare size={16} className="text-brand-blue" /> : <Square size={16} />}
                  Local Ativo
                </button>
              </div>

              <div className="flex gap-3 pt-4">
                <button 
                  type="button" 
                  onClick={() => setModalLocalAberto(false)} 
                  className="btn-ghost flex-1"
                >
                  Cancelar
                </button>
                <button 
                  type="submit" 
                  className="btn-primary flex-1 font-bold"
                >
                  Salvar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal para Adicionar/Editar Profissional */}
      {modalProfissionalAberto && profissionalEditando && (
        <div className="fixed inset-0 z-[115] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setModalProfissionalAberto(false)} />
          <div className="card w-full max-w-lg shadow-2xl relative z-10 animate-scale-up border border-brand-dark-5 bg-brand-dark-2">
            <button 
              onClick={() => setModalProfissionalAberto(false)} 
              className="absolute top-4 right-4 text-gray-400 hover:text-white"
            >
              <Plus size={20} className="rotate-45" />
            </button>

            <h2 className="text-xl font-bold text-white mb-6">
              {profissionalEditando.id ? 'Editar Profissional' : 'Novo Profissional'}
            </h2>

            <form 
              onSubmit={async (e) => {
                e.preventDefault();
                if (!profissionalEditando.nome.trim()) return;
                try {
                  if (profissionalEditando.id) {
                    await atualizarProfissional(profissionalEditando.id, {
                      nome: profissionalEditando.nome.trim(),
                      tipo: profissionalEditando.tipo,
                      locaisIds: profissionalEditando.locaisIds,
                      valorLaudo: Number(profissionalEditando.valorLaudo) || 0,
                      ativo: profissionalEditando.ativo
                    });
                    mostrar('sucesso', 'Profissional atualizado com sucesso!');
                  } else {
                    await criarProfissional({
                      nome: profissionalEditando.nome.trim(),
                      tipo: profissionalEditando.tipo,
                      locaisIds: profissionalEditando.locaisIds,
                      valorLaudo: Number(profissionalEditando.valorLaudo) || 0,
                      ativo: profissionalEditando.ativo
                    });
                    mostrar('sucesso', 'Profissional cadastrado com sucesso!');
                  }
                  setModalProfissionalAberto(false);
                } catch (err: any) {
                  mostrar('erro', err.message || 'Erro ao salvar profissional.');
                }
              }} 
              className="space-y-4"
            >
              <div>
                <label className="label">Nome Completo</label>
                <input 
                  type="text" 
                  className="input uppercase font-bold" 
                  placeholder="Ex: KEOMA MARQUES, MILLENA QUELUZ"
                  value={profissionalEditando.nome}
                  onChange={e => setProfissionalEditando({ ...profissionalEditando, nome: e.target.value })}
                  required
                  autoFocus
                />
              </div>

              <div>
                <label className="label">Especialidade / Tipo de Laudo</label>
                <select
                  className="input bg-brand-dark-3"
                  value={profissionalEditando.tipo}
                  onChange={e => setProfissionalEditando({ ...profissionalEditando, tipo: e.target.value as any })}
                  required
                >
                  <option value="Tiro">Armamento e Tiro (Instrutor)</option>
                  <option value="Psicológico">Aptidão Psicologia (Psicólogo(a))</option>
                </select>
              </div>

              <div>
                <label className="label">Valor por Laudo (R$ — sem taxa de pista)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="input font-mono"
                  placeholder="Ex: 300,00"
                  value={profissionalEditando.valorLaudo}
                  onChange={e => setProfissionalEditando({ ...profissionalEditando, valorLaudo: parseFloat(e.target.value) || 0 })}
                />
                <p className="text-[11px] text-gray-500 mt-1">
                  Informe apenas o honorário do profissional por laudo (ex.: R$ 300,00). A taxa de pista do clube é somada automaticamente 1x por dia quando aplicável.
                </p>
              </div>

              <div>
                <label className="label mb-2">Vincular Locais de Atendimento</label>
                {locais.length === 0 ? (
                  <p className="text-xs text-yellow-400 italic">Cadastre locais de atendimento primeiro para poder vinculá-los ao profissional.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto p-2 border border-brand-dark-5 rounded-lg bg-brand-dark-3">
                    {locais.map(loc => {
                      const isChecked = profissionalEditando.locaisIds.includes(loc.id);
                      return (
                        <button
                          key={loc.id}
                          type="button"
                          onClick={() => {
                            const newLocaisIds = isChecked
                              ? profissionalEditando.locaisIds.filter(id => id !== loc.id)
                              : [...profissionalEditando.locaisIds, loc.id];
                            setProfissionalEditando({ ...profissionalEditando, locaisIds: newLocaisIds });
                          }}
                          className="flex items-center gap-2 text-left text-xs font-semibold text-gray-400 hover:text-white transition-colors"
                        >
                          {isChecked ? <CheckSquare size={14} className="text-brand-blue shrink-0" /> : <Square size={14} className="shrink-0" />}
                          <span className="truncate uppercase">{loc.nome}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setProfissionalEditando({ ...profissionalEditando, ativo: !profissionalEditando.ativo })}
                  className="flex items-center gap-2 text-xs font-semibold text-gray-400 hover:text-white transition-colors"
                >
                  {profissionalEditando.ativo ? <CheckSquare size={16} className="text-brand-blue" /> : <Square size={16} />}
                  Profissional Ativo
                </button>
              </div>

              <div className="flex gap-3 pt-4">
                <button 
                  type="button" 
                  onClick={() => setModalProfissionalAberto(false)} 
                  className="btn-ghost flex-1"
                >
                  Cancelar
                </button>
                <button 
                  type="submit" 
                  className="btn-primary flex-1 font-bold"
                >
                  Salvar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <Notificacao {...notif} onFechar={fechar} />
    </div>
  );
}

