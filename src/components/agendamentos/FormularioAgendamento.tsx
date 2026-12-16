import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Save, X, Users, Phone, MapPin, User, Crosshair, DollarSign, Calendar, Clock, Info, CheckCircle, Settings, ShieldCheck } from 'lucide-react';
import { Agendamento, TipoAgendamento, TipoAtendimentoTiro, Cliente } from '../../types';
import { useAgendamentos } from '../../context/AgendamentosContext';
import { useClientes } from '../../context/ClientesContext';
import { useAuth, EMPRESA_PRINCIPAL_ID } from '../../context/AuthContext';
import { Notificacao, useNotificacao } from '../common/Notificacao';
import { removerAcentos } from '../../utils/formatters';
import { lerDespachantesLocais } from '../config/ConfiguracoesPsicologa';
import { lerClubesLocais } from '../config/ConfiguracoesInstrutor';

interface FormularioAgendamentoProps {
  agendamentoExistente?: Agendamento;
  dataInicial?: string;
  horarioInicial?: string;
  onSuccess?: () => void;
  onCancel?: () => void;
}

const DEFAULTS = {
  'Psicológico': {
    local: 'Clinica Metra (Em frente a Saneago)',
    profissional: 'Millena Queluz',
    valor: 300,
  },
  'Tiro': {
    local: 'Clube de Tiro e caça Pró tiro',
    profissional: 'Keoma',
    valor: 350,
  }
};

export function FormularioAgendamento({ agendamentoExistente, dataInicial, horarioInicial, onSuccess, onCancel }: FormularioAgendamentoProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { 
    agendamentos, criarAgendamento, atualizarAgendamento, buscarAgendamentoPorCPF,
    locais, profissionais 
  } = useAgendamentos();
  const { clientes } = useClientes();
  const { estado: notif, mostrar, fechar } = useNotificacao();
  const [salvando, setSalvando] = useState(false);
  const [focoNome, setFocoNome] = useState(false);

  const { usuario } = useAuth();
  const isPsicologa = usuario?.tipoConta === 'psicologa';
  const isInstrutor = usuario?.tipoConta === 'instrutor';
  const isProfissionalAutonomo = isPsicologa || isInstrutor;
  const ehEmpresaPrincipal = usuario?.empresaId === EMPRESA_PRINCIPAL_ID;
  const despachantePadrao = isProfissionalAutonomo
    ? ''
    : ehEmpresaPrincipal
      ? 'GCAC / Guilherme'
      : (usuario?.dadosEmpresa?.razaoSocialFantasia || usuario?.empresaNome || usuario?.nome || '');
  const profissionalPsicologaPadrao = usuario?.dadosEmpresa?.responsavelNome
    ? `${usuario.dadosEmpresa.responsavelNome}${usuario.dadosEmpresa.crp ? ` (CRP ${usuario.dadosEmpresa.crp})` : ''}`
    : (usuario?.nome || '');
  const profissionalInstrutorPadrao = usuario?.dadosEmpresa?.responsavelNome
    ? `${usuario.dadosEmpresa.responsavelNome}${usuario.dadosEmpresa.numeroIat ? ` (${usuario.dadosEmpresa.numeroIat})` : ''}`
    : (usuario?.nome || '');
  const localPsicologaPadrao = usuario?.dadosEmpresa?.endereco || usuario?.empresaNome || '';
  const valorLaudoPadraoProf = usuario?.dadosEmpresa?.valorLaudoPadrao != null ? Number(usuario.dadosEmpresa.valorLaudoPadrao) : 300;
  const valorRetestePadraoProf = usuario?.dadosEmpresa?.valorRetestePadrao != null ? Number(usuario.dadosEmpresa.valorRetestePadrao) : 150;
  const [foiSalvo, setFoiSalvo] = useState(false);
  const [ultimoTipoSalvo, setUltimoTipoSalvo] = useState<TipoAgendamento | null>(null);

  const despachantesPreCadastrados = React.useMemo(() => {
    const doBanco = usuario?.dadosEmpresa?.despachantesParceiros || [];
    const lista = doBanco.length > 0 ? doBanco : lerDespachantesLocais(usuario?.empresaId);
    return Array.from(
      new Set(lista.map(d => d.nome.trim().toUpperCase()).filter(Boolean))
    ).sort();
  }, [usuario?.dadosEmpresa?.despachantesParceiros, usuario?.empresaId]);

  const clubesInstrutor = React.useMemo(() => {
    const doBanco = usuario?.dadosEmpresa?.clubesParceiros || [];
    return doBanco.length > 0 ? doBanco : lerClubesLocais(usuario?.empresaId);
  }, [usuario?.dadosEmpresa?.clubesParceiros, usuario?.empresaId]);

  const primeiroClubeInstrutor = clubesInstrutor[0];

  const [despachanteOutroModo, setDespachanteOutroModo] = useState(false);
  const [clubeOutroModo, setClubeOutroModo] = useState(false);

  const [form, setForm] = useState({
    tipo:               (isPsicologa ? 'Psicológico' : isInstrutor ? 'Tiro' : (agendamentoExistente?.tipo ?? 'Psicológico')) as TipoAgendamento,
    tipoAtendimento:    (agendamentoExistente?.tipoAtendimento ?? 'laudo_pf') as TipoAtendimentoTiro,
    clienteNome:        agendamentoExistente?.clienteNome       ?? '',
    clienteCPF:         agendamentoExistente?.clienteCPF        ?? '',
    clienteContato:     agendamentoExistente?.clienteContato    ?? '',
    clienteEndereco:    agendamentoExistente?.clienteEndereco   ?? '',
    arma:               agendamentoExistente?.arma              ?? (isPsicologa ? 'APTIDÃO PSICOLÓGICA — MANUSEIO DE ARMA DE FOGO' : ''),
    data:               agendamentoExistente?.data              ?? dataInicial ?? '',
    horario:            agendamentoExistente?.horario           ?? horarioInicial ?? '',
    local:              agendamentoExistente?.local             ?? (isPsicologa ? localPsicologaPadrao : isInstrutor ? (primeiroClubeInstrutor?.nome || usuario?.dadosEmpresa?.endereco || '') : (ehEmpresaPrincipal ? DEFAULTS['Psicológico'].local : '')),
    profissional:       agendamentoExistente?.profissional      ?? (isPsicologa ? profissionalPsicologaPadrao : isInstrutor ? profissionalInstrutorPadrao : (usuario?.role === 'colaborador' ? usuario.nome : (ehEmpresaPrincipal ? DEFAULTS['Psicológico'].profissional : ''))),
    valor:              agendamentoExistente?.valor             ?? (isPsicologa ? valorLaudoPadraoProf : isInstrutor ? (valorLaudoPadraoProf + (primeiroClubeInstrutor?.taxaCobradaPeloInstrutor ? Number(primeiroClubeInstrutor.taxaPistaDia || 0) : 0)) : DEFAULTS['Psicológico'].valor),
    taxaPista:          agendamentoExistente?.taxaPista         ?? (isInstrutor ? Number(primeiroClubeInstrutor?.taxaPistaDia || 0) : 0),
    taxaPistaRepasse:   agendamentoExistente?.taxaPistaRepasse  ?? (isInstrutor ? (primeiroClubeInstrutor?.taxaCobradaPeloInstrutor ?? true) : true),
    despachante:        agendamentoExistente?.despachante       ?? (isProfissionalAutonomo ? 'PARTICULAR — CLIENTE DIRETO' : despachantePadrao),
    dataPsicologico:    agendamentoExistente?.dataPsicologico    ?? '',
    horarioPsicologico: agendamentoExistente?.horarioPsicologico ?? '',
    agendadoDpaBase:    Boolean(agendamentoExistente?.agendadoDpaBase),
  });

  // Preenchimento automático vindo do perfil do cliente ou botão Reagendar / Reteste
  useEffect(() => {
    const state = location.state as {
      clientePreDefinido?: Cliente;
      despachantePreDefinido?: string;
      retestePreDefinido?: boolean;
      armaPreDefinida?: string;
      localPreDefinido?: string;
    };
    if (state?.clientePreDefinido && !agendamentoExistente) {
      const c = state.clientePreDefinido;
      setForm(f => ({
        ...f,
        clienteNome: c.nome,
        clienteCPF: c.cpf,
        clienteContato: c.contato,
        clienteEndereco: c.endereco || '',
        despachante: state.despachantePreDefinido || f.despachante,
        tipoAtendimento: state.retestePreDefinido ? 'reteste' : f.tipoAtendimento,
        arma: state.armaPreDefinida || f.arma,
        local: state.localPreDefinido || f.local,
      }));
      // Limpar o estado para não repetir o preenchimento
      window.history.replaceState({}, document.title);
    }
  }, [location, agendamentoExistente]);

  const [erros, setErros] = useState<Record<string, string>>({});

  // 1. Filtrar profissionais ativos pelo tipo
  const profissionaisFiltrados = profissionais.filter(
    p => p.ativo && p.tipo === form.tipo
  );

  // 2. Achar o profissional e o local selecionados atualmente
  const profissionalSelecionado = profissionais.find(
    p => p.nome.toUpperCase() === form.profissional.toUpperCase()
  );

  const localSelecionado = locais.find(
    l => l.nome.toUpperCase() === form.local.toUpperCase()
  );

  // Verifica se o mesmo candidato já possui outro laudo de Tiro na mesma data e mesmo clube
  const jaTemTiroMesmoDiaMesmoLocal = Boolean(
    form.tipo === 'Tiro' &&
    form.data &&
    form.local &&
    (form.clienteCPF.replace(/\D/g, '').length >= 11 || form.clienteNome.trim().length >= 4) &&
    agendamentos.some(a => {
      if (agendamentoExistente && a.id === agendamentoExistente.id) return false;
      if (a.tipo !== 'Tiro') return false;
      if (a.data !== form.data) return false;
      if ((a.local || '').trim().toUpperCase() !== form.local.trim().toUpperCase()) return false;
      const cpfForm = form.clienteCPF.replace(/\D/g, '');
      const cpfAg = (a.clienteCPF || '').replace(/\D/g, '');
      if (cpfForm.length === 11 && cpfAg.length === 11) {
        return cpfForm === cpfAg;
      }
      return removerAcentos(a.clienteNome || '').toLowerCase().trim() === removerAcentos(form.clienteNome || '').toLowerCase().trim();
    })
  );

  const valorLaudoProf = Number(profissionalSelecionado?.valorLaudo || 0);
  const taxaPistaLocal = form.tipo === 'Tiro' ? Number(localSelecionado?.taxaPistaDia || 0) : 0;
  const taxaPistaAplicada = jaTemTiroMesmoDiaMesmoLocal ? 0 : taxaPistaLocal;

  // Clube selecionado no perfil Instrutor (a partir das configurações do IAT)
  const clubeInstrutorSelecionado = isInstrutor
    ? clubesInstrutor.find(c => c.nome.trim().toUpperCase() === form.local.trim().toUpperCase())
    : undefined;
  const qtdEspeciesSelecionadas = Math.max(
    1,
    form.arma
      .split(',')
      .map(s => s.trim())
      .filter(Boolean).length
  );

  // Recalcula automaticamente o valor para Instrutor (espécies x valor + 1x taxa de pista se aplicável)
  useEffect(() => {
    if (!isInstrutor || agendamentoExistente) return;
    const baseUnitario = form.tipoAtendimento === 'reteste' ? valorRetestePadraoProf : valorLaudoPadraoProf;
    const taxaClube = clubeInstrutorSelecionado ? Number(clubeInstrutorSelecionado.taxaPistaDia || 0) : Number(form.taxaPista || 0);
    const repasseClube = clubeInstrutorSelecionado ? clubeInstrutorSelecionado.taxaCobradaPeloInstrutor : form.taxaPistaRepasse;
    const taxaEfetiva = jaTemTiroMesmoDiaMesmoLocal ? 0 : taxaClube;
    const somaTaxaNoTotal = repasseClube ? taxaEfetiva : 0;
    const totalCalculado = baseUnitario * qtdEspeciesSelecionadas + somaTaxaNoTotal;

    setForm(f => {
      if (f.valor === totalCalculado && f.taxaPista === taxaEfetiva && f.taxaPistaRepasse === repasseClube) {
        return f;
      }
      return {
        ...f,
        valor: totalCalculado,
        taxaPista: taxaEfetiva,
        taxaPistaRepasse: repasseClube,
      };
    });
  }, [
    isInstrutor,
    agendamentoExistente,
    form.tipoAtendimento,
    valorLaudoPadraoProf,
    valorRetestePadraoProf,
    qtdEspeciesSelecionadas,
    clubeInstrutorSelecionado,
    jaTemTiroMesmoDiaMesmoLocal,
  ]);

  // Recalcula automaticamente o valor quando houver preço configurado no profissional ou taxa de pista no local (modo Despachante)
  useEffect(() => {
    if (isProfissionalAutonomo || agendamentoExistente) return;
    if (valorLaudoProf > 0 || taxaPistaLocal > 0) {
      const baseLaudo = valorLaudoProf > 0 ? valorLaudoProf : (form.tipo === 'Tiro' ? 300 : 300);
      const totalAuto = baseLaudo + taxaPistaAplicada;
      setForm(f => (f.valor === totalAuto ? f : { ...f, valor: totalAuto }));
    }
  }, [isProfissionalAutonomo, agendamentoExistente, valorLaudoProf, taxaPistaLocal, taxaPistaAplicada, form.tipo]);

  // 3. Filtrar locais ativos
  const locaisFiltrados = locais.filter(loc => {
    if (!loc.ativo) return false;
    if (profissionalSelecionado) {
      return profissionalSelecionado.locaisIds.includes(loc.id);
    }
    return true;
  });

  // Preencher profissional/local padrão do banco de dados ao carregar
  useEffect(() => {
    if (!agendamentoExistente && profissionais.length > 0 && locais.length > 0) {
      setForm(f => {
        const matchesHardcodedPsi = f.tipo === 'Psicológico' && f.profissional === DEFAULTS['Psicológico'].profissional;
        const matchesHardcodedTiro = f.tipo === 'Tiro' && f.profissional === DEFAULTS['Tiro'].profissional;
        
        if (matchesHardcodedPsi || matchesHardcodedTiro || !f.profissional) {
          const profs = profissionais.filter(p => p.ativo && p.tipo === f.tipo);
          if (profs.length > 0) {
            const firstProf = profs[0];
            const firstLocId = firstProf.locaisIds[0];
            const firstLoc = locais.find(l => l.id === firstLocId);
            return {
              ...f,
              profissional: firstProf.nome,
              local: firstLoc ? firstLoc.nome : ''
            };
          }
        }
        return f;
      });
    }
  }, [profissionais, locais, agendamentoExistente]);

  const atualizar = (campo: string, valor: any) => {
    setForm(f => {
      const novoForm = { ...f, [campo]: valor };
      
      // Se mudar o tipo e não for edição, aplica os padrões
      if (campo === 'tipo' && !agendamentoExistente) {
        const defaults = DEFAULTS[valor as TipoAgendamento];
        novoForm.valor = defaults.valor;

        const profs = profissionais.filter(p => p.ativo && p.tipo === valor);
        if (profs.length > 0) {
          const firstProf = profs[0];
          novoForm.profissional = firstProf.nome;
          
          const firstLocId = firstProf.locaisIds[0];
          const firstLoc = locais.find(l => l.id === firstLocId);
          if (firstLoc) {
            novoForm.local = firstLoc.nome;
          } else {
            novoForm.local = '';
          }
        } else {
          novoForm.local = ehEmpresaPrincipal ? defaults.local : '';
          novoForm.profissional = ehEmpresaPrincipal ? defaults.profissional : '';
        }
      }

      return novoForm;
    });
    setErros(e => { const n = { ...e }; delete n[campo]; return n; });
  };

  // Lógica de "Encontro de Agendamentos"
  useEffect(() => {
    if (form.tipo === 'Tiro' && form.clienteCPF.length >= 11 && !agendamentoExistente) {
      const cpfLimpo = form.clienteCPF.replace(/\D/g, '');
      if (cpfLimpo.length === 11) {
        const agendamentoPsi = buscarAgendamentoPorCPF(form.clienteCPF, 'Psicológico');
        if (agendamentoPsi) {
          setForm(f => ({
            ...f,
            dataPsicologico: agendamentoPsi.data,
            horarioPsicologico: agendamentoPsi.horario
          }));
          mostrar('info', `Encontramos um laudo psicológico para este cliente em ${agendamentoPsi.data}. Dados preenchidos.`);
        }
      }
    }
  }, [form.tipo, form.clienteCPF, buscarAgendamentoPorCPF, agendamentoExistente]);

  const selecionarCliente = (c: Cliente) => {
    setForm(f => ({
      ...f,
      clienteNome: c.nome,
      clienteCPF: c.cpf,
      clienteContato: c.contato,
      clienteEndereco: c.endereco || '',
    }));
    setFocoNome(false);
  };

  const clientesSugeridos = clientes.filter(c => 
    removerAcentos(c.nome.toLowerCase()).includes(removerAcentos(form.clienteNome.toLowerCase())) && 
    form.clienteNome.length > 0 && 
    removerAcentos(c.nome.toLowerCase()) !== removerAcentos(form.clienteNome.toLowerCase())
  );

  const handleCPF = (v: string) => {
    const n = v.replace(/\D/g, '').slice(0, 11);
    const f = n.replace(/(\d{3})(\d)/, '$1.$2')
               .replace(/(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
               .replace(/(\d{3})\.(\d{3})\.(\d{3})(\d)/, '$1.$2.$3-$4');
    atualizar('clienteCPF', f);
  };

  const handleTelefone = (v: string) => {
    const n = v.replace(/\D/g, '').slice(0, 11);
    const f = n.length <= 10
      ? n.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3')
      : n.replace(/(\d{2})(\d{5})(\d{0,4})/, '($1) $2-$3');
    atualizar('clienteContato', f);
  };

  const handleHorario = (v: string) => {
    let n = v.replace(/\D/g, '').slice(0, 4);
    let f = n;
    if (n.length > 2) {
      f = n.slice(0, 2) + ':' + n.slice(2);
    }
    if (f.length === 5) {
      f = f + 'H';
    }
    atualizar('horario', f);
  };

  const toggleArma = (opcao: string) => {
    const armasAtuais = form.arma ? form.arma.split(', ').filter(Boolean) : [];
    const novaLista = armasAtuais.includes(opcao)
      ? armasAtuais.filter(a => a !== opcao)
      : [...armasAtuais, opcao].sort();
    
    atualizar('arma', novaLista.join(', '));
  };

  const OPCOES_ARMAS = ['CARABINA', 'ESPINGARDA', 'PISTOLA', 'REVÓLVER'];

  const validar = (): boolean => {
    const e: Record<string, string> = {};
    if (!form.clienteNome.trim()) e.clienteNome = 'Nome é obrigatório';
    if (!form.clienteCPF.trim())  e.clienteCPF = 'CPF é obrigatório';
    if (!isProfissionalAutonomo && !form.clienteContato.trim()) e.clienteContato = 'Contato é obrigatório';
    if (!form.data)               e.data        = 'Data é obrigatória';
    if (!form.horario)            e.horario     = 'Horário é obrigatório';
    if (!isPsicologa && !form.arma) e.arma      = 'Informe a arma';
    
    console.log('[DEBUG Agendamento] Validation results:', e);
    setErros(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    console.log('[DEBUG Agendamento] handleSubmit called. Form state:', form);
    if (!validar()) {
      console.warn('[DEBUG Agendamento] Validation failed, aborting submit');
      return;
    }
    
    setSalvando(true);
    try {
      const payload = {
        ...form,
        tipo: (isPsicologa ? 'Psicológico' : isInstrutor ? 'Tiro' : form.tipo) as TipoAgendamento,
        arma: isPsicologa ? 'APTIDÃO PSICOLÓGICA — MANUSEIO DE ARMA DE FOGO' : form.arma,
        clienteNome: form.clienteNome.trim().toUpperCase(),
        clienteEndereco: isProfissionalAutonomo ? '' : form.clienteEndereco.trim().toUpperCase(),
        local: form.local.trim().toUpperCase(),
        profissional: (isPsicologa
          ? (form.profissional || profissionalPsicologaPadrao)
          : isInstrutor
            ? (form.profissional || profissionalInstrutorPadrao)
            : form.profissional
        ).trim(),
        despachante: (form.despachante.trim() || (isProfissionalAutonomo ? 'PARTICULAR — CLIENTE DIRETO' : '')).toUpperCase(),
        taxaPista: isInstrutor ? Number(form.taxaPista || 0) : undefined,
        taxaPistaRepasse: isInstrutor ? Boolean(form.taxaPistaRepasse) : undefined,
        tipoAtendimento: isInstrutor ? form.tipoAtendimento : undefined,
        agendadoDpaBase: isProfissionalAutonomo ? Boolean(form.agendadoDpaBase) : undefined,
      };

      if (agendamentoExistente) {
        await atualizarAgendamento(agendamentoExistente.id, payload);
        mostrar('sucesso', 'Agendamento atualizado com sucesso!');
        setTimeout(() => onSuccess?.(), 1000);
      } else {
        await criarAgendamento(payload);
        setUltimoTipoSalvo(form.tipo);
        setFoiSalvo(true);
        mostrar('sucesso', 'Agendamento criado com sucesso!');
      }
    } catch (err: any) {
      console.error('Erro ao salvar agendamento:', err);
      const msg = err.message || 'Erro ao salvar agendamento.';
      mostrar('erro', msg);
    } finally {
      setSalvando(false);
    }
  };

  const prepararAgendamentoTiro = () => {
    const dataPsi = form.data;
    const horarioPsi = form.horario;
    const infoCliente = {
      clienteNome: form.clienteNome,
      clienteCPF: form.clienteCPF,
      clienteContato: form.clienteContato,
      clienteEndereco: form.clienteEndereco
    };
    
    setForm(f => ({
      ...f,
      ...infoCliente,
      tipo: 'Tiro',
      local: ehEmpresaPrincipal ? DEFAULTS['Tiro'].local : '',
      profissional: ehEmpresaPrincipal ? DEFAULTS['Tiro'].profissional : '',
      valor: DEFAULTS['Tiro'].valor,
      data: '',
      horario: '',
      dataPsicologico: dataPsi,
      horarioPsicologico: horarioPsi
    }));
    
    setFoiSalvo(false);
    setUltimoTipoSalvo(null);
    mostrar('info', 'Dados do cliente mantidos. Agora defina a data do laudo de tiro.');
  };

  return (
    <div className="relative animate-in fade-in slide-in-from-bottom-4 duration-300">
      {/* Overlay de Sucesso com Atalho */}
      {foiSalvo && (
        <div className="absolute inset-x-[-10px] inset-y-[-10px] z-[100] bg-brand-dark/95 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center animate-in fade-in zoom-in-95 duration-500 rounded-3xl border-2 border-brand-blue/20 shadow-2xl">
          <div className="w-20 h-20 bg-green-500/20 rounded-full flex items-center justify-center mb-6 border border-green-500/30">
            <CheckCircle size={40} className="text-green-500" />
          </div>
          
          <h2 className="text-2xl font-bold text-white mb-2">Agendamento Realizado!</h2>
          <p className="text-gray-400 max-w-sm mb-10">
            O laudo {ultimoTipoSalvo?.toLowerCase()} foi agendado com sucesso e já está na sua lista.
          </p>

          <div className="grid grid-cols-1 gap-4 w-full max-w-xs">
            {!isProfissionalAutonomo && ultimoTipoSalvo === 'Psicológico' && (
              <button
                type="button"
                onClick={prepararAgendamentoTiro}
                className="btn-primary py-4 flex items-center justify-center gap-2 shadow-lg shadow-brand-blue/20"
              >
                <Crosshair size={20} />
                Agendar Laudo de Tiro
              </button>
            )}
            
            <button
              type="button"
              onClick={() => onSuccess?.()}
              className="btn-ghost py-4 border border-brand-dark-5 hover:bg-brand-dark-4"
            >
              Concluir e Voltar
            </button>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Tipo de Agendamento */}
        {isPsicologa ? (
          <div className="p-3.5 bg-purple-500/10 border border-purple-500/30 rounded-xl flex items-center gap-3">
            <div className="w-2.5 h-2.5 rounded-full bg-purple-400 animate-pulse shrink-0" />
            <div>
              <p className="text-xs font-black uppercase tracking-wider text-purple-300">
                Laudo de Aptidão Psicológica para Manuseio de Arma de Fogo
              </p>
              <p className="text-[11px] text-gray-400">
                Selecione a data e o horário para registrar na sua agenda.
              </p>
            </div>
          </div>
        ) : isInstrutor ? (
          <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
              <div>
                <p className="text-xs font-black uppercase tracking-wider text-amber-300">
                  Laudo de Capacidade Técnica — Tiro (PF)
                </p>
                <p className="text-[11px] text-gray-400">
                  Escolha as espécies, o clube/estande e o sistema calcula valor + taxa de pista.
                </p>
              </div>
            </div>
            <div className="flex gap-1.5 bg-brand-dark-3 p-1 rounded-xl border border-brand-dark-5 shrink-0">
              {([
                { id: 'laudo_pf', label: 'Laudo PF' },
                { id: 'reteste', label: 'Reteste' },
              ] as const).map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => atualizar('tipoAtendimento', opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase transition-all ${
                    form.tipoAtendimento === opt.id
                      ? 'bg-amber-500 text-black shadow'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex gap-2 p-1 bg-brand-dark-3 rounded-xl border border-brand-dark-5">
            {(['Psicológico', 'Tiro'] as TipoAgendamento[]).map(t => (
              <button
                key={t}
                type="button"
                onClick={() => atualizar('tipo', t)}
                className={`flex-1 py-3 px-4 rounded-lg font-bold text-sm transition-all flex items-center justify-center gap-2 ${
                  form.tipo === t 
                    ? t === 'Psicológico' ? 'bg-purple-500 text-white shadow-lg shadow-purple-500/20' : 'bg-orange-500 text-white shadow-lg shadow-orange-500/20'
                    : 'text-gray-500 hover:text-gray-300 hover:bg-white/5'
                }`}
              >
                <div className={`w-2 h-2 rounded-full ${form.tipo === t ? 'bg-white animate-pulse' : 'bg-gray-700'}`} />
                Laudo {t}
              </button>
            ))}
          </div>
        )}

        {/* Dados do Cliente */}
        <div className="card space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-white font-bold flex items-center gap-2 mb-2">
              <Users size={18} className="text-brand-blue" />
              Dados do Cliente
            </h3>
            <span className="text-[10px] text-gray-700 select-none font-bold">VER: 1.2.0</span>
          </div>
          
          <div className="relative">
            <label className="label label-required">Nome Completo</label>
            <input 
              type="text" 
              className={`input uppercase ${erros.clienteNome ? 'input-error' : ''}`}
              placeholder="NOME DO CLIENTE"
              value={form.clienteNome}
              onChange={e => atualizar('clienteNome', e.target.value)}
              onFocus={() => setFocoNome(true)}
              onBlur={() => setTimeout(() => setFocoNome(false), 200)}
            />
            {focoNome && clientesSugeridos.length > 0 && (
              <div className="absolute left-0 top-[100%] z-50 w-full bg-brand-dark-3 border border-brand-dark-5 rounded-xl shadow-2xl overflow-hidden mt-1 max-h-48 overflow-y-auto">
                {clientesSugeridos.map(c => (
                  <div
                    key={c.id}
                    onClick={() => selecionarCliente(c)}
                    className="px-4 py-3 border-b border-brand-dark-5 hover:bg-brand-blue/20 cursor-pointer transition-colors"
                  >
                    <p className="text-sm font-bold text-white">{c.nome}</p>
                    <p className="text-[10px] text-gray-500 uppercase tracking-wider">CPF: {c.cpf}</p>
                  </div>
                ))}
              </div>
            )}
            {erros.clienteNome && <p className="text-red-400 text-xs mt-1">{erros.clienteNome}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label label-required">CPF</label>
              <input 
                type="text" 
                className={`input ${erros.clienteCPF ? 'input-error' : ''}`}
                placeholder="000.000.000-00"
                value={form.clienteCPF}
                onChange={e => handleCPF(e.target.value)}
              />
              {erros.clienteCPF && <p className="text-red-400 text-xs mt-1">{erros.clienteCPF}</p>}
            </div>
            <div>
              <label className={`label ${isProfissionalAutonomo ? '' : 'label-required'}`}>
                {isProfissionalAutonomo ? 'Contato (Opcional)' : 'Contato'}
              </label>
              <input 
                type="tel" 
                className={`input ${erros.clienteContato ? 'input-error' : ''}`}
                placeholder="(00) 00000-0000"
                value={form.clienteContato}
                onChange={e => handleTelefone(e.target.value)}
              />
              {erros.clienteContato && <p className="text-red-400 text-xs mt-1">{erros.clienteContato}</p>}
            </div>
          </div>

          {isProfissionalAutonomo ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className={`label font-bold mb-0 ${isInstrutor ? 'text-amber-300' : 'text-purple-300'}`}>
                  Despachante que Encaminhou
                </label>
                <button
                  type="button"
                  onClick={() => navigate('/configuracoes')}
                  className={`text-[11px] font-bold flex items-center gap-1 transition-colors ${isInstrutor ? 'text-amber-400 hover:text-amber-300' : 'text-purple-400 hover:text-purple-300'}`}
                >
                  <Settings size={12} />
                  Gerenciar despachantes
                </button>
              </div>
              <div className="relative">
                <Users size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                <select
                  className="input pl-10 bg-brand-dark-3 uppercase"
                  value={
                    despachanteOutroModo
                      ? '__OUTRO__'
                      : form.despachante &&
                        form.despachante.toUpperCase() !== 'PARTICULAR — CLIENTE DIRETO' &&
                        !despachantesPreCadastrados.includes(form.despachante.toUpperCase())
                        ? form.despachante.toUpperCase()
                        : (form.despachante ? form.despachante.toUpperCase() : 'PARTICULAR — CLIENTE DIRETO')
                  }
                  onChange={e => {
                    const val = e.target.value;
                    if (val === '__OUTRO__') {
                      setDespachanteOutroModo(true);
                      atualizar('despachante', '');
                    } else {
                      setDespachanteOutroModo(false);
                      atualizar('despachante', val);
                    }
                  }}
                >
                  <option value="PARTICULAR — CLIENTE DIRETO">PARTICULAR — CLIENTE DIRETO</option>
                  {despachantesPreCadastrados.map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                  {form.despachante &&
                    form.despachante.toUpperCase() !== 'PARTICULAR — CLIENTE DIRETO' &&
                    !despachantesPreCadastrados.includes(form.despachante.toUpperCase()) && (
                      <option value={form.despachante.toUpperCase()}>
                        {form.despachante.toUpperCase()} (Não pré-cadastrado)
                      </option>
                    )}
                  <option value="__OUTRO__">+ Outro (digitar manualmente)</option>
                </select>
              </div>

              {despachanteOutroModo && (
                <input
                  type="text"
                  className="input uppercase text-sm"
                  placeholder="DIGITE O NOME DO DESPACHANTE"
                  value={form.despachante}
                  onChange={e => atualizar('despachante', e.target.value)}
                  autoFocus
                />
              )}

              {despachantesPreCadastrados.length === 0 && (
                <p className="text-[11px] text-gray-500">
                  Dica: cadastre seus despachantes parceiros em <strong className="text-purple-300">Configurações</strong> para selecioná-los aqui rapidamente.
                </p>
              )}
            </div>
          ) : (
            <div>
              <label className="label">Endereço Completo</label>
              <textarea 
                className="input h-20 resize-none uppercase"
                placeholder="RUA, NÚMERO, BAIRRO, CEP, CIDADE-UF"
                value={form.clienteEndereco}
                onChange={e => atualizar('clienteEndereco', e.target.value)}
              />
            </div>
          )}
        </div>

        {/* Detalhes do Laudo */}
        <div className="card space-y-4">
          <h3 className="text-white font-bold flex items-center gap-2 mb-2">
            <Calendar size={18} className="text-brand-blue" />
            Detalhes do Laudo
          </h3>

          <div className={`grid grid-cols-1 ${isPsicologa ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-4`}>
            {!isPsicologa && (
              <div className="sm:col-span-1">
                <label className="label label-required">Arma(s)</label>
                <div className="flex flex-wrap gap-2">
                  {OPCOES_ARMAS.map(opcao => {
                    const selecionada = form.arma.split(', ').includes(opcao);
                    return (
                      <button
                        key={opcao}
                        type="button"
                        onClick={() => toggleArma(opcao)}
                        className={`px-3 py-1.5 rounded-lg text-[10px] font-bold border transition-all ${
                          selecionada 
                            ? 'bg-brand-blue/20 border-brand-blue text-brand-blue-light' 
                            : 'bg-brand-dark-3 border-brand-dark-5 text-gray-500 hover:border-brand-metal'
                        }`}
                      >
                        {opcao}
                      </button>
                    );
                  })}
                </div>
                {erros.arma && <p className="text-red-400 text-xs mt-1">{erros.arma}</p>}
              </div>
            )}
            <div>
              <label className="label label-required">Data</label>
              <input 
                type="date" 
                className={`input ${erros.data ? 'input-error' : ''}`}
                value={form.data}
                onChange={e => atualizar('data', e.target.value)}
              />
              {erros.data && <p className="text-red-400 text-xs mt-1">{erros.data}</p>}
            </div>
            <div>
              <label className="label label-required">Horário</label>
              <div className="relative">
                <Clock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                <input 
                  type="text" 
                  className={`input pl-10 ${erros.horario ? 'input-error' : ''}`}
                  placeholder="00:00H"
                  value={form.horario}
                  onChange={e => handleHorario(e.target.value)}
                  onBlur={() => {
                    let h = form.horario.replace(/\D/g, '');
                    if (h.length > 0 && h.length <= 2) {
                      atualizar('horario', h.padStart(2, '0') + ':00H');
                    } else if (h.length > 2 && h.length < 4) {
                      atualizar('horario', h.slice(0, 2) + ':' + h.slice(2).padStart(2, '0') + 'H');
                    } else if (h.length === 4 && !form.horario.includes('H')) {
                      atualizar('horario', h.slice(0, 2) + ':' + h.slice(2) + 'H');
                    }
                  }}
                />
              </div>
              {erros.horario && <p className="text-red-400 text-xs mt-1">{erros.horario}</p>}
            </div>
          </div>

          {isPsicologa ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div>
                <label className="label">Local / Clínica</label>
                <div className="relative">
                  <MapPin size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                  <input
                    type="text"
                    className="input pl-10 uppercase"
                    placeholder="ENDEREÇO DA CLÍNICA / CONSULTÓRIO"
                    value={form.local}
                    onChange={e => atualizar('local', e.target.value)}
                  />
                </div>
              </div>
              <div>
                <label className="label">Valor do Laudo (R$)</label>
                <div className="relative">
                  <DollarSign size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                  <input
                    type="number"
                    step="0.01"
                    className="input pl-10"
                    value={form.valor}
                    onChange={e => atualizar('valor', parseFloat(e.target.value) || 0)}
                  />
                </div>
              </div>
            </div>
          ) : isInstrutor ? (
            <div className="space-y-4 pt-2">
              {/* Clube / Estande */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="label text-amber-300 font-bold mb-0">Clube / Estande de Tiro</label>
                  <button
                    type="button"
                    onClick={() => navigate('/configuracoes')}
                    className="text-[11px] font-bold text-amber-400 hover:text-amber-300 flex items-center gap-1"
                  >
                    <Settings size={12} />
                    Configurar clubes e taxas
                  </button>
                </div>
                <div className="relative">
                  <MapPin size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-amber-400" />
                  <select
                    className="input pl-10 bg-brand-dark-3 uppercase"
                    value={
                      clubeOutroModo
                        ? '__OUTRO__'
                        : clubesInstrutor.some(c => c.nome.toUpperCase() === form.local.toUpperCase())
                          ? form.local.toUpperCase()
                          : form.local
                            ? form.local.toUpperCase()
                            : ''
                    }
                    onChange={e => {
                      const val = e.target.value;
                      if (val === '__OUTRO__') {
                        setClubeOutroModo(true);
                        atualizar('local', '');
                      } else {
                        setClubeOutroModo(false);
                        atualizar('local', val);
                        const clube = clubesInstrutor.find(c => c.nome.toUpperCase() === val.toUpperCase());
                        if (clube) {
                          atualizar('taxaPista', Number(clube.taxaPistaDia || 0));
                          atualizar('taxaPistaRepasse', clube.taxaCobradaPeloInstrutor);
                        }
                      }
                    }}
                  >
                    <option value="">Selecione o Clube / Estande...</option>
                    {clubesInstrutor.map(c => (
                      <option key={c.id} value={c.nome.toUpperCase()}>
                        {c.nome.toUpperCase()} {Number(c.taxaPistaDia || 0) > 0 ? `(Pista R$ ${Number(c.taxaPistaDia).toFixed(2).replace('.', ',')})` : '(Sem taxa)'}
                      </option>
                    ))}
                    {form.local && !clubesInstrutor.some(c => c.nome.toUpperCase() === form.local.toUpperCase()) && (
                      <option value={form.local.toUpperCase()}>{form.local.toUpperCase()}</option>
                    )}
                    <option value="__OUTRO__">+ Outro clube (digitar manualmente)</option>
                  </select>
                </div>
                {clubeOutroModo && (
                  <input
                    type="text"
                    className="input uppercase text-sm"
                    placeholder="DIGITE O NOME DO CLUBE / ESTANDE"
                    value={form.local}
                    onChange={e => atualizar('local', e.target.value)}
                    autoFocus
                  />
                )}
              </div>

              {/* Valores e Taxa de Pista */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="label">Valor Total Cobrado (R$)</label>
                  <div className="relative">
                    <DollarSign size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-emerald-400" />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="input pl-10"
                      value={form.valor}
                      onChange={e => atualizar('valor', parseFloat(e.target.value) || 0)}
                    />
                  </div>
                </div>
                <div>
                  <label className="label">Taxa de Pista (R$)</label>
                  <div className="relative">
                    <DollarSign size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-amber-400" />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="input pl-10"
                      value={form.taxaPista}
                      onChange={e => {
                        const novaTaxa = parseFloat(e.target.value) || 0;
                        const baseUnitario = form.tipoAtendimento === 'reteste' ? valorRetestePadraoProf : valorLaudoPadraoProf;
                        const novoTotal = baseUnitario * qtdEspeciesSelecionadas + (form.taxaPistaRepasse ? novaTaxa : 0);
                        setForm(f => ({ ...f, taxaPista: novaTaxa, valor: novoTotal }));
                      }}
                    />
                  </div>
                </div>
                <div className="flex items-end">
                  <label className="flex items-center gap-2 p-2.5 w-full rounded-xl bg-brand-dark-3 border border-brand-dark-5 cursor-pointer h-[42px]">
                    <input
                      type="checkbox"
                      className="accent-amber-500"
                      checked={form.taxaPistaRepasse}
                      onChange={e => {
                        const repasse = e.target.checked;
                        const baseUnitario = form.tipoAtendimento === 'reteste' ? valorRetestePadraoProf : valorLaudoPadraoProf;
                        const novoTotal = baseUnitario * qtdEspeciesSelecionadas + (repasse ? Number(form.taxaPista || 0) : 0);
                        setForm(f => ({ ...f, taxaPistaRepasse: repasse, valor: novoTotal }));
                      }}
                    />
                    <span className="text-[11px] font-bold text-gray-200 leading-tight">Repasse ao Clube</span>
                  </label>
                </div>
              </div>

              <div className={`text-[11px] px-3 py-2 rounded-xl border ${jaTemTiroMesmoDiaMesmoLocal ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-brand-dark-3/70 border-brand-dark-5 text-gray-300'}`}>
                {jaTemTiroMesmoDiaMesmoLocal ? (
                  <span>✓ Mesmo candidato, dia e clube: taxa de pista já aplicada no 1º laudo — zerada automaticamente neste.</span>
                ) : (
                  <span>
                    Cálculo: <strong>{qtdEspeciesSelecionadas} espécie(s)</strong> × R$ {(form.tipoAtendimento === 'reteste' ? valorRetestePadraoProf : valorLaudoPadraoProf).toFixed(2).replace('.', ',')}
                    {Number(form.taxaPista || 0) > 0
                      ? form.taxaPistaRepasse
                        ? ` + R$ ${Number(form.taxaPista).toFixed(2).replace('.', ',')} (taxa pista p/ repasse)`
                        : ` (taxa pista R$ ${Number(form.taxaPista).toFixed(2).replace('.', ',')} paga direto no clube)`
                      : ' (sem taxa de pista)'}
                    {' = '}
                    <strong className="text-amber-300">R$ {Number(form.valor || 0).toFixed(2).replace('.', ',')}</strong>
                  </span>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                <div>
                  <label className="label">{form.tipo === 'Psicológico' ? 'Psicóloga' : 'Instrutor'}</label>
                  <div className="relative">
                    <User size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                    <select
                      className="input pl-10 bg-brand-dark-3"
                      value={form.profissional}
                      onChange={e => {
                        const profNome = e.target.value;
                        atualizar('profissional', profNome);
                        
                        const prof = profissionais.find(p => p.nome.toUpperCase() === profNome.toUpperCase());
                        if (prof) {
                          const firstLocId = prof.locaisIds[0];
                          const firstLoc = locais.find(l => l.id === firstLocId);
                          if (firstLoc) {
                            atualizar('local', firstLoc.nome);
                          } else {
                            atualizar('local', '');
                          }
                        } else {
                          atualizar('local', '');
                        }
                      }}
                    >
                      <option value="">Selecione...</option>
                      {profissionaisFiltrados.map(p => (
                        <option key={p.id} value={p.nome}>{p.nome}</option>
                      ))}
                      {form.profissional && !profissionaisFiltrados.some(p => p.nome.toUpperCase() === form.profissional.toUpperCase()) && (
                        <option value={form.profissional}>{form.profissional} (Não cadastrado)</option>
                      )}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="label">Local </label>
                  <div className="relative">
                    <MapPin size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                    <select 
                      className="input pl-10 bg-brand-dark-3"
                      value={form.local}
                      onChange={e => atualizar('local', e.target.value)}
                    >
                      <option value="">Selecione o Local</option>
                      {locaisFiltrados.map(loc => (
                        <option key={loc.id} value={loc.nome}>{loc.nome}</option>
                      ))}
                      {form.local && !locaisFiltrados.some(l => l.nome.toUpperCase() === form.local.toUpperCase()) && (
                        <option value={form.local}>{form.local} (Não cadastrado)</option>
                      )}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="label text-brand-blue-light font-bold">Despachante Responsável</label>
                  <div className="relative">
                    <Users size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                    <input 
                      type="text" 
                      className={`input pl-10 ${usuario?.role === 'colaborador' ? 'border-brand-blue/30 focus:border-brand-blue' : ''}`}
                      list="lista-despachantes"
                      placeholder={ehEmpresaPrincipal ? 'EX: GCAC / GUILHERME' : 'NOME DO DESPACHANTE / ESCRITÓRIO'}
                      value={form.despachante}
                      onChange={e => atualizar('despachante', e.target.value)}
                    />
                    <datalist id="lista-despachantes">
                      {despachantePadrao && <option value={despachantePadrao.toUpperCase()} />}
                      <option value="PARTICULAR — CLIENTE DIRETO" />
                      {ehEmpresaPrincipal && <option value="CLUBE PRO TIRO" />}
                      <option value="OUTRO DESPACHANTE" />
                    </datalist>
                  </div>
                </div>
              </div>

              <div>
                <label className="label">Valor Cobrado</label>
                <div className="relative">
                  <DollarSign size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                  <input 
                    type="number" 
                    className="input pl-10"
                    value={form.valor}
                    onChange={e => atualizar('valor', parseFloat(e.target.value) || 0)}
                  />
                </div>
                {(valorLaudoProf > 0 || taxaPistaLocal > 0) && (
                  <p className={`text-[11px] mt-1.5 font-medium ${jaTemTiroMesmoDiaMesmoLocal && taxaPistaLocal > 0 ? 'text-emerald-400' : 'text-gray-400'}`}>
                    {jaTemTiroMesmoDiaMesmoLocal && taxaPistaLocal > 0
                      ? `✓ Mesmo dia e clube: taxa de pista (R$ ${taxaPistaLocal.toFixed(2).replace('.', ',')}) já contabilizada no 1º laudo — cobrando apenas o laudo (R$ ${valorLaudoProf.toFixed(2).replace('.', ',')}).`
                      : taxaPistaAplicada > 0
                        ? `Cálculo automático: R$ ${valorLaudoProf.toFixed(2).replace('.', ',')} (laudo) + R$ ${taxaPistaAplicada.toFixed(2).replace('.', ',')} (taxa de pista/dia) = R$ ${(valorLaudoProf + taxaPistaAplicada).toFixed(2).replace('.', ',')}.`
                        : `Valor padrão do profissional: R$ ${valorLaudoProf.toFixed(2).replace('.', ',')} (clube sem taxa de pista).`}
                  </p>
                )}
              </div>
            </>
          )}

          {isProfissionalAutonomo && (
            <div className="pt-2">
              <label
                className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${
                  form.agendadoDpaBase
                    ? 'bg-emerald-500/10 border-emerald-500/40'
                    : 'bg-brand-dark-3/70 border-brand-dark-5 hover:border-brand-blue/40'
                }`}
              >
                <input
                  type="checkbox"
                  className="mt-0.5 w-4 h-4 accent-emerald-500 shrink-0"
                  checked={form.agendadoDpaBase}
                  onChange={e => atualizar('agendadoDpaBase', e.target.checked)}
                />
                <div className="min-w-0">
                  <span className={`text-xs font-black uppercase tracking-wider flex items-center gap-1.5 ${
                    form.agendadoDpaBase ? 'text-emerald-300' : 'text-white'
                  }`}>
                    <ShieldCheck size={14} className={form.agendadoDpaBase ? 'text-emerald-400' : 'text-gray-400'} />
                    Agendado no DPA Base (PF)
                  </span>
                  <p className="text-[11px] text-gray-400 mt-0.5 leading-snug">
                    Marque quando o candidato já estiver agendado no sistema DPA Base da Polícia Federal.
                  </p>
                </div>
              </label>
            </div>
          )}
        </div>

        {/* Informação Adicional para Laudo de Tiro */}
        {form.tipo === 'Tiro' && (
          <div className="card space-y-4 border-l-4 border-l-brand-blue animate-in slide-in-from-left-4">
            <h3 className="text-white font-bold flex items-center gap-2 mb-2">
              <Info size={18} className="text-brand-blue" />
              Vínculo com Psicológico
            </h3>
            <p className="text-gray-500 text-xs">
              Informe a data e hora do laudo psicológico para constar no comunicado de tiro.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="label">Data do Psicológico</label>
                <input 
                  type="date" 
                  className="input"
                  value={form.dataPsicologico}
                  onChange={e => atualizar('dataPsicologico', e.target.value)}
                />
              </div>
              <div>
                <label className="label">Horário do Psicológico</label>
                <input 
                  type="text" 
                  className="input"
                  placeholder="Ex: 08h"
                  value={form.horarioPsicologico}
                  onChange={e => atualizar('horarioPsicologico', e.target.value)}
                />
              </div>
            </div>
          </div>
        )}

        <div className="flex gap-4 pt-4">
          <button
            type="button"
            onClick={onCancel}
            className="btn-ghost flex-1 py-4 h-auto"
          >
            <X size={18} /> Cancelar
          </button>
          <button
            type="submit"
            disabled={salvando}
            className="btn-primary flex-1 py-4 h-auto shadow-lg shadow-brand-blue/20"
          >
            <Save size={18} />
            {salvando ? 'Salvando...' : agendamentoExistente ? 'Atualizar Agendamento' : 'Salvar Agendamento'}
          </button>
        </div>
      </form>
      <Notificacao {...notif} onFechar={fechar} />
    </div>
  );
}
