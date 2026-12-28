import React, { useState, useRef, useEffect } from 'react';
import { Cliente } from '../../types';
import { useClientes } from '../../context/ClientesContext';
import { useAuth } from '../../context/AuthContext';
import { X, Save, Eye, EyeOff, CheckCircle, Upload, Camera, MapPin, Search, Loader2, Building2 } from 'lucide-react';
import { buscarEnderecoPorCep, formatarEnderecoCompleto, extrairCamposEndereco, ESTADOS_BRASIL, obterJurisdicaoPorUf } from '../../utils/enderecoHelper';
import { fileToBase64, visualizarDocumentoBase64 } from '../../utils/fileUtils';
import { supabase } from '../../db/supabase';
import { ModalUploadCelular } from '../common/ModalUploadCelular';
import { LeitorDocumentoPessoalCard } from './LeitorDocumentoPessoalCard';
import { DadosDocumentoPessoalExtraidos } from '../../services/documentoPessoalService';

interface Props {
  clienteEditando: Cliente | null;
  onFechar: () => void;
}

export function FormularioCliente({ clienteEditando, onFechar }: Props) {
  const { usuario } = useAuth();
  const { clientes, criarCliente, atualizarCliente, clubesRegistrados } = useClientes();
  const [salvando, setSalvando] = useState(false);
  const salvandoRef = useRef(false);
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [focoClube, setFocoClube] = useState(false);
  const isPsicologa = usuario?.tipoConta === 'psicologa';
  const isInstrutor = usuario?.tipoConta === 'instrutor';
  const isCadastroEnxuto = isPsicologa || isInstrutor;
  const [usuarios, setUsuarios] = useState<{ id: string; nome: string; cpf?: string; empresa_id?: string }[]>([]);

  useEffect(() => {
    const carregarUsuarios = async () => {
      if (!usuario?.empresaId || isCadastroEnxuto) return;
      const { data } = await supabase
        .from('usuarios_autorizados')
        .select('id, nome, cpf, empresa_id')
        .eq('ativo', true)
        .eq('empresa_id', usuario.empresaId)
        .order('nome');
      if (data) {
        setUsuarios(data);
      }
    };
    carregarUsuarios();
  }, [usuario?.empresaId]);

  const clubeParceiroNome = usuario?.dadosEmpresa?.clubeParceiroPadrao || '';
  const temClubeParceiro = !!clubeParceiroNome;

  const endInicial = extrairCamposEndereco(clienteEditando?.endereco || '');
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [cepMensagem, setCepMensagem] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null);
  const numeroInputRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState({
    nome: clienteEditando?.nome ?? '',
    cpf: clienteEditando?.cpf ?? '',
    contato: clienteEditando?.contato ?? '',
    email: clienteEditando?.email ?? '',
    senhaGov: clienteEditando?.senhaGov ?? '',
    filiadoProTiro: clienteEditando 
      ? clienteEditando.filiadoProTiro 
      : (temClubeParceiro ? true : false),
    clubeFiliado: clienteEditando?.clubeFiliado ?? '',
    clubeFiliadoText: clienteEditando 
      ? (clienteEditando.filiadoProTiro ? (clubeParceiroNome || 'CLUBE DE TIRO E CAÇA PRÓ TIRO') : (clienteEditando.clubeFiliado ?? ''))
      : (temClubeParceiro ? clubeParceiroNome : ''),
    observacoes: clienteEditando?.observacoes ?? '',
    acordoComercial: clienteEditando?.acordoComercial ?? '',
    endereco: clienteEditando?.endereco ?? '',
    cep: clienteEditando?.cep || endInicial.cep || '',
    logradouro: clienteEditando?.logradouro || endInicial.logradouro || '',
    numero: clienteEditando?.numero || endInicial.numero || '',
    complemento: clienteEditando?.complemento || endInicial.complemento || '',
    bairro: clienteEditando?.bairro || endInicial.bairro || '',
    cidade: clienteEditando?.cidade || endInicial.cidade || '',
    estado: clienteEditando?.estado || endInicial.estado || 'GO',
    numeroCr: clienteEditando?.numeroCr ?? '',
    vencimentoCr: clienteEditando?.vencimentoCr ?? '',
    numeroCrIbama: clienteEditando?.numeroCrIbama ?? '',
    vencimentoCrIbama: clienteEditando?.vencimentoCrIbama ?? '',
    crUrl: clienteEditando?.crUrl ?? '',
    crIbamaUrl: clienteEditando?.crIbamaUrl ?? '',
    documentoPessoalUrl: clienteEditando?.documentoPessoalUrl ?? '',
    crEmRenovacao: clienteEditando?.crEmRenovacao ?? false,
    crIbamaEmRenovacao: clienteEditando?.crIbamaEmRenovacao ?? false,
    rg: clienteEditando?.rg ?? '',
    dataNascimento: clienteEditando?.dataNascimento ?? '',
    nomePai: clienteEditando?.nomePai ?? '',
    nomeMae: clienteEditando?.nomeMae ?? '',
    crTiroDesportivo: clienteEditando?.crTiroDesportivo ?? false,
    crCaca: clienteEditando?.crCaca ?? false,
    crColecionamento: clienteEditando?.crColecionamento ?? false,
    atiradorNivel: clienteEditando?.atiradorNivel ?? '',
    responsavelId: clienteEditando?.responsavelId ?? '',
    despachanteIndicador: clienteEditando?.despachanteIndicador ?? '',
    ignorarMensagensAlertas: clienteEditando?.ignorarMensagensAlertas ?? false,
  });

  const [cameraModalConfig, setCameraModalConfig] = useState<{ isOpen: boolean; campo: 'crUrl' | 'crIbamaUrl'; label: string } | null>(null);
  const [avisoCpfDuplicadoDoc, setAvisoCpfDuplicadoDoc] = useState<string | null>(null);

  const formatarCpfTexto = (v: string) => {
    const n = (v || '').replace(/\D/g, '').slice(0, 11);
    return n
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
      .replace(/(\d{3})\.(\d{3})\.(\d{3})(\d)/, '$1.$2.$3-$4');
  };

  const handleDocumentoExtraido = (
    dados: DadosDocumentoPessoalExtraidos,
    arquivoBase64ParaSalvar: string
  ) => {
    const cpfFormatado = dados.cpf ? formatarCpfTexto(dados.cpf) : '';
    const cpfLimpo = cpfFormatado.replace(/\D/g, '');

    if (cpfLimpo.length === 11) {
      const clienteExistente = clientes.find(
        (c) =>
          c.cpf &&
          c.cpf.replace(/\D/g, '') === cpfLimpo &&
          (!clienteEditando || c.id !== clienteEditando.id)
      );
      if (clienteExistente) {
        setAvisoCpfDuplicadoDoc(
          `Atenção: este CPF já está cadastrado para "${clienteExistente.nome}" nesta empresa.`
        );
      } else {
        setAvisoCpfDuplicadoDoc(null);
      }
    } else {
      setAvisoCpfDuplicadoDoc(null);
    }

    setForm((prev) => ({
      ...prev,
      nome: dados.nome ? dados.nome.toUpperCase() : prev.nome,
      cpf: cpfFormatado || prev.cpf,
      rg: dados.rg ? dados.rg.toUpperCase() : prev.rg,
      dataNascimento: dados.dataNascimento || prev.dataNascimento,
      nomePai: dados.nomePai ? dados.nomePai.toUpperCase() : prev.nomePai,
      nomeMae: dados.nomeMae ? dados.nomeMae.toUpperCase() : prev.nomeMae,
      documentoPessoalUrl: arquivoBase64ParaSalvar || prev.documentoPessoalUrl,
    }));
  };

  const atualizar = (campo: string, valor: any) => {
    setForm(f => ({ ...f, [campo]: valor }));
    if (campo === 'cpf') setAvisoCpfDuplicadoDoc(null);
  };

  const atualizarClube = (texto: string) => {
    const isParceiro = texto.trim().toUpperCase() === clubeParceiroNome.trim().toUpperCase();
    setForm(f => ({
      ...f,
      clubeFiliadoText: texto,
      filiadoProTiro: isParceiro,
      clubeFiliado: isParceiro ? '' : texto
    }));
  };

  const handleCPF = (v: string) => {
    const n = v.replace(/\D/g, '').slice(0, 11);
    const f = n.replace(/(\d{3})(\d)/, '$1.$2')
               .replace(/(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
               .replace(/(\d{3})\.(\d{3})\.(\d{3})(\d)/, '$1.$2.$3-$4');
    atualizar('cpf', f);
  };

  const handleTelefone = (v: string) => {
    const n = v.replace(/\D/g, '').slice(0, 11);
    const f = n.length <= 10
      ? n.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3')
      : n.replace(/(\d{2})(\d{5})(\d{0,4})/, '($1) $2-$3');
    atualizar('contato', f);
  };

  const handleCepChange = async (valor: string) => {
    const raw = valor.replace(/\D/g, '').slice(0, 8);
    const formatado = raw.length > 5 ? `${raw.slice(0, 5)}-${raw.slice(5)}` : raw;

    let logr = form.logradouro;
    let bai = form.bairro;
    let cid = form.cidade;
    let est = form.estado;
    let comp = form.complemento;

    if (raw.length === 8) {
      setBuscandoCep(true);
      setCepMensagem(null);
      try {
        const dados = await buscarEnderecoPorCep(raw);
        if (dados && !dados.erro) {
          logr = (dados.logradouro || '').toUpperCase();
          bai = (dados.bairro || '').toUpperCase();
          cid = (dados.localidade || '').toUpperCase();
          est = (dados.uf || 'GO').toUpperCase();
          if (dados.complemento && !comp) {
            comp = dados.complemento.toUpperCase();
          }
          setCepMensagem({ tipo: 'sucesso', texto: `✓ ${dados.localidade}/${dados.uf} localizado!` });
          setTimeout(() => {
            numeroInputRef.current?.focus();
          }, 100);
        } else {
          setCepMensagem({ tipo: 'erro', texto: 'CEP não encontrado. Preencha manualmente.' });
        }
      } catch {
        setCepMensagem({ tipo: 'erro', texto: 'Falha ao consultar CEP. Preencha manualmente.' });
      } finally {
        setBuscandoCep(false);
      }
    } else {
      setCepMensagem(null);
    }

    const endFormatado = formatarEnderecoCompleto({
      logradouro: logr,
      numero: form.numero,
      complemento: comp,
      bairro: bai,
      cidade: cid,
      estado: est,
      cep: formatado
    });

    setForm(f => ({
      ...f,
      cep: formatado,
      logradouro: logr,
      bairro: bai,
      cidade: cid,
      estado: est,
      complemento: comp,
      endereco: endFormatado
    }));
  };

  const atualizarEnderecoParte = (campo: string, valor: string) => {
    setForm(prev => {
      const atualizado = { ...prev, [campo]: valor };
      atualizado.endereco = formatarEnderecoCompleto({
        logradouro: atualizado.logradouro,
        numero: atualizado.numero,
        complemento: atualizado.complemento,
        bairro: atualizado.bairro,
        cidade: atualizado.cidade,
        estado: atualizado.estado,
        cep: atualizado.cep
      });
      return atualizado;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (salvandoRef.current) return;
    if (!form.nome.trim() || !form.cpf.trim() || (!isCadastroEnxuto && !form.contato.trim())) {
      alert(isCadastroEnxuto ? 'Nome e CPF são obrigatórios.' : 'Nome, CPF e Contato são obrigatórios.');
      return;
    }

    const cleanCpf = form.cpf.replace(/\D/g, '');
    if (cleanCpf) {
      const existeCpf = clientes.some(c => 
        c.cpf && c.cpf.replace(/\D/g, '') === cleanCpf && 
        (!clienteEditando || c.id !== clienteEditando.id)
      );
      if (existeCpf) {
        alert('Este CPF já está cadastrado para outro cliente nesta empresa.');
        return;
      }
    }

    salvandoRef.current = true;
    setSalvando(true);
    try {
      const payload = isCadastroEnxuto
        ? {
            nome: form.nome.trim().toUpperCase(),
            cpf: form.cpf.trim(),
            contato: form.contato.trim(),
            despachanteIndicador: form.despachanteIndicador.trim().toUpperCase(),
            rg: form.rg.trim().toUpperCase(),
            dataNascimento: form.dataNascimento,
            nomePai: form.nomePai.trim().toUpperCase(),
            nomeMae: form.nomeMae.trim().toUpperCase(),
            documentoPessoalUrl: form.documentoPessoalUrl,
            senhaGov: '',
            filiadoProTiro: false,
            clubeFiliado: '',
            observacoes: '',
            endereco: '',
          }
        : {
        nome: form.nome.trim().toUpperCase(),
        cpf: form.cpf.trim(),
        contato: form.contato.trim(),
        email: form.email.trim().toLowerCase(),
        senhaGov: form.senhaGov.trim(),
        filiadoProTiro: form.filiadoProTiro,
        clubeFiliado: form.filiadoProTiro ? '' : form.clubeFiliado.trim().toUpperCase(),
        observacoes: form.observacoes.trim(),
        acordoComercial: form.acordoComercial.trim(),
        endereco: form.endereco.trim().toUpperCase(),
        cep: form.cep.trim(),
        logradouro: form.logradouro.trim().toUpperCase(),
        numero: form.numero.trim().toUpperCase(),
        complemento: form.complemento.trim().toUpperCase(),
        bairro: form.bairro.trim().toUpperCase(),
        cidade: form.cidade.trim().toUpperCase(),
        estado: form.estado.trim().toUpperCase(),
        numeroCr: form.numeroCr.trim().toUpperCase(),
        vencimentoCr: form.vencimentoCr,
        numeroCrIbama: form.numeroCrIbama.trim().toUpperCase(),
        vencimentoCrIbama: form.vencimentoCrIbama,
        crUrl: form.crUrl,
        crIbamaUrl: form.crIbamaUrl,
        documentoPessoalUrl: form.documentoPessoalUrl,
        crEmRenovacao: form.crEmRenovacao,
        crIbamaEmRenovacao: form.crIbamaEmRenovacao,
        rg: form.rg.trim().toUpperCase(),
        dataNascimento: form.dataNascimento,
        nomePai: form.nomePai.trim().toUpperCase(),
        nomeMae: form.nomeMae.trim().toUpperCase(),
        crTiroDesportivo: form.crTiroDesportivo,
        crCaca: form.crCaca,
        crColecionamento: form.crColecionamento,
        atiradorNivel: form.crTiroDesportivo && form.atiradorNivel !== '' ? Number(form.atiradorNivel) : null,
        responsavelId: form.responsavelId || undefined,
        ignorarMensagensAlertas: form.ignorarMensagensAlertas,
      };

      if (clienteEditando) {
        await atualizarCliente(clienteEditando.id, payload, clienteEditando.empresaId);
      } else {
        await criarCliente(payload);
      }
      onFechar();
    } catch (err: any) {
      alert(err?.message || 'Erro ao salvar o cliente');
      salvandoRef.current = false;
      setSalvando(false);
    }
  };

  if (isCadastroEnxuto) {
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onFechar} />
        <div className={`card w-full max-w-lg shadow-2xl relative z-10 animate-scale-up max-h-[90vh] overflow-y-auto border ${isInstrutor ? 'border-amber-500/20' : 'border-purple-500/20'}`}>
          <button
            onClick={onFechar}
            className="absolute top-4 right-4 text-gray-400 hover:text-white transition-colors"
          >
            <X size={20} />
          </button>

          <div className="mb-6">
            <span className={`text-[10px] font-black uppercase tracking-widest ${isInstrutor ? 'text-amber-400' : 'text-purple-400'}`}>
              {isInstrutor ? 'Cadastro Rápido • Aluno / Candidato (IAT)' : 'Cadastro Rápido • Avaliação Psicológica PF'}
            </span>
            <h2 className="text-xl font-bold text-white mt-0.5">
              {clienteEditando
                ? (isInstrutor ? 'Editar Aluno / Candidato' : 'Editar Candidato / Cliente')
                : (isInstrutor ? 'Novo Aluno / Candidato' : 'Novo Candidato / Cliente')}
            </h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <LeitorDocumentoPessoalCard
              documentoPessoalUrl={form.documentoPessoalUrl}
              nomeClienteAtual={form.nome}
              accent={isInstrutor ? 'amber' : 'purple'}
              modoEnxuto
              onDocumentoExtraido={handleDocumentoExtraido}
              onAlterarAnexo={(novo) => atualizar('documentoPessoalUrl', novo)}
            />

            {avisoCpfDuplicadoDoc && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-300 font-medium">
                {avisoCpfDuplicadoDoc}
              </div>
            )}

            <div>
              <label className="label label-required">Nome Completo</label>
              <input
                type="text"
                className="input uppercase"
                autoFocus
                placeholder="NOME COMPLETO DO CANDIDATO"
                value={form.nome}
                onChange={e => atualizar('nome', e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label label-required">CPF</label>
                <input
                  type="text"
                  className="input"
                  placeholder="000.000.000-00"
                  value={form.cpf}
                  onChange={e => handleCPF(e.target.value)}
                />
              </div>
              <div>
                <label className="label">Contato / WhatsApp (Opcional)</label>
                <input
                  type="tel"
                  className="input"
                  placeholder="(00) 00000-0000"
                  value={form.contato}
                  onChange={e => handleTelefone(e.target.value)}
                />
              </div>
            </div>

            <div className="flex gap-3 pt-4">
              <button type="button" onClick={onFechar} className="btn-ghost flex-1">Cancelar</button>
              <button
                type="submit"
                disabled={salvando}
                className={`btn-primary flex-1 ${isInstrutor ? 'bg-amber-600 hover:bg-amber-500' : 'bg-purple-600 hover:bg-purple-500'}`}
              >
                <Save size={16} /> {salvando ? 'Salvando...' : isInstrutor ? 'Salvar Aluno' : 'Salvar Cliente'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onFechar} />
      
      <div className="card w-full max-w-lg shadow-2xl relative z-10 animate-scale-up max-h-[90vh] overflow-y-auto">
        <button
          onClick={onFechar}
          className="absolute top-4 right-4 text-gray-400 hover:text-white transition-colors"
        >
          <X size={20} />
        </button>

        <h2 className="text-xl font-bold text-white mb-6">
          {clienteEditando ? 'Editar Cliente' : 'Novo Cliente'}
        </h2>

        <form onSubmit={handleSubmit} className="space-y-4">
          <LeitorDocumentoPessoalCard
            documentoPessoalUrl={form.documentoPessoalUrl}
            nomeClienteAtual={form.nome}
            accent="blue"
            onDocumentoExtraido={handleDocumentoExtraido}
            onAlterarAnexo={(novo) => atualizar('documentoPessoalUrl', novo)}
          />

          {avisoCpfDuplicadoDoc && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-300 font-medium">
              {avisoCpfDuplicadoDoc}
            </div>
          )}

          <div>
            <label className="label label-required">Nome Completo</label>
            <input type="text" className="input uppercase" autoFocus
              value={form.nome} onChange={e => atualizar('nome', e.target.value)} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label label-required">CPF</label>
              <input type="text" className="input"
                value={form.cpf} onChange={e => handleCPF(e.target.value)} />
            </div>
            <div>
              <label className="label label-required">Contato (WhatsApp)</label>
              <input type="tel" className="input"
                value={form.contato} onChange={e => handleTelefone(e.target.value)} />
            </div>
          </div>

          <div>
            <label className="label">E-mail</label>
            <input type="email" className="input" placeholder="exemplo@gmail.com"
              value={form.email} onChange={e => atualizar('email', e.target.value)} />
          </div>

          <div>
            <label className="label">Senha GOV.br</label>
            <div className="relative">
              <input type={mostrarSenha ? 'text' : 'password'} className="input pr-10"
                value={form.senhaGov} onChange={e => atualizar('senhaGov', e.target.value)} />
              <button type="button" onClick={() => setMostrarSenha(!mostrarSenha)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white">
                {mostrarSenha ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {usuario?.tipoConta === 'empresa' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-brand-dark-3/30 p-3.5 rounded-xl border border-brand-dark-5">
              <div>
                <label className="label">Despachante Responsável</label>
                <select 
                  className="w-full bg-brand-dark-3 border border-brand-dark-5 focus:border-brand-blue/50 rounded-lg px-3 py-2 text-sm text-gray-200 outline-none transition-colors"
                  value={form.responsavelId} 
                  onChange={e => {
                    const val = e.target.value;
                    setForm(f => ({
                      ...f,
                      responsavelId: val
                    }));
                  }}
                >
                  <option value="">Nenhum (Disponível para todos)</option>
                  {usuarios.map(u => (
                    <option key={u.id} value={u.id}>
                      {u.nome}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col justify-end">
                <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-gray-300 font-medium py-2.5">
                  <input 
                    type="checkbox"
                    checked={form.ignorarMensagensAlertas} 
                    onChange={e => atualizar('ignorarMensagensAlertas', e.target.checked)}
                    className="rounded border-brand-dark-5 bg-brand-dark-4 text-brand-blue focus:ring-0 w-4 h-4" 
                  />
                  <span>Silenciar Alertas (WhatsApp)</span>
                </label>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">RG</label>
              <input type="text" className="input uppercase" placeholder="Ex: 1234567 DGPC GO"
                value={form.rg} onChange={e => atualizar('rg', e.target.value)} />
            </div>
            <div>
              <label className="label">Data de Nascimento</label>
              <input type="date" className="input"
                value={form.dataNascimento} onChange={e => atualizar('dataNascimento', e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Nome do Pai</label>
              <input type="text" className="input uppercase" placeholder="Nome do pai (opcional)"
                value={form.nomePai} onChange={e => atualizar('nomePai', e.target.value)} />
            </div>
            <div>
              <label className="label">Nome da Mãe</label>
              <input type="text" className="input uppercase" placeholder="Nome da mãe (opcional)"
                value={form.nomeMae} onChange={e => atualizar('nomeMae', e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Nº CR (Exército/PF)</label>
              <input type="text" className="input uppercase"
                value={form.numeroCr} onChange={e => atualizar('numeroCr', e.target.value)} />
            </div>
            <div>
              <label className="label">Vencimento CR</label>
              <input type="date" className="input"
                value={form.vencimentoCr} onChange={e => atualizar('vencimentoCr', e.target.value)} />
              <div className="flex items-center gap-1.5 mt-1.5">
                <input type="checkbox" id="crEmRenovacao"
                  checked={form.crEmRenovacao} onChange={e => atualizar('crEmRenovacao', e.target.checked)}
                  className="rounded border-brand-dark-5 bg-brand-dark-4 text-brand-blue focus:ring-0 w-3 h-3" />
                <label htmlFor="crEmRenovacao" className="text-[10px] text-gray-400 cursor-pointer select-none">
                  Aguardando PF/Exército
                </label>
              </div>
            </div>
          </div>

          <div className="bg-brand-dark-3 p-3.5 rounded-xl border border-brand-dark-5 space-y-3">
            <label className="label text-[10px] font-black uppercase tracking-wider text-gray-500">Atividades Apostiladas (CR)</label>
            <div className="grid grid-cols-3 gap-2">
              <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-gray-300 font-medium">
                <input type="checkbox"
                  checked={form.crTiroDesportivo} onChange={e => {
                    atualizar('crTiroDesportivo', e.target.checked);
                    if (!e.target.checked) atualizar('atiradorNivel', '');
                  }}
                  className="rounded border-brand-dark-5 bg-brand-dark-4 text-brand-blue focus:ring-0 w-4 h-4" />
                Tiro Desp.
              </label>
              <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-gray-300 font-medium">
                <input type="checkbox"
                  checked={form.crCaca} onChange={e => atualizar('crCaca', e.target.checked)}
                  className="rounded border-brand-dark-5 bg-brand-dark-4 text-brand-blue focus:ring-0 w-4 h-4" />
                Caça
              </label>
              <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-gray-300 font-medium">
                <input type="checkbox"
                  checked={form.crColecionamento} onChange={e => atualizar('crColecionamento', e.target.checked)}
                  className="rounded border-brand-dark-5 bg-brand-dark-4 text-brand-blue focus:ring-0 w-4 h-4" />
                Colecionam.
              </label>
            </div>

            {form.crTiroDesportivo && (
              <div className="pt-3 border-t border-brand-dark-5 flex items-center justify-between gap-4">
                <label className="label text-[11px] font-bold text-gray-400">Nível do Atirador</label>
                <div className="flex gap-4">
                  {[1, 2, 3].map(n => (
                    <label key={n} className="flex items-center gap-1.5 cursor-pointer text-xs text-gray-300 font-medium">
                      <input type="radio" name="atiradorNivel"
                        value={n} checked={Number(form.atiradorNivel) === n}
                        onChange={e => atualizar('atiradorNivel', Number(e.target.value))}
                        className="bg-brand-dark-4 border-brand-dark-5 text-brand-blue focus:ring-0 w-4 h-4" />
                      Nível {n}
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="-mt-1 mb-2">
            <label className="label">Anexo do CR Exército (PDF/Imagem)</label>
            <div className="flex items-center gap-3">
              <input type="file" accept="application/pdf,image/*" className="hidden" id="cr-attachment"
                onChange={async e => {
                  const file = e.target.files?.[0];
                  if (file) {
                    try {
                      const base64 = await fileToBase64(file);
                      atualizar('crUrl', base64);
                    } catch (err) {
                      console.error(err);
                      alert('Erro ao carregar o arquivo.');
                    }
                  }
                }} />
              <label htmlFor="cr-attachment" className="btn-ghost flex items-center gap-2 cursor-pointer text-xs h-10 border border-brand-dark-5 rounded-lg px-3">
                <Upload size={14} /> {form.crUrl ? 'Alterar Anexo' : 'Anexar Documento'}
              </label>
              <button
                type="button"
                onClick={() => setCameraModalConfig({ isOpen: true, campo: 'crUrl', label: 'CR Exército' })}
                className="btn-ghost flex items-center gap-2 text-xs h-10 border border-brand-dark-5 rounded-lg px-3 hover:bg-brand-blue/10 hover:border-brand-blue/30"
              >
                <Camera size={14} /> Tirar Foto
              </button>
              {form.crUrl && (
                <>
                  <button type="button" onClick={() => visualizarDocumentoBase64(form.crUrl, `CR-${form.numeroCr || 'exercito'}`)}
                    className="text-brand-blue hover:text-brand-blue-light text-xs font-semibold">
                    Visualizar
                  </button>
                  <button type="button" onClick={() => atualizar('crUrl', '')}
                    className="text-red-400 hover:text-red-300 text-xs font-semibold">
                    Remover
                  </button>
                </>
              )}
            </div>
            {form.crUrl && <span className="text-[10px] text-brand-green font-bold block mt-1">✓ Documento anexado</span>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Nº CR IBAMA</label>
              <input type="text" className="input uppercase"
                value={form.numeroCrIbama} onChange={e => atualizar('numeroCrIbama', e.target.value)} />
            </div>
            <div>
              <label className="label">Vencimento CR IBAMA</label>
              <input type="date" className="input"
                value={form.vencimentoCrIbama} onChange={e => atualizar('vencimentoCrIbama', e.target.value)} />
              <div className="flex items-center gap-1.5 mt-1.5">
                <input type="checkbox" id="crIbamaEmRenovacao"
                  checked={form.crIbamaEmRenovacao} onChange={e => atualizar('crIbamaEmRenovacao', e.target.checked)}
                  className="rounded border-brand-dark-5 bg-brand-dark-4 text-brand-blue focus:ring-0 w-3 h-3" />
                <label htmlFor="crIbamaEmRenovacao" className="text-[10px] text-gray-400 cursor-pointer select-none">
                  Aguardando PF/IBAMA
                </label>
              </div>
            </div>
          </div>
          <div className="-mt-1 mb-2">
            <label className="label">Anexo do CR IBAMA (PDF/Imagem)</label>
            <div className="flex items-center gap-3">
              <input type="file" accept="application/pdf,image/*" className="hidden" id="cr-ibama-attachment"
                onChange={async e => {
                  const file = e.target.files?.[0];
                  if (file) {
                    try {
                      const base64 = await fileToBase64(file);
                      atualizar('crIbamaUrl', base64);
                    } catch (err) {
                      console.error(err);
                      alert('Erro ao carregar o arquivo.');
                    }
                  }
                }} />
              <label htmlFor="cr-ibama-attachment" className="btn-ghost flex items-center gap-2 cursor-pointer text-xs h-10 border border-brand-dark-5 rounded-lg px-3">
                <Upload size={14} /> {form.crIbamaUrl ? 'Alterar Anexo' : 'Anexar Documento'}
              </label>
              <button
                type="button"
                onClick={() => setCameraModalConfig({ isOpen: true, campo: 'crIbamaUrl', label: 'CR IBAMA' })}
                className="btn-ghost flex items-center gap-2 text-xs h-10 border border-brand-dark-5 rounded-lg px-3 hover:bg-brand-blue/10 hover:border-brand-blue/30"
              >
                <Camera size={14} /> Tirar Foto
              </button>
              {form.crIbamaUrl && (
                <>
                  <button type="button" onClick={() => visualizarDocumentoBase64(form.crIbamaUrl, `CR-IBAMA-${form.numeroCrIbama || 'ibama'}`)}
                    className="text-brand-blue hover:text-brand-blue-light text-xs font-semibold">
                    Visualizar
                  </button>
                  <button type="button" onClick={() => atualizar('crIbamaUrl', '')}
                    className="text-red-400 hover:text-red-300 text-xs font-semibold">
                    Remover
                  </button>
                </>
              )}
            </div>
            {form.crIbamaUrl && <span className="text-[10px] text-brand-green font-bold block mt-1">✓ Documento anexado</span>}
          </div>

          <div>
            <label className="label">Clube de Tiro e Caça Filiado</label>
            <div className="relative">
              <input type="text" className="input uppercase"
                value={form.clubeFiliadoText}
                onChange={e => atualizarClube(e.target.value)}
                placeholder={clubeParceiroNome ? `Ex: ${clubeParceiroNome}` : "Digite o clube de tiro (opcional)"}
                onFocus={() => setFocoClube(true)}
                onBlur={() => setTimeout(() => setFocoClube(false), 200)}
              />

              {focoClube && (
                <div className="absolute left-0 top-[50px] z-50 w-full bg-brand-dark-3 border border-brand-dark-5 rounded-xl shadow-2xl overflow-hidden animate-fade-in">
                  <div className="max-h-40 overflow-y-auto">
                    {[
                      ...(clubeParceiroNome ? [clubeParceiroNome] : []),
                      ...clubesRegistrados.filter(c => !clubeParceiroNome || c.toUpperCase() !== clubeParceiroNome.toUpperCase())
                    ]
                      .filter(c => c.toUpperCase().includes(form.clubeFiliadoText.toUpperCase()) || form.clubeFiliadoText === '')
                      .map(clube => (
                        <div
                          key={clube}
                          onClick={() => atualizarClube(clube)}
                          className="px-4 py-2.5 border-b border-brand-dark-5 hover:bg-brand-blue/20 cursor-pointer transition-colors text-sm text-white font-medium"
                        >
                          {clube}
                        </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
          
          <div>
            <label className="label">Endereço Completo</label>
            <textarea 
              className="input h-20 py-3 resize-none uppercase"
              placeholder="Rua, número, bairro, CEP, cidade-UF..."
              value={form.endereco}
              onChange={e => atualizar('endereco', e.target.value)}
            />
          </div>
          
          <div>
            <label className="label">Acordo Comercial / Combinados Financeiros</label>
            <textarea 
              className="input min-h-[80px] py-3 resize-none border-amber-500/30 focus:border-amber-500"
              placeholder="Ex: Não cobrar por Autorização de Manejo, apenas por guias e taxas..."
              value={form.acordoComercial}
              onChange={e => atualizar('acordoComercial', e.target.value)}
            />
          </div>
          
          <div>
            <label className="label">Observações</label>
            <textarea 
              className="input min-h-[100px] py-3 resize-none"
              placeholder="Informações adicionais sobre o cliente..."
              value={form.observacoes}
              onChange={e => atualizar('observacoes', e.target.value)}
            />
          </div>

          <div className="flex gap-3 pt-4">
            <button type="button" onClick={onFechar} className="btn-ghost flex-1">Cancelar</button>
            <button type="submit" disabled={salvando} className="btn-primary flex-1">
              <Save size={16} /> {salvando ? 'Salvando...' : 'Salvar Cliente'}
            </button>
          </div>
        </form>
      </div>

      {cameraModalConfig && (
        <ModalUploadCelular
          isOpen={cameraModalConfig.isOpen}
          onClose={() => setCameraModalConfig(null)}
          onUploadSuccess={(base64) => {
            atualizar(cameraModalConfig.campo, base64);
            setCameraModalConfig(null);
          }}
          titulo={`Tirar Foto do ${cameraModalConfig.label}`}
        />
      )}
    </div>
  );
}
