import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../db/supabase';
import {
  User,
  FileText,
  CheckCircle2,
  Target,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
  HelpCircle,
  Check,
  Building2,
  UserCheck,
  Brain,
  Crosshair,
  Sparkles,
} from 'lucide-react';
import {
  PLANOS_COMERCIAIS,
  TipoPerfilLead,
  FrequenciaPlano,
  CodigoPlano,
  formatarMoedaBR,
  obterValorTotalPlano,
  obterValorMensalEquivalente,
  obterRotuloPerfil,
  obterPlanoPadraoPorPerfil,
} from '../constants/planosComerciais';

const PERFIS_VALIDOS: TipoPerfilLead[] = ['psicologa', 'instrutor', 'despachante', 'cac_individual'];
const FREQUENCIAS_VALIDAS: FrequenciaPlano[] = ['mensal', 'semestral', 'anual'];

export function PreCadastroPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const perfilInicialParam = searchParams.get('perfil') as TipoPerfilLead | null;
  const freqInicialParam = searchParams.get('freq') as FrequenciaPlano | null;
  const planoInicialParam = searchParams.get('plano') as CodigoPlano | null;

  const perfilInicial: TipoPerfilLead =
    perfilInicialParam && PERFIS_VALIDOS.includes(perfilInicialParam) ? perfilInicialParam : 'psicologa';

  const freqInicial: FrequenciaPlano =
    freqInicialParam && FREQUENCIAS_VALIDAS.includes(freqInicialParam) ? freqInicialParam : 'anual';

  const planoInicial: CodigoPlano =
    planoInicialParam && PLANOS_COMERCIAIS[planoInicialParam]
      ? planoInicialParam
      : obterPlanoPadraoPorPerfil(perfilInicial);

  const [step, setStep] = useState(1);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');

  // Formulário
  const [tipoUsuario, setTipoUsuario] = useState<TipoPerfilLead>(perfilInicial);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [cpf, setCpf] = useState('');
  const [contato, setContato] = useState('');
  const [plano, setPlano] = useState<CodigoPlano>(planoInicial);
  const [frequenciaPagamento, setFrequenciaPagamento] = useState<FrequenciaPlano>(freqInicial);
  const [pixCopiado, setPixCopiado] = useState(false);
  const [metodoPagamento, setMetodoPagamento] = useState<'pix' | 'cartao'>('pix');

  useEffect(() => {
    if (perfilInicialParam && PERFIS_VALIDOS.includes(perfilInicialParam)) {
      setTipoUsuario(perfilInicialParam);
      if (planoInicialParam && PLANOS_COMERCIAIS[planoInicialParam]) {
        setPlano(planoInicialParam);
      } else {
        setPlano(obterPlanoPadraoPorPerfil(perfilInicialParam));
      }
    }
    if (freqInicialParam && FREQUENCIAS_VALIDAS.includes(freqInicialParam)) {
      setFrequenciaPagamento(freqInicialParam);
    }
  }, [perfilInicialParam, planoInicialParam, freqInicialParam]);

  const planoAtualDef = PLANOS_COMERCIAIS[plano];
  const obterValorTotalFormatado = () => formatarMoedaBR(obterValorTotalPlano(plano, frequenciaPagamento));
  const obterValorMensalEquivFormatado = () => formatarMoedaBR(obterValorMensalEquivalente(plano, frequenciaPagamento));

  // Máscaras de digitação
  const formatarCPF = (val: string) => {
    const limpo = val.replace(/\D/g, '');
    if (limpo.length <= 11) {
      if (limpo.length <= 3) return limpo;
      if (limpo.length <= 6) return `${limpo.slice(0, 3)}.${limpo.slice(3)}`;
      if (limpo.length <= 9) return `${limpo.slice(0, 3)}.${limpo.slice(3, 6)}.${limpo.slice(6)}`;
      return `${limpo.slice(0, 3)}.${limpo.slice(3, 6)}.${limpo.slice(6, 9)}-${limpo.slice(9, 11)}`;
    } else {
      if (limpo.length <= 12) {
        return `${limpo.slice(0, 2)}.${limpo.slice(2, 5)}.${limpo.slice(5, 8)}/${limpo.slice(8)}`;
      }
      return `${limpo.slice(0, 2)}.${limpo.slice(2, 5)}.${limpo.slice(5, 8)}/${limpo.slice(8, 12)}-${limpo.slice(12, 14)}`;
    }
  };

  const formatarTelefone = (val: string) => {
    const limpo = val.replace(/\D/g, '');
    if (limpo.length === 0) return '';
    if (limpo.length <= 2) return `(${limpo}`;
    if (limpo.length <= 6) return `(${limpo.slice(0, 2)}) ${limpo.slice(2)}`;
    if (limpo.length <= 10) return `(${limpo.slice(0, 2)}) ${limpo.slice(2, 6)}-${limpo.slice(6)}`;
    return `(${limpo.slice(0, 2)}) ${limpo.slice(2, 7)}-${limpo.slice(7, 11)}`;
  };

  const handleCpfChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setCpf(formatarCPF(e.target.value));
  };

  const handleTelefoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setContato(formatarTelefone(e.target.value));
  };

  const handleTipoUsuarioSelection = (tipo: TipoPerfilLead) => {
    setTipoUsuario(tipo);
    setPlano(obterPlanoPadraoPorPerfil(tipo));
  };

  // Validações por etapa
  const validarPasso = () => {
    setErro('');
    if (step === 1) {
      if (!tipoUsuario) {
        setErro('Por favor, selecione seu tipo de perfil.');
        return false;
      }
    } else if (step === 2) {
      if (!nome.trim() || nome.trim().split(' ').length < 2) {
        setErro('Por favor, insira seu nome completo (nome e sobrenome).');
        return false;
      }
      if (!email.trim() || !email.includes('@') || !email.includes('.')) {
        setErro('Por favor, insira um e-mail válido.');
        return false;
      }
      if (!email.toLowerCase().trim().endsWith('@gmail.com')) {
        setErro('Atenção: O e-mail cadastrado deve ser obrigatoriamente uma conta do Gmail (@gmail.com).');
        return false;
      }
    } else if (step === 3) {
      const docLimpo = cpf.replace(/\D/g, '');
      if (tipoUsuario === 'cac_individual') {
        if (docLimpo.length !== 11) {
          setErro('Por favor, insira um CPF válido com 11 dígitos.');
          return false;
        }
      } else {
        if (docLimpo.length !== 11 && docLimpo.length !== 14) {
          setErro('Por favor, insira um CPF (11 dígitos) ou CNPJ (14 dígitos) válido.');
          return false;
        }
      }
      const telefoneLimpo = contato.replace(/\D/g, '');
      if (telefoneLimpo.length < 10 || telefoneLimpo.length > 11) {
        setErro('Por favor, insira um número de telefone com DDD válido.');
        return false;
      }
    }
    return true;
  };

  const avancar = async () => {
    if (carregando) return;
    if (!validarPasso()) return;

    if (step === 2) {
      const emailLimpo = email.toLowerCase().trim();
      if (emailLimpo) {
        setCarregando(true);
        setErro('');
        try {
          const { data: leadEmailExistente, error: errLeadEmail } = await supabase
            .from('leads_pre_cadastro')
            .select('status')
            .ilike('email', emailLimpo)
            .in('status', ['pendente', 'contatado', 'ativado'])
            .limit(1);

          if (errLeadEmail) throw errLeadEmail;
          if (leadEmailExistente && leadEmailExistente.length > 0) {
            setErro('Este e-mail já possui um pré-cadastro ativo ou pendente no portal.');
            setCarregando(false);
            return;
          }

          const { data: usuarioEmailExistente, error: errUserEmail } = await supabase
            .from('usuarios_autorizados')
            .select('id')
            .ilike('email', emailLimpo)
            .limit(1);

          if (errUserEmail) throw errUserEmail;
          if (usuarioEmailExistente && usuarioEmailExistente.length > 0) {
            setErro('Este e-mail já está cadastrado em uma conta ativa no portal.');
            setCarregando(false);
            return;
          }
        } catch (err) {
          console.error(err);
          setErro('Erro ao verificar disponibilidade do e-mail. Tente novamente.');
          setCarregando(false);
          return;
        }
        setCarregando(false);
      }
    }

    if (step === 3) {
      const docLimpo = cpf.replace(/\D/g, '');
      if (docLimpo) {
        setCarregando(true);
        setErro('');
        try {
          const { data: leadExistente, error: errLead } = await supabase
            .from('leads_pre_cadastro')
            .select('status')
            .eq('cpf', docLimpo)
            .in('status', ['pendente', 'contatado', 'ativado'])
            .limit(1);

          if (errLead) throw errLead;
          if (leadExistente && leadExistente.length > 0) {
            setErro('Este CPF/CNPJ já possui um pré-cadastro ativo ou pendente.');
            setCarregando(false);
            return;
          }

          const { data: usuarioExistente, error: errUser } = await supabase
            .from('usuarios_autorizados')
            .select('id')
            .or(`cpf.eq.${docLimpo},cpf.eq.${cpf}`)
            .limit(1);

          if (errUser) throw errUser;
          if (usuarioExistente && usuarioExistente.length > 0) {
            setErro('Este CPF/CNPJ já está cadastrado em uma conta ativa.');
            setCarregando(false);
            return;
          }
        } catch (err) {
          console.error(err);
          setErro('Erro ao verificar CPF/CNPJ duplicado. Tente novamente.');
          setCarregando(false);
          return;
        }
        setCarregando(false);
      }
    }

    setStep((prev) => prev + 1);
  };

  const voltar = () => {
    setErro('');
    setStep((prev) => prev - 1);
  };

  const enviarCadastro = async () => {
    setErro('');
    setCarregando(true);

    try {
      const docLimpo = cpf.replace(/\D/g, '');
      const emailLimpo = email.toLowerCase().trim();

      const { data: leadExistente, error: errLead } = await supabase
        .from('leads_pre_cadastro')
        .select('status, cpf, email')
        .or(`cpf.eq.${docLimpo},email.ilike.${emailLimpo}`)
        .in('status', ['pendente', 'contatado', 'ativado'])
        .limit(1);

      if (errLead) throw errLead;
      if (leadExistente && leadExistente.length > 0) {
        setErro('Este CPF/CNPJ ou e-mail já possui um pré-cadastro ativo ou pendente.');
        setCarregando(false);
        return;
      }

      const { data: usuarioExistente, error: errUser } = await supabase
        .from('usuarios_autorizados')
        .select('id')
        .or(`cpf.eq.${docLimpo},cpf.eq.${cpf},email.ilike.${emailLimpo}`)
        .limit(1);

      if (errUser) throw errUser;
      if (usuarioExistente && usuarioExistente.length > 0) {
        setErro('Este CPF/CNPJ ou e-mail já está cadastrado em uma conta ativa.');
        setCarregando(false);
        return;
      }

      const { error } = await supabase.from('leads_pre_cadastro').insert([
        {
          nome: nome.toUpperCase(),
          cpf: docLimpo,
          email: emailLimpo,
          contato: contato.replace(/\D/g, ''),
          plano,
          tipo_usuario: tipoUsuario,
          frequencia_pagamento: frequenciaPagamento,
          status: 'pendente',
        },
      ]);

      if (error) {
        throw error;
      }

      const nomeFormatado = nome.toUpperCase();
      const tipoUsuarioFormatado = obterRotuloPerfil(tipoUsuario);

      await supabase.from('notificacoes_sistema').insert([
        {
          titulo: '🎯 Novo Pré-Cadastro Recebido',
          mensagem: `O cliente ${nomeFormatado} se pré-cadastrou no plano ${plano} (${frequenciaPagamento}) como ${tipoUsuarioFormatado}.`,
          tipo: 'info',
          link: '/portal-admin?tab=leads',
          empresa_id: '00000000-0000-0000-0000-000000000001',
        },
      ]);

      try {
        await supabase.functions.invoke('enviar-push-imediato', {
          body: {
            empresa_id: '00000000-0000-0000-0000-000000000001',
            titulo: '🎯 Novo Pré-Cadastro',
            mensagem: `${nomeFormatado} se cadastrou no plano ${plano} (${frequenciaPagamento}) como ${tipoUsuarioFormatado}.`,
            link: '/portal-admin?tab=leads',
          },
        });
      } catch (pushErr) {
        console.warn('Erro ao disparar push imediato:', pushErr);
      }

      setStep(6);
    } catch (err: any) {
      console.error('Erro ao salvar pré-cadastro:', err);
      setErro('Ocorreu um erro ao salvar seu cadastro. Por favor, tente novamente ou fale com o suporte.');
    } finally {
      setCarregando(false);
    }
  };

  const rotuloPerfil = obterRotuloPerfil(tipoUsuario);
  const setupIsento = frequenciaPagamento === 'anual' || planoAtualDef.valorSetup === 0;

  return (
    <div className="min-h-screen bg-brand-dark flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      {/* Elementos visuais de fundo */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -left-40 w-80 h-80 rounded-full bg-brand-blue/10 blur-3xl animate-pulse-slow" />
        <div className="absolute top-1/4 -right-24 w-72 h-72 rounded-full bg-purple-600/10 blur-3xl" />
        <div className="absolute -bottom-40 left-1/4 w-80 h-80 rounded-full bg-brand-green/10 blur-3xl animate-pulse-slow" />
      </div>

      <div className="w-full max-w-3xl z-10">
        {/* Cabeçalho */}
        <div className="text-center mb-7">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 text-xs text-gray-400 hover:text-white transition-colors mb-3"
          >
            <ArrowLeft size={13} /> Voltar para o site inicial
          </button>
          <h1 className="text-3xl font-black text-white tracking-tight flex items-center justify-center gap-2">
            <Target className="text-brand-green w-8 h-8" />
            PORTAL G-CAC
          </h1>
          <p className="text-gray-400 text-sm mt-1">Pré-Cadastro e Seleção de Plano de Licenciamento</p>
        </div>

        {/* Card Principal */}
        <div className="card border border-brand-dark-5 bg-brand-dark-3/90 backdrop-blur-md shadow-2xl relative">
          {/* Barra de Progresso (Passos 1 a 5) */}
          {step <= 5 && (
            <div className="mb-8">
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs text-gray-500 font-bold uppercase tracking-wider">Etapa {step} de 5</span>
                <span className="text-xs text-brand-green font-bold uppercase tracking-wider">
                  {step === 1 && 'Tipo de Perfil'}
                  {step === 2 && 'Identificação'}
                  {step === 3 && 'Contato'}
                  {step === 4 && 'Escolha de Plano'}
                  {step === 5 && 'Confirmar Dados'}
                </span>
              </div>
              <div className="h-2 bg-brand-dark-4 rounded-full overflow-hidden flex gap-0.5">
                {[1, 2, 3, 4, 5].map((s) => (
                  <div
                    key={s}
                    className={`h-full transition-all duration-300 ${step >= s ? 'bg-brand-blue' : 'bg-brand-dark-5'} flex-1`}
                  />
                ))}
              </div>
            </div>
          )}

          {erro && (
            <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-sm rounded-xl p-4 mb-6 animate-fade-in text-center font-medium">
              {erro}
            </div>
          )}

          {/* ── ETAPA 1: Tipo de Perfil (4 Perfis com Destaque Psicólogo PF e IAT) ── */}
          {step === 1 && (
            <div className="space-y-6 animate-slide-up">
              <div className="text-center">
                <h2 className="text-xl font-bold text-white">Selecione o seu perfil de acesso</h2>
                <p className="text-gray-400 text-sm mt-1">
                  O sistema adapta automaticamente o painel, as ferramentas e o plano para a sua atividade.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                {/* Opção 1: Psicólogo Credenciado PF */}
                <div
                  onClick={() => handleTipoUsuarioSelection('psicologa')}
                  className={`border rounded-2xl p-5 cursor-pointer transition-all flex flex-col justify-between relative ${
                    tipoUsuario === 'psicologa'
                      ? 'border-purple-500 bg-purple-500/15 shadow-lg shadow-purple-900/30'
                      : 'border-brand-dark-5 bg-brand-dark-4 hover:border-purple-500/50'
                  }`}
                >
                  <span className="absolute top-3 right-3 text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/40">
                    Novo
                  </span>
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`p-3 rounded-xl border shrink-0 ${
                        tipoUsuario === 'psicologa'
                          ? 'bg-purple-500/20 border-purple-400/40 text-purple-300'
                          : 'bg-brand-dark-3 border-brand-dark-5 text-gray-400'
                      }`}
                    >
                      <Brain className="w-6 h-6" />
                    </div>
                    <div className="pr-10">
                      <h3 className="text-base font-extrabold text-white">Psicólogo Credenciado PF</h3>
                      <p className="text-xs text-gray-400 mt-1.5 leading-relaxed">
                        Agenda de laudos psicológicos PF, leitor de CNH/RG com IA, Pauta em PDF, financeiro da clínica e
                        até 2 recepções.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between mt-4 pt-3 border-t border-brand-dark-5/60">
                    <span className="text-xs font-black text-purple-300">R$ 59,90/mês</span>
                    {tipoUsuario === 'psicologa' && (
                      <span className="px-2.5 py-0.5 bg-purple-500/25 text-purple-200 rounded-full text-[10px] font-bold">
                        Selecionado
                      </span>
                    )}
                  </div>
                </div>

                {/* Opção 2: Instrutor de Tiro (IAT) */}
                <div
                  onClick={() => handleTipoUsuarioSelection('instrutor')}
                  className={`border rounded-2xl p-5 cursor-pointer transition-all flex flex-col justify-between relative ${
                    tipoUsuario === 'instrutor'
                      ? 'border-amber-500 bg-amber-500/15 shadow-lg shadow-amber-900/30'
                      : 'border-brand-dark-5 bg-brand-dark-4 hover:border-amber-500/50'
                  }`}
                >
                  <span className="absolute top-3 right-3 text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40">
                    Novo
                  </span>
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`p-3 rounded-xl border shrink-0 ${
                        tipoUsuario === 'instrutor'
                          ? 'bg-amber-500/20 border-amber-400/40 text-amber-300'
                          : 'bg-brand-dark-3 border-brand-dark-5 text-gray-400'
                      }`}
                    >
                      <Crosshair className="w-6 h-6" />
                    </div>
                    <div className="pr-10">
                      <h3 className="text-base font-extrabold text-white">Instrutor de Tiro (IAT)</h3>
                      <p className="text-xs text-gray-400 mt-1.5 leading-relaxed">
                        Laudos de capacidade técnica PF, clubes/taxas de pista, módulo completo de Cursos &amp; Turmas e
                        leitor de CNH/RG por IA.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between mt-4 pt-3 border-t border-brand-dark-5/60">
                    <span className="text-xs font-black text-amber-300">R$ 69,90/mês</span>
                    {tipoUsuario === 'instrutor' && (
                      <span className="px-2.5 py-0.5 bg-amber-500/25 text-amber-200 rounded-full text-[10px] font-bold">
                        Selecionado
                      </span>
                    )}
                  </div>
                </div>

                {/* Opção 3: Despachante Bélico */}
                <div
                  onClick={() => handleTipoUsuarioSelection('despachante')}
                  className={`border rounded-2xl p-5 cursor-pointer transition-all flex flex-col justify-between ${
                    tipoUsuario === 'despachante'
                      ? 'border-brand-blue bg-brand-blue/15 shadow-glow-blue'
                      : 'border-brand-dark-5 bg-brand-dark-4 hover:border-brand-blue/50'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`p-3 rounded-xl border shrink-0 ${
                        tipoUsuario === 'despachante'
                          ? 'bg-brand-blue/20 border-brand-blue-light/40 text-brand-blue-light'
                          : 'bg-brand-dark-3 border-brand-dark-5 text-gray-400'
                      }`}
                    >
                      <Building2 className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-base font-extrabold text-white">Despachante Bélico</h3>
                      <p className="text-xs text-gray-400 mt-1.5 leading-relaxed">
                        CRM completo, Ordens de Serviço, Orçamentos, Recibos, Radar de Vencimentos, Financeiro PJ e
                        WhatsApp IA.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between mt-4 pt-3 border-t border-brand-dark-5/60">
                    <span className="text-xs font-black text-brand-blue-light">A partir de R$ 79,90/mês</span>
                    {tipoUsuario === 'despachante' && (
                      <span className="px-2.5 py-0.5 bg-brand-blue/25 text-brand-blue-light rounded-full text-[10px] font-bold">
                        Selecionado
                      </span>
                    )}
                  </div>
                </div>

                {/* Opção 4: CAC Individual */}
                <div
                  onClick={() => handleTipoUsuarioSelection('cac_individual')}
                  className={`border rounded-2xl p-5 cursor-pointer transition-all flex flex-col justify-between ${
                    tipoUsuario === 'cac_individual'
                      ? 'border-brand-green bg-brand-green/15 shadow-glow'
                      : 'border-brand-dark-5 bg-brand-dark-4 hover:border-brand-green/50'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`p-3 rounded-xl border shrink-0 ${
                        tipoUsuario === 'cac_individual'
                          ? 'bg-brand-green/20 border-brand-green/40 text-brand-green'
                          : 'bg-brand-dark-3 border-brand-dark-5 text-gray-400'
                      }`}
                    >
                      <UserCheck className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-base font-extrabold text-white">Atirador / CAC Individual</h3>
                      <p className="text-xs text-gray-400 mt-1.5 leading-relaxed">
                        Acesso pessoal offline-first para organizar seu próprio acervo de armas, CR, CRAF, GTs e alertas
                        de vencimento.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between mt-4 pt-3 border-t border-brand-dark-5/60">
                    <span className="text-xs font-black text-brand-green">R$ 29,90/mês</span>
                    {tipoUsuario === 'cac_individual' && (
                      <span className="px-2.5 py-0.5 bg-brand-green/25 text-brand-green rounded-full text-[10px] font-bold">
                        Selecionado
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── ETAPA 2: Nome e E-mail ──────────────────────────────────────── */}
          {step === 2 && (
            <div className="space-y-6 animate-slide-up">
              <div className="text-center md:text-left">
                <h2 className="text-xl font-bold text-white flex items-center gap-2 justify-center md:justify-start">
                  <User className="text-brand-blue" /> Quem é você?
                </h2>
                <p className="text-gray-400 text-sm mt-1">
                  Perfil selecionado: <strong className="text-white">{rotuloPerfil}</strong>. Informe seu nome completo e
                  sua conta Gmail para login no portal.
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="label label-required text-lg md:text-sm">Nome Completo</label>
                  <input
                    type="text"
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    placeholder="Ex: Dra. Maria Silva ou João da Silva"
                    className="input py-3 text-base md:text-sm"
                    autoFocus
                  />
                </div>

                <div>
                  <label className="label label-required text-lg md:text-sm">Seu E-mail Google (@gmail.com)</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Ex: seuemail@gmail.com"
                    className="input py-3 text-base md:text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          {/* ── ETAPA 3: CPF e Telefone ──────────────────────────────────────── */}
          {step === 3 && (
            <div className="space-y-6 animate-slide-up">
              <div className="text-center md:text-left">
                <h2 className="text-xl font-bold text-white flex items-center gap-2 justify-center md:justify-start">
                  <FileText className="text-brand-blue" /> Documento &amp; Contato
                </h2>
                <p className="text-gray-400 text-sm mt-1">
                  Dados essenciais para ativação da sua licença e envio do seu Manual Personalizado pelo WhatsApp.
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="label label-required text-lg md:text-sm">
                    {tipoUsuario === 'cac_individual' ? 'CPF' : 'CPF ou CNPJ'}
                  </label>
                  <input
                    type="text"
                    value={cpf}
                    onChange={handleCpfChange}
                    maxLength={tipoUsuario === 'cac_individual' ? 14 : 18}
                    placeholder={
                      tipoUsuario === 'cac_individual'
                        ? '000.000.000-00'
                        : '000.000.000-00 ou 00.000.000/0000-00'
                    }
                    className="input py-3 text-base md:text-sm"
                    autoFocus
                  />
                </div>

                <div>
                  <label className="label label-required text-lg md:text-sm">WhatsApp de Contato</label>
                  <input
                    type="text"
                    value={contato}
                    onChange={handleTelefoneChange}
                    maxLength={15}
                    placeholder="(00) 90000-0000"
                    className="input py-3 text-base md:text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          {/* ── ETAPA 4: Escolha do Plano (Cenário A) ────────────────────────── */}
          {step === 4 && (
            <div className="space-y-6 animate-slide-up">
              <div className="text-center">
                <h2 className="text-xl font-bold text-white">
                  {tipoUsuario === 'psicologa' && 'Seu Plano como Psicólogo Credenciado PF'}
                  {tipoUsuario === 'instrutor' && 'Seu Plano como Instrutor de Tiro (IAT)'}
                  {tipoUsuario === 'cac_individual' && 'Seu Plano como Atirador / CAC Individual'}
                  {tipoUsuario === 'despachante' && 'Escolha o calibre ideal para seu escritório'}
                </h2>
                <p className="text-gray-400 text-sm mt-1">
                  Escolha a frequência de pagamento. No plano Anual você garante{' '}
                  <strong className="text-brand-green">15% de desconto + Setup Grátis</strong>.
                </p>
              </div>

              {/* Seletor de Frequência de Pagamento */}
              <div className="flex justify-center">
                <div className="bg-brand-dark-4 border border-brand-dark-5 p-1 rounded-2xl flex flex-wrap justify-center gap-1">
                  {(['mensal', 'semestral', 'anual'] as const).map((freq) => (
                    <button
                      key={freq}
                      type="button"
                      onClick={() => setFrequenciaPagamento(freq)}
                      className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                        frequenciaPagamento === freq
                          ? 'bg-brand-blue text-white shadow-lg'
                          : 'text-gray-400 hover:text-white'
                      }`}
                    >
                      {freq === 'mensal' && 'Mensal'}
                      {freq === 'semestral' && 'Semestral (-10%)'}
                      {freq === 'anual' && 'Anual (-15% • Setup Grátis)'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Exibição para Psicólogo PF, Instrutor IAT ou CAC (Plano Único do Perfil) */}
              {(tipoUsuario === 'psicologa' || tipoUsuario === 'instrutor' || tipoUsuario === 'cac_individual') && (
                <div
                  className={`border rounded-2xl p-6 ${
                    tipoUsuario === 'psicologa'
                      ? 'border-purple-500/60 bg-purple-500/10'
                      : tipoUsuario === 'instrutor'
                      ? 'border-amber-500/60 bg-amber-500/10'
                      : 'border-brand-green/60 bg-brand-green/10'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-brand-dark-5/60">
                    <div>
                      <span
                        className={`inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full mb-2 ${
                          tipoUsuario === 'psicologa'
                            ? 'bg-purple-500/25 text-purple-200'
                            : tipoUsuario === 'instrutor'
                            ? 'bg-amber-500/25 text-amber-200'
                            : 'bg-brand-green/25 text-brand-green'
                        }`}
                      >
                        <Sparkles size={11} />
                        {planoAtualDef.subtitulo}
                      </span>
                      <h3 className="text-xl font-black text-white">{planoAtualDef.nomeExibicao}</h3>
                      <p className="text-xs text-gray-300 mt-1">{planoAtualDef.descricaoCurta}</p>
                    </div>

                    <div className="sm:text-right shrink-0">
                      <div className="flex items-baseline sm:justify-end gap-1">
                        <span className="text-3xl font-black text-white">{obterValorMensalEquivFormatado()}</span>
                        <span className="text-xs text-gray-400">/mês</span>
                      </div>
                      {frequenciaPagamento !== 'mensal' && (
                        <span className="text-xs text-brand-green font-bold block mt-0.5">
                          Total {obterValorTotalFormatado()}/{frequenciaPagamento === 'semestral' ? 'semestre' : 'ano'}
                        </span>
                      )}
                    </div>
                  </div>

                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-5">
                    {planoAtualDef.destaques.map((item) => (
                      <li key={item} className="flex items-start gap-2 text-xs text-gray-200 leading-snug">
                        <Check
                          size={14}
                          className={`flex-shrink-0 mt-0.5 ${
                            tipoUsuario === 'psicologa'
                              ? 'text-purple-400'
                              : tipoUsuario === 'instrutor'
                              ? 'text-amber-400'
                              : 'text-brand-green'
                          }`}
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Exibição para Despachante (.357mag e .308win) */}
              {tipoUsuario === 'despachante' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                  {(['.357mag', '.308win'] as CodigoPlano[]).map((codigo) => {
                    const def = PLANOS_COMERCIAIS[codigo];
                    const selecionado = plano === codigo;
                    return (
                      <div
                        key={codigo}
                        onClick={() => setPlano(codigo)}
                        className={`border rounded-2xl p-5 cursor-pointer transition-all flex flex-col justify-between relative ${
                          selecionado
                            ? 'border-brand-blue bg-brand-blue/15 shadow-glow-blue'
                            : 'border-brand-dark-5 bg-brand-dark-4 hover:border-brand-blue/60'
                        }`}
                      >
                        {codigo === '.357mag' && (
                          <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-brand-blue text-white font-black text-[10px] uppercase tracking-widest px-3 py-0.5 rounded-full shadow-lg">
                            Mais Popular
                          </span>
                        )}

                        <div>
                          <div className="flex justify-between items-start">
                            <span className="bg-brand-blue text-white font-extrabold text-xs px-2.5 py-1 rounded-full uppercase tracking-wider">
                              {def.codigo}
                            </span>
                            {selecionado && (
                              <span className="w-5 h-5 bg-brand-blue rounded-full flex items-center justify-center text-white">
                                <Check size={12} strokeWidth={3} />
                              </span>
                            )}
                          </div>

                          <div className="my-3 text-center">
                            {def.imagem && (
                              <img src={def.imagem} alt={def.nomeExibicao} className="w-12 h-12 object-contain mx-auto mb-2" />
                            )}
                            <h3 className="text-lg font-black text-white">{def.nomeExibicao}</h3>
                            <p className="text-xs text-gray-400 mt-1">{def.subtitulo}</p>
                          </div>

                          <ul className="space-y-1.5 mb-4">
                            {def.destaques.slice(0, 4).map((d) => (
                              <li key={d} className="flex items-start gap-2 text-[11px] text-gray-300">
                                <Check size={13} className="text-brand-blue-light flex-shrink-0 mt-0.5" />
                                <span>{d}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="border-t border-brand-dark-5/60 pt-3">
                          <span className="text-2xl font-black text-white">
                            {formatarMoedaBR(obterValorMensalEquivalente(codigo, frequenciaPagamento))}
                          </span>
                          <span className="text-xs text-gray-500"> /mês</span>
                          {frequenciaPagamento !== 'mensal' && (
                            <span className="text-[11px] text-brand-green block font-bold mt-0.5">
                              Total {formatarMoedaBR(obterValorTotalPlano(codigo, frequenciaPagamento))}/
                              {frequenciaPagamento === 'semestral' ? 'semestre' : 'ano'}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Nota de Setup */}
              <div className="bg-brand-dark-4/60 border border-brand-dark-5/60 rounded-xl p-4 flex gap-3 items-start">
                <HelpCircle className="text-brand-blue flex-shrink-0 mt-0.5" size={18} />
                <p className="text-xs text-gray-300 leading-relaxed">
                  {planoAtualDef.valorSetup === 0 ? (
                    <>
                      <strong>Sem taxa de setup!</strong> Para o CAC Individual não há taxa de adesão; caso deseje,
                      oferecemos cadastro inicial opcional do seu acervo sob consulta.
                    </>
                  ) : setupIsento ? (
                    <>
                      <strong className="text-brand-green">Setup 100% GRÁTIS no plano Anual!</strong> Você economiza{' '}
                      <strong>{formatarMoedaBR(planoAtualDef.valorSetup)}</strong> de implantação, configuração inicial e
                      Manual em PDF personalizado com IA para sua equipe.
                    </>
                  ) : (
                    <>
                      Este plano conta com taxa única de implantação e treinamento (Setup + Manual PDF com IA) de{' '}
                      <strong className="text-white">{formatarMoedaBR(planoAtualDef.valorSetup)}</strong> — ou{' '}
                      <strong className="text-brand-green">100% ISENTO escolhendo o plano Anual</strong>.
                    </>
                  )}
                </p>
              </div>
            </div>
          )}

          {/* ── ETAPA 5: Resumo dos Dados ────────────────────────────────────── */}
          {step === 5 && (
            <div className="space-y-6 animate-slide-up">
              <div className="text-center md:text-left">
                <h2 className="text-xl font-bold text-white flex items-center gap-2 justify-center md:justify-start">
                  <ShieldCheck className="text-brand-green" /> Confirmar seus dados
                </h2>
                <p className="text-gray-400 text-sm mt-1">Revise as informações antes de finalizar o pré-cadastro.</p>
              </div>

              <div className="bg-brand-dark-4 border border-brand-dark-5/60 rounded-xl p-5 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-gray-500 font-semibold block text-xs uppercase tracking-wider">Tipo de Perfil</span>
                    <span className="text-brand-blue-light font-bold text-base">{rotuloPerfil}</span>
                  </div>
                  <div>
                    <span className="text-gray-500 font-semibold block text-xs uppercase tracking-wider">Nome Completo</span>
                    <span className="text-white font-bold text-base">{nome}</span>
                  </div>
                  <div>
                    <span className="text-gray-500 font-semibold block text-xs uppercase tracking-wider">E-mail</span>
                    <span className="text-white font-bold text-base">{email}</span>
                  </div>
                  <div>
                    <span className="text-gray-500 font-semibold block text-xs uppercase tracking-wider">
                      {tipoUsuario === 'cac_individual' ? 'CPF' : 'CPF / CNPJ'}
                    </span>
                    <span className="text-white font-bold text-base">{cpf}</span>
                  </div>
                  <div>
                    <span className="text-gray-500 font-semibold block text-xs uppercase tracking-wider">WhatsApp</span>
                    <span className="text-white font-bold text-base">{contato}</span>
                  </div>
                </div>

                <div className="border-t border-brand-dark-5/60 pt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <span className="text-gray-500 font-semibold block text-xs uppercase tracking-wider">
                      Plano Selecionado
                    </span>
                    <span className="text-brand-green font-extrabold text-base md:text-lg">
                      {planoAtualDef.nomeExibicao}
                      <span className="text-xs text-gray-400 capitalize block font-bold">
                        Frequência: {frequenciaPagamento}
                        {planoAtualDef.valorSetup > 0 &&
                          (setupIsento
                            ? ' • Setup Grátis'
                            : ` • Setup único ${formatarMoedaBR(planoAtualDef.valorSetup)}`)}
                      </span>
                    </span>
                  </div>
                  <div className="sm:text-right">
                    <span className="text-gray-500 block text-xs uppercase tracking-wider">Investimento do Plano</span>
                    <span className="text-white font-black text-xl">{obterValorTotalFormatado()}</span>
                    <span className="text-gray-500 text-xs">
                      {frequenciaPagamento === 'mensal'
                        ? ' /mês'
                        : frequenciaPagamento === 'semestral'
                        ? ' /semestre'
                        : ' /ano'}
                    </span>
                    {frequenciaPagamento !== 'mensal' && (
                      <span className="text-[11px] text-brand-green block font-bold">
                        Equivale a {obterValorMensalEquivFormatado()}/mês
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── ETAPA 6: Sucesso ────────────────────────────────────────────── */}
          {step === 6 && (
            <div className="py-6 space-y-6 text-center animate-scale-up">
              <div className="flex justify-center">
                <div className="w-20 h-20 bg-brand-green/20 rounded-full flex items-center justify-center border-2 border-brand-green/30 animate-pulse">
                  <CheckCircle2 className="text-brand-green w-12 h-12" />
                </div>
              </div>

              <div className="space-y-2">
                <h2 className="text-2xl font-black text-white tracking-tight">Pré-Cadastro Enviado! 🎉</h2>
                <p className="text-gray-300 text-sm max-w-md mx-auto leading-relaxed">
                  Os dados do seu cadastro foram registrados com sucesso. Nosso comercial já recebeu sua solicitação.
                </p>
                <div className="flex flex-col sm:flex-row gap-2 justify-center max-w-md mx-auto mt-2">
                  <p className="text-brand-blue-light font-bold text-xs bg-brand-blue/10 border border-brand-blue/20 rounded-lg py-2 px-4 flex-1">
                    Perfil: {rotuloPerfil}
                  </p>
                  <p className="text-brand-green font-bold text-xs bg-brand-green/10 border border-brand-green/20 rounded-lg py-2 px-4 flex-1">
                    Plano: {planoAtualDef.nomeExibicao}
                  </p>
                </div>
              </div>

              <div className="border-t border-brand-dark-5/50 pt-6 max-w-md mx-auto space-y-4">
                <div className="flex justify-center max-w-sm mx-auto gap-2 bg-brand-dark-4 border border-brand-dark-5 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setMetodoPagamento('pix')}
                    className={`flex-1 py-2 text-xs font-black rounded-lg uppercase tracking-wider transition-all duration-200 ${
                      metodoPagamento === 'pix'
                        ? 'bg-brand-green text-black shadow-md'
                        : 'text-gray-400 hover:text-white hover:bg-brand-dark-3'
                    }`}
                  >
                    💸 Pagar via PIX
                  </button>
                  <button
                    type="button"
                    onClick={() => setMetodoPagamento('cartao')}
                    className={`flex-1 py-2 text-xs font-black rounded-lg uppercase tracking-wider transition-all duration-200 ${
                      metodoPagamento === 'cartao'
                        ? 'bg-brand-blue text-white shadow-md'
                        : 'text-gray-400 hover:text-white hover:bg-brand-dark-3'
                    }`}
                  >
                    💳 Pagar via Cartão
                  </button>
                </div>

                {metodoPagamento === 'pix' ? (
                  <div className="bg-brand-dark-4 border border-brand-dark-5 rounded-2xl p-5 text-center mb-6 max-w-sm mx-auto relative overflow-hidden shadow-2xl">
                    <div className="absolute -top-10 -right-10 w-24 h-24 bg-brand-green/10 rounded-full blur-xl pointer-events-none" />
                    <p className="text-[10px] text-gray-500 font-bold uppercase tracking-wider mb-3">
                      Chave PIX (CNPJ) para Ativação
                    </p>

                    <div className="bg-brand-dark-3 border border-brand-dark-5 rounded-xl p-3 flex items-center justify-between gap-3 shadow-inner">
                      <div className="text-left min-w-0">
                        <span className="font-mono text-sm text-white font-black tracking-wider block select-all">
                          63.820.168/0001-63
                        </span>
                        <span className="text-[10px] text-gray-400 block mt-0.5">
                          Beneficiário: <strong className="text-gray-200">Guilherme Gomes</strong>
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText('63820168000163');
                          setPixCopiado(true);
                          setTimeout(() => setPixCopiado(false), 2000);
                        }}
                        className={`flex items-center gap-1.5 border text-[10px] font-black uppercase tracking-wider py-2 px-3 rounded-lg transition-all duration-200 shrink-0 ${
                          pixCopiado
                            ? 'bg-brand-green/20 text-brand-green border-brand-green/40 shadow-sm'
                            : 'bg-brand-green/10 hover:bg-brand-green/20 text-brand-green border-brand-green/30 active:scale-95'
                        }`}
                      >
                        {pixCopiado ? (
                          <>
                            <Check className="w-3 h-3" />
                            Copiado
                          </>
                        ) : (
                          <>📋 Copiar</>
                        )}
                      </button>
                    </div>

                    <p className="text-[11px] text-gray-400 mt-3.5 leading-relaxed">
                      Valor do plano: <strong className="text-white">{obterValorTotalFormatado()}</strong> ({planoAtualDef.nomeExibicao} •{' '}
                      {frequenciaPagamento}).
                      {!setupIsento && planoAtualDef.valorSetup > 0 && (
                        <>
                          {' '}
                          Setup único: <strong className="text-white">{formatarMoedaBR(planoAtualDef.valorSetup)}</strong>.
                        </>
                      )}{' '}
                      Envie o comprovante no WhatsApp abaixo para ativação imediata.
                    </p>
                  </div>
                ) : (
                  <div className="bg-brand-dark-4 border border-brand-dark-5 rounded-2xl p-5 text-center mb-6 max-w-sm mx-auto relative overflow-hidden shadow-2xl">
                    <div className="absolute -top-10 -right-10 w-24 h-24 bg-brand-blue/10 rounded-full blur-xl pointer-events-none" />
                    <p className="text-[10px] text-gray-500 font-bold uppercase tracking-wider mb-3">
                      Pagamento via Cartão de Crédito
                    </p>
                    <div className="bg-brand-dark-3 border border-brand-dark-5 rounded-xl p-4 text-center">
                      <p className="text-xs text-gray-300 font-semibold leading-relaxed">
                        Aceitamos cartões de crédito via link de pagamento da{' '}
                        <strong className="text-white">InfinityPay / Banco Inter</strong>.
                      </p>
                      <p className="text-[10px] text-gray-400 mt-2 leading-relaxed">
                        Clique em um dos botões abaixo para receber o link personalizado do seu plano.
                      </p>
                    </div>
                    <p className="text-[11px] text-gray-400 mt-3.5 leading-relaxed">
                      Valor do plano: <strong className="text-white">{obterValorTotalFormatado()}</strong> ({planoAtualDef.nomeExibicao} •{' '}
                      {frequenciaPagamento}).
                    </p>
                  </div>
                )}

                <p className="text-xs text-gray-400 leading-normal">
                  {metodoPagamento === 'pix'
                    ? `Clique em um dos canais abaixo para enviar seu comprovante e ativar sua conta (${rotuloPerfil}):`
                    : 'Clique em um dos canais abaixo para solicitar o link de pagamento do seu plano:'}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <a
                    href={`https://wa.me/5564999959865?text=${encodeURIComponent(
                      metodoPagamento === 'pix'
                        ? `Olá! Realizei o pré-cadastro no Portal G-CAC (${nome}, Doc: ${cpf}) como ${rotuloPerfil} no plano ${planoAtualDef.nomeExibicao} (${frequenciaPagamento}). Segue o comprovante para ativação da conta.`
                        : `Olá! Realizei o pré-cadastro no Portal G-CAC (${nome}, Doc: ${cpf}) como ${rotuloPerfil} no plano ${planoAtualDef.nomeExibicao} (${frequenciaPagamento}). Gostaria de solicitar o link de pagamento no cartão.`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 bg-[#25D366] hover:bg-[#20ba5a] text-black font-extrabold py-3 px-4 rounded-xl text-xs uppercase tracking-wider transition-all duration-200 shadow-lg active:scale-95"
                  >
                    {metodoPagamento === 'pix' ? 'Enviar Comprovante 1' : 'Solicitar Link Comercial 1'}
                  </a>
                  <a
                    href={`https://wa.me/5564999681003?text=${encodeURIComponent(
                      metodoPagamento === 'pix'
                        ? `Olá! Realizei o pré-cadastro no Portal G-CAC (${nome}, Doc: ${cpf}) como ${rotuloPerfil} no plano ${planoAtualDef.nomeExibicao} (${frequenciaPagamento}). Segue o comprovante para ativação da conta.`
                        : `Olá! Realizei o pré-cadastro no Portal G-CAC (${nome}, Doc: ${cpf}) como ${rotuloPerfil} no plano ${planoAtualDef.nomeExibicao} (${frequenciaPagamento}). Gostaria de solicitar o link de pagamento no cartão.`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 bg-[#25D366] hover:bg-[#20ba5a] text-black font-extrabold py-3 px-4 rounded-xl text-xs uppercase tracking-wider transition-all duration-200 shadow-lg active:scale-95"
                  >
                    {metodoPagamento === 'pix' ? 'Enviar Comprovante 2' : 'Solicitar Link Comercial 2'}
                  </a>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => navigate('/login')}
                    className="text-xs text-gray-500 hover:text-white underline font-semibold transition-colors mt-2"
                  >
                    Voltar para tela de login
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* BOTÕES DE NAVEGAÇÃO DO WIZARD (Etapas 1 a 5) */}
          {step <= 5 && (
            <div className="mt-8 pt-6 border-t border-brand-dark-5/50 flex justify-between gap-4">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={voltar}
                  disabled={carregando}
                  className="btn-ghost flex items-center justify-center gap-2 w-1/3 py-3 rounded-xl text-sm"
                >
                  <ArrowLeft size={16} /> Voltar
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  className="btn-ghost flex items-center justify-center gap-2 w-1/3 py-3 rounded-xl text-sm"
                >
                  Voltar ao Site
                </button>
              )}

              {step < 5 ? (
                <button
                  type="button"
                  onClick={avancar}
                  disabled={carregando}
                  className="btn-primary flex items-center justify-center gap-2 flex-grow py-3 rounded-xl text-sm"
                >
                  {carregando ? (
                    <div className="w-5 h-5 border-2 border-brand-dark border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      Continuar <ArrowRight size={16} />
                    </>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={enviarCadastro}
                  disabled={carregando}
                  className="btn-success flex items-center justify-center gap-2 flex-grow py-3 rounded-xl text-sm font-bold uppercase tracking-wider"
                >
                  {carregando ? (
                    <div className="w-5 h-5 border-2 border-brand-dark border-t-transparent rounded-full animate-spin" />
                  ) : (
                    'Concluir Pré-Cadastro'
                  )}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Rodapé da Página */}
        <p className="text-center text-xs text-gray-600 mt-6">
          Portal G-CAC — Plataforma SaaS para Psicólogos PF, Instrutores IAT, Despachantes e CACs
        </p>
      </div>
    </div>
  );
}
