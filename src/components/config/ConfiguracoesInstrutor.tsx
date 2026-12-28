import React, { useState, useEffect, useRef } from 'react';
import { v4 as uuidv4 } from 'uuid';
import {
  Save,
  Crosshair,
  User,
  MapPin,
  Phone,
  DollarSign,
  ShieldCheck,
  LogOut,
  Upload,
  Trash2,
  Users,
  Plus,
  Edit2,
  Check,
  X,
  Loader2,
  Bell,
  BellOff,
  Smartphone,
  Building2,
  Calendar,
  KeyRound,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../db/supabase';
import { Notificacao, useNotificacao } from '../common/Notificacao';
import { compressImage, fileToBase64 } from '../../utils/fileUtils';
import { ClubeParceiro, DespachanteParceiro } from '../../types';
import { lerDespachantesLocais, salvarDespachantesLocais } from './ConfiguracoesPsicologa';
import { ControleHorarioPushDiario } from './ControleHorarioPushDiario';
import {
  ativarNotificacoesPush,
  desativarNotificacoesPush,
  verificarSubscriptionAtiva,
  suportaPushNotification,
  enviarNotificacaoTeste,
  isIOS,
  isPWAInstalado,
} from '../../services/pushNotificationService';

export const getChaveClubesLocal = (empresaId?: string) =>
  `gcac_clubes_parceiros_${empresaId || 'default'}`;

export function lerClubesLocais(empresaId?: string): ClubeParceiro[] {
  try {
    const raw = localStorage.getItem(getChaveClubesLocal(empresaId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function salvarClubesLocais(empresaId: string | undefined, lista: ClubeParceiro[]) {
  try {
    localStorage.setItem(getChaveClubesLocal(empresaId), JSON.stringify(lista));
  } catch {
    // ignore storage quota
  }
}

export function ConfiguracoesInstrutor() {
  const { usuario, refreshUsuario, logout } = useAuth();
  const { estado: notif, mostrar, fechar } = useNotificacao();
  const [salvando, setSalvando] = useState(false);
  const [processandoLogo, setProcessandoLogo] = useState(false);
  const fileInputLogoRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState({
    razaoSocial: usuario?.dadosEmpresa?.razaoSocialFantasia || usuario?.empresaNome || '',
    responsavelNome: usuario?.dadosEmpresa?.responsavelNome || usuario?.nome || '',
    numeroIat: usuario?.dadosEmpresa?.numeroIat || '',
    validadeCredenciamento: usuario?.dadosEmpresa?.validadeCredenciamento || '',
    telefone: usuario?.dadosEmpresa?.contatoTelefone || usuario?.contato || '',
    endereco: usuario?.dadosEmpresa?.endereco || '',
    chavePix: usuario?.dadosEmpresa?.chavePix || '',
    valorLaudoPadrao: String(usuario?.dadosEmpresa?.valorLaudoPadrao ?? 300),
    valorRetestePadrao: String(usuario?.dadosEmpresa?.valorRetestePadrao ?? 150),
    valorAulaPadrao: String(usuario?.dadosEmpresa?.valorAulaPadrao ?? 250),
    logoUrl: usuario?.dadosEmpresa?.logoUrl || '',
  });

  // Clubes / Estandes de Tiro e Taxa de Pista
  const [clubes, setClubes] = useState<ClubeParceiro[]>(() => {
    const doBanco = usuario?.dadosEmpresa?.clubesParceiros || [];
    if (doBanco.length > 0) return doBanco;
    return lerClubesLocais(usuario?.empresaId);
  });
  const [novoClubeNome, setNovoClubeNome] = useState('');
  const [novoClubeEndereco, setNovoClubeEndereco] = useState('');
  const [novoClubeTaxa, setNovoClubeTaxa] = useState('50');
  const [novoClubeRepasse, setNovoClubeRepasse] = useState(true);
  const [salvandoClubes, setSalvandoClubes] = useState(false);
  const [editandoClubeId, setEditandoClubeId] = useState<string | null>(null);
  const [editClubeNome, setEditClubeNome] = useState('');
  const [editClubeEndereco, setEditClubeEndereco] = useState('');
  const [editClubeTaxa, setEditClubeTaxa] = useState('0');
  const [editClubeRepasse, setEditClubeRepasse] = useState(true);

  // Despachantes Parceiros
  const [despachantes, setDespachantes] = useState<DespachanteParceiro[]>(() => {
    const doBanco = usuario?.dadosEmpresa?.despachantesParceiros || [];
    if (doBanco.length > 0) return doBanco;
    return lerDespachantesLocais(usuario?.empresaId);
  });
  const [novoDespNome, setNovoDespNome] = useState('');
  const [novoDespContato, setNovoDespContato] = useState('');
  const [salvandoDespachantes, setSalvandoDespachantes] = useState(false);
  const [editandoDespId, setEditandoDespId] = useState<string | null>(null);
  const [editandoDespNome, setEditandoDespNome] = useState('');
  const [editandoDespContato, setEditandoDespContato] = useState('');

  // Notificações Push
  const [pushAtivo, setPushAtivo] = useState(false);
  const [carregandoPush, setCarregandoPush] = useState(false);
  const [testandoPush, setTestandoPush] = useState(false);
  const ehIOS = isIOS();
  const pwaInstalado = isPWAInstalado();
  const suportaPush = suportaPushNotification();

  useEffect(() => {
    verificarSubscriptionAtiva().then(setPushAtivo).catch(() => {});
  }, []);

  useEffect(() => {
    if (usuario?.dadosEmpresa) {
      setForm({
        razaoSocial: usuario.dadosEmpresa.razaoSocialFantasia || usuario.empresaNome || '',
        responsavelNome: usuario.dadosEmpresa.responsavelNome || usuario.nome || '',
        numeroIat: usuario.dadosEmpresa.numeroIat || '',
        validadeCredenciamento: usuario.dadosEmpresa.validadeCredenciamento || '',
        telefone: usuario.dadosEmpresa.contatoTelefone || usuario.contato || '',
        endereco: usuario.dadosEmpresa.endereco || '',
        chavePix: usuario.dadosEmpresa.chavePix || '',
        valorLaudoPadrao: String(usuario.dadosEmpresa.valorLaudoPadrao ?? 300),
        valorRetestePadrao: String(usuario.dadosEmpresa.valorRetestePadrao ?? 150),
        valorAulaPadrao: String(usuario.dadosEmpresa.valorAulaPadrao ?? 250),
        logoUrl: usuario.dadosEmpresa.logoUrl || '',
      });

      const clubesBanco = usuario.dadosEmpresa.clubesParceiros || [];
      if (clubesBanco.length > 0) {
        setClubes(clubesBanco);
        salvarClubesLocais(usuario.empresaId, clubesBanco);
      } else {
        setClubes(lerClubesLocais(usuario.empresaId));
      }

      const despBanco = usuario.dadosEmpresa.despachantesParceiros || [];
      if (despBanco.length > 0) {
        setDespachantes(despBanco);
        salvarDespachantesLocais(usuario.empresaId, despBanco);
      } else {
        setDespachantes(lerDespachantesLocais(usuario.empresaId));
      }
    }
  }, [usuario?.dadosEmpresa, usuario?.empresaId, usuario?.empresaNome, usuario?.nome, usuario?.contato]);

  const diasParaVencerCred = (() => {
    if (!form.validadeCredenciamento) return null;
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const venc = new Date(`${form.validadeCredenciamento}T00:00:00`);
    return Math.ceil((venc.getTime() - hoje.getTime()) / 86400000);
  })();

  const formatarTel = (v: string) => {
    const n = v.replace(/\D/g, '').slice(0, 11);
    if (!n) return '';
    return n.length <= 10
      ? n.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3')
      : n.replace(/(\d{2})(\d{5})(\d{0,4})/, '($1) $2-$3');
  };

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessandoLogo(true);
    try {
      const compressed = await compressImage(file, 350, 350, 0.85);
      setForm(f => ({ ...f, logoUrl: compressed }));
      mostrar('sucesso', 'Logotipo carregado! Clique em "Salvar Configurações" para confirmar.');
    } catch {
      try {
        const rawBase64 = await fileToBase64(file);
        setForm(f => ({ ...f, logoUrl: rawBase64 }));
        mostrar('sucesso', 'Logotipo carregado! Clique em "Salvar Configurações" para confirmar.');
      } catch {
        mostrar('erro', 'Não foi possível processar a imagem selecionada.');
      }
    } finally {
      setProcessandoLogo(false);
      if (e.target) e.target.value = '';
    }
  };

  const handleTogglePush = async () => {
    if (!usuario?.empresaId) return;
    setCarregandoPush(true);
    try {
      if (pushAtivo) {
        await desativarNotificacoesPush(usuario.empresaId);
        setPushAtivo(false);
        mostrar('info', 'Notificações desativadas neste aparelho.');
      } else {
        const res = await ativarNotificacoesPush(usuario.empresaId);
        if (res.sucesso) {
          setPushAtivo(true);
          mostrar('sucesso', 'Notificações ativadas! Você receberá o lembrete diário às 18h30 se houver laudos sem baixa.');
        } else {
          mostrar('erro', res.erro || 'Não foi possível ativar as notificações.');
        }
      }
    } finally {
      setCarregandoPush(false);
    }
  };

  const handleTestarPush = async () => {
    setTestandoPush(true);
    try {
      await enviarNotificacaoTeste();
      mostrar('sucesso', 'Notificação de teste enviada!');
    } catch {
      mostrar('erro', 'Não foi possível enviar a notificação de teste.');
    } finally {
      setTestandoPush(false);
    }
  };

  // ── Persistência Clubes / Taxas de Pista ─────────────────────────────────
  const persistirClubes = async (novaLista: ClubeParceiro[]) => {
    if (!usuario?.empresaId) return;
    setSalvandoClubes(true);
    setClubes(novaLista);
    salvarClubesLocais(usuario.empresaId, novaLista);

    try {
      const { error } = await supabase
        .from('empresas')
        .update({ clubes_parceiros: novaLista })
        .eq('id', usuario.empresaId);

      if (error) {
        if (error.message?.includes('column') || error.code === '42703') {
          mostrar('info', 'Clube salvo neste dispositivo. Execute a migração SQL no Supabase para sincronizar na nuvem.');
        } else {
          throw error;
        }
      } else {
        await refreshUsuario();
        mostrar('sucesso', 'Lista de clubes e taxas de pista atualizada!');
      }
    } catch (err: any) {
      mostrar('erro', err?.message || 'Erro ao salvar clubes.');
    } finally {
      setSalvandoClubes(false);
    }
  };

  const handleAdicionarClube = async (e: React.FormEvent) => {
    e.preventDefault();
    const nomeLimpo = novoClubeNome.trim().toUpperCase();
    if (!nomeLimpo) return;
    if (clubes.some(c => c.nome.trim().toUpperCase() === nomeLimpo)) {
      mostrar('aviso', 'Este clube/estande já está cadastrado.');
      return;
    }

    const taxaNum = Math.max(0, parseFloat(novoClubeTaxa.replace(',', '.')) || 0);
    const novaLista: ClubeParceiro[] = [
      ...clubes,
      {
        id: uuidv4(),
        nome: nomeLimpo,
        endereco: novoClubeEndereco.trim() || undefined,
        taxaPistaDia: taxaNum,
        taxaCobradaPeloInstrutor: novoClubeRepasse,
      },
    ].sort((a, b) => a.nome.localeCompare(b.nome));

    setNovoClubeNome('');
    setNovoClubeEndereco('');
    setNovoClubeTaxa('50');
    setNovoClubeRepasse(true);
    await persistirClubes(novaLista);
  };

  const handleSalvarEdicaoClube = async (id: string) => {
    const nomeLimpo = editClubeNome.trim().toUpperCase();
    if (!nomeLimpo) return;
    if (clubes.some(c => c.id !== id && c.nome.trim().toUpperCase() === nomeLimpo)) {
      mostrar('aviso', 'Já existe outro clube com este nome.');
      return;
    }
    const taxaNum = Math.max(0, parseFloat(editClubeTaxa.replace(',', '.')) || 0);
    const novaLista = clubes
      .map(c =>
        c.id === id
          ? {
              ...c,
              nome: nomeLimpo,
              endereco: editClubeEndereco.trim() || undefined,
              taxaPistaDia: taxaNum,
              taxaCobradaPeloInstrutor: editClubeRepasse,
            }
          : c
      )
      .sort((a, b) => a.nome.localeCompare(b.nome));

    setEditandoClubeId(null);
    await persistirClubes(novaLista);
  };

  const handleExcluirClube = async (clube: ClubeParceiro) => {
    if (!window.confirm(`Remover "${clube.nome}" da lista de clubes/estandes?`)) return;
    await persistirClubes(clubes.filter(c => c.id !== clube.id));
  };

  // ── Persistência Despachantes Parceiros ──────────────────────────────────
  const persistirDespachantes = async (novaLista: DespachanteParceiro[]) => {
    if (!usuario?.empresaId) return;
    setSalvandoDespachantes(true);
    setDespachantes(novaLista);
    salvarDespachantesLocais(usuario.empresaId, novaLista);

    try {
      const { error } = await supabase
        .from('empresas')
        .update({ despachantes_parceiros: novaLista })
        .eq('id', usuario.empresaId);

      if (error) {
        if (error.message?.includes('column') || error.code === '42703') {
          mostrar('info', 'Despachante salvo localmente. Execute a migração SQL no Supabase para sincronizar.');
        } else {
          throw error;
        }
      } else {
        await refreshUsuario();
        mostrar('sucesso', 'Lista de despachantes atualizada!');
      }
    } catch (err: any) {
      mostrar('erro', err?.message || 'Erro ao salvar despachantes.');
    } finally {
      setSalvandoDespachantes(false);
    }
  };

  const handleAdicionarDespachante = async (e: React.FormEvent) => {
    e.preventDefault();
    const nomeLimpo = novoDespNome.trim().toUpperCase();
    if (!nomeLimpo) return;
    if (despachantes.some(d => d.nome.trim().toUpperCase() === nomeLimpo)) {
      mostrar('aviso', 'Este despachante já está cadastrado.');
      return;
    }

    const novaLista = [
      ...despachantes,
      {
        id: uuidv4(),
        nome: nomeLimpo,
        contato: novoDespContato.trim() || undefined,
      },
    ].sort((a, b) => a.nome.localeCompare(b.nome));

    setNovoDespNome('');
    setNovoDespContato('');
    await persistirDespachantes(novaLista);
  };

  const handleSalvarEdicaoDespachante = async (id: string) => {
    const nomeLimpo = editandoDespNome.trim().toUpperCase();
    if (!nomeLimpo) return;
    if (despachantes.some(d => d.id !== id && d.nome.trim().toUpperCase() === nomeLimpo)) {
      mostrar('aviso', 'Já existe outro despachante com este nome.');
      return;
    }
    const novaLista = despachantes
      .map(d => (d.id === id ? { ...d, nome: nomeLimpo, contato: editandoDespContato.trim() || undefined } : d))
      .sort((a, b) => a.nome.localeCompare(b.nome));

    setEditandoDespId(null);
    await persistirDespachantes(novaLista);
  };

  const handleExcluirDespachante = async (desp: DespachanteParceiro) => {
    if (!window.confirm(`Remover "${desp.nome}" da lista de despachantes parceiros?`)) return;
    await persistirDespachantes(despachantes.filter(d => d.id !== desp.id));
  };

  // ── Salvar Configurações Gerais do IAT ───────────────────────────────────
  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usuario?.empresaId) return;
    setSalvando(true);
    try {
      const payload: Record<string, any> = {
        razao_social_fantasia: form.razaoSocial.trim() || usuario.empresaNome,
        responsavel_nome: form.responsavelNome.trim(),
        numero_iat: form.numeroIat.trim(),
        validade_credenciamento: form.validadeCredenciamento || null,
        contato_telefone: form.telefone.trim(),
        endereco: form.endereco.trim(),
        chave_pix: form.chavePix.trim(),
        valor_laudo_padrao: parseFloat(form.valorLaudoPadrao.replace(',', '.')) || 300,
        valor_reteste_padrao: parseFloat(form.valorRetestePadrao.replace(',', '.')) || 150,
        valor_aula_padrao: parseFloat(form.valorAulaPadrao.replace(',', '.')) || 250,
        logo_url: form.logoUrl || null,
      };

      let { error } = await supabase
        .from('empresas')
        .update(payload)
        .eq('id', usuario.empresaId);

      if (error && (error.message?.includes('column') || error.code === '42703')) {
        const fallback = {
          razao_social_fantasia: payload.razao_social_fantasia,
          responsavel_nome: payload.responsavel_nome,
          contato_telefone: payload.contato_telefone,
          endereco: payload.endereco,
          valor_laudo_padrao: payload.valor_laudo_padrao,
          logo_url: payload.logo_url,
        };
        const retry = await supabase
          .from('empresas')
          .update(fallback)
          .eq('id', usuario.empresaId);
        error = retry.error;
      }

      if (error) throw error;
      await refreshUsuario();
      mostrar('sucesso', 'Configurações do Instrutor salvas com sucesso!');
    } catch (err: any) {
      mostrar('erro', err?.message || 'Erro ao salvar configurações.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-20">
      <Notificacao {...notif} onFechar={fechar} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-amber-400 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded-full mb-2">
            <ShieldCheck size={12} /> Instrutor de Armamento e Tiro — Credenciado PF (IAT)
          </span>
          <h1 className="text-2xl font-bold text-white">Configurações do Instrutor</h1>
          <p className="text-xs text-gray-400 mt-1">
            Configure seus dados de credenciamento, tabela de valores, clubes com taxas de pista e despachantes parceiros.
          </p>
        </div>
      </div>

      {/* Alerta de validade do credenciamento */}
      {diasParaVencerCred !== null && diasParaVencerCred <= 60 && (
        <div
          className={`rounded-2xl p-4 border flex items-start gap-3 ${
            diasParaVencerCred < 0
              ? 'bg-red-500/10 border-red-500/30 text-red-200'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
          }`}
        >
          <AlertTriangle size={20} className={diasParaVencerCred < 0 ? 'text-red-400 shrink-0 mt-0.5' : 'text-amber-400 shrink-0 mt-0.5'} />
          <div className="text-xs">
            <p className="font-bold">
              {diasParaVencerCred < 0
                ? `Seu Credenciamento PF venceu há ${Math.abs(diasParaVencerCred)} dia(s)!`
                : `Seu Credenciamento PF vence em ${diasParaVencerCred} dia(s).`}
            </p>
            <p className="opacity-80 mt-0.5">
              Validade registrada: {form.validadeCredenciamento.split('-').reverse().join('/')}. Mantenha a renovação em dia para evitar bloqueio de laudos.
            </p>
          </div>
        </div>
      )}

      {/* Formulário Principal */}
      <form onSubmit={handleSalvar} className="card space-y-5 border-amber-500/20">
        {/* Logotipo */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-5 border-b border-brand-dark-5">
          <div className="w-20 h-20 rounded-2xl bg-brand-dark-3 border border-brand-dark-5 flex items-center justify-center overflow-hidden shrink-0">
            {form.logoUrl ? (
              <img src={form.logoUrl} alt="Logo" className="w-full h-full object-contain p-1.5" />
            ) : (
              <Crosshair size={28} className="text-amber-400/70" />
            )}
          </div>
          <div className="flex-1 space-y-2">
            <div>
              <h3 className="text-sm font-bold text-white">Logotipo / Brasão do Instrutor</h3>
              <p className="text-xs text-gray-400">
                Aparece na Pauta do Dia em PDF, comprovantes de agendamento e relatórios de curso.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputLogoRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleUploadLogo}
              />
              <button
                type="button"
                disabled={processandoLogo}
                onClick={() => fileInputLogoRef.current?.click()}
                className="btn-ghost text-xs py-1.5 px-3 border border-amber-500/30 text-amber-300 hover:bg-amber-500/10"
              >
                {processandoLogo ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                {form.logoUrl ? 'Trocar Logo' : 'Enviar Logo'}
              </button>
              {form.logoUrl && (
                <button
                  type="button"
                  onClick={() => setForm(f => ({ ...f, logoUrl: '' }))}
                  className="btn-ghost text-xs py-1.5 px-3 text-red-400 hover:bg-red-500/10"
                >
                  <Trash2 size={14} /> Remover
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Dados Profissionais */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="label">Nome Profissional / Escola de Tiro</label>
            <div className="relative">
              <Building2 size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                type="text"
                className="input pl-10"
                placeholder="Ex: Keoma Marques — Instrução e Laudos de Tiro"
                value={form.razaoSocial}
                onChange={e => setForm(f => ({ ...f, razaoSocial: e.target.value }))}
              />
            </div>
          </div>

          <div>
            <label className="label">Nome do Instrutor (IAT)</label>
            <div className="relative">
              <User size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                type="text"
                className="input pl-10"
                placeholder="Nome completo do instrutor"
                value={form.responsavelNome}
                onChange={e => setForm(f => ({ ...f, responsavelNome: e.target.value }))}
              />
            </div>
          </div>

          <div>
            <label className="label">Nº Credenciamento PF / IAT</label>
            <div className="relative">
              <ShieldCheck size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-amber-400" />
              <input
                type="text"
                className="input pl-10"
                placeholder="Ex: IAT-PF 0000/GO"
                value={form.numeroIat}
                onChange={e => setForm(f => ({ ...f, numeroIat: e.target.value }))}
              />
            </div>
          </div>

          <div>
            <label className="label">Validade do Credenciamento PF</label>
            <div className="relative">
              <Calendar size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                type="date"
                className="input pl-10"
                value={form.validadeCredenciamento}
                onChange={e => setForm(f => ({ ...f, validadeCredenciamento: e.target.value }))}
              />
            </div>
          </div>

          <div>
            <label className="label">Telefone / WhatsApp</label>
            <div className="relative">
              <Phone size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                type="text"
                className="input pl-10"
                placeholder="(64) 99999-9999"
                value={form.telefone}
                onChange={e => setForm(f => ({ ...f, telefone: formatarTel(e.target.value) }))}
              />
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="label">Chave PIX (Opcional — para mensagens e recibos)</label>
            <div className="relative">
              <KeyRound size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-emerald-400" />
              <input
                type="text"
                className="input pl-10"
                placeholder="CPF, CNPJ, telefone, e-mail ou chave aleatória"
                value={form.chavePix}
                onChange={e => setForm(f => ({ ...f, chavePix: e.target.value }))}
              />
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="label">Endereço Base / Cidade de Atuação</label>
            <div className="relative">
              <MapPin size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                type="text"
                className="input pl-10"
                placeholder="Ex: Rio Verde - GO (Clube Pró-Tiro / Hunter)"
                value={form.endereco}
                onChange={e => setForm(f => ({ ...f, endereco: e.target.value }))}
              />
            </div>
          </div>
        </div>

        {/* Tabela de Valores Padrão */}
        <div className="pt-4 border-t border-brand-dark-5 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <DollarSign size={16} className="text-emerald-400" /> Valores Padrão dos Serviços
            </h3>
            <p className="text-xs text-gray-400 mt-0.5">
              Usados para preenchimento automático ao agendar laudos, retestes e cursos (sempre editáveis caso a caso).
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="label">Laudo PF (por espécie) R$</label>
              <div className="relative">
                <DollarSign size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-emerald-400" />
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="input pl-9"
                  value={form.valorLaudoPadrao}
                  onChange={e => setForm(f => ({ ...f, valorLaudoPadrao: e.target.value }))}
                />
              </div>
              <p className="text-[10px] text-gray-500 mt-1">Se marcar 2 espécies, multiplica automático.</p>
            </div>
            <div>
              <label className="label">Valor de Reteste (R$)</label>
              <div className="relative">
                <DollarSign size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-amber-400" />
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="input pl-9"
                  value={form.valorRetestePadrao}
                  onChange={e => setForm(f => ({ ...f, valorRetestePadrao: e.target.value }))}
                />
              </div>
              <p className="text-[10px] text-gray-500 mt-1">Aplicado ao agendar um reteste.</p>
            </div>
            <div>
              <label className="label">Aula / Curso (por aluno) R$</label>
              <div className="relative">
                <DollarSign size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-sky-400" />
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="input pl-9"
                  value={form.valorAulaPadrao}
                  onChange={e => setForm(f => ({ ...f, valorAulaPadrao: e.target.value }))}
                />
              </div>
              <p className="text-[10px] text-gray-500 mt-1">Padrão ao criar nova turma/aula.</p>
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={salvando}
            className="btn-primary bg-amber-600 hover:bg-amber-500 text-white px-6"
          >
            {salvando ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            {salvando ? 'Salvando...' : 'Salvar Configurações'}
          </button>
        </div>
      </form>

      {/* Clubes / Estandes & Controle de Taxa de Pista */}
      <div className="card space-y-4 border-amber-500/20">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <MapPin size={18} className="text-amber-400" /> Clubes, Estandes & Taxas de Pista
          </h2>
          <p className="text-xs text-gray-400 mt-1">
            Cadastre os clubes onde você aplica laudos e cursos. Quando a taxa de pista é <strong>cobrada pelo instrutor</strong>, o sistema soma automaticamente no 1º laudo do candidato no dia (sem duplicar se fizer mais de um laudo no mesmo dia) e calcula o <strong>repasse ao clube</strong> no seu Financeiro.
          </p>
        </div>

        <form onSubmit={handleAdicionarClube} className="bg-brand-dark-3/60 border border-brand-dark-5 rounded-xl p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="label text-xs">Nome do Clube / Estande</label>
              <input
                type="text"
                className="input uppercase text-xs"
                placeholder="Ex: CLUBE PRÓ-TIRO / CLUBE HUNTER"
                value={novoClubeNome}
                onChange={e => setNovoClubeNome(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="label text-xs">Taxa de Pista / Dia (R$)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="input text-xs"
                placeholder="50.00"
                value={novoClubeTaxa}
                onChange={e => setNovoClubeTaxa(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div>
              <label className="label text-xs">Endereço (Opcional)</label>
              <input
                type="text"
                className="input text-xs"
                placeholder="Endereço ou referência para enviar no WhatsApp"
                value={novoClubeEndereco}
                onChange={e => setNovoClubeEndereco(e.target.value)}
              />
            </div>
            <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-brand-dark-2 border border-brand-dark-5 cursor-pointer mt-2 sm:mt-4">
              <input
                type="checkbox"
                className="mt-0.5 accent-amber-500"
                checked={novoClubeRepasse}
                onChange={e => setNovoClubeRepasse(e.target.checked)}
              />
              <span className="text-[11px] text-gray-300 leading-snug">
                <strong className="text-white block">Cobrar taxa junto e controlar repasse ao clube</strong>
                Desmarque se o aluno paga a pista direto na recepção do clube.
              </span>
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={salvandoClubes || !novoClubeNome.trim()}
              className="btn-primary bg-amber-600 hover:bg-amber-500 text-xs py-2 px-4"
            >
              <Plus size={14} /> Adicionar Clube / Taxa
            </button>
          </div>
        </form>

        {clubes.length === 0 ? (
          <p className="text-xs text-gray-500 text-center py-4 bg-brand-dark-3/40 rounded-xl border border-dashed border-brand-dark-5">
            Nenhum clube cadastrado ainda. Adicione acima para automatizar a taxa de pista nos agendamentos e cursos.
          </p>
        ) : (
          <div className="space-y-2">
            {clubes.map(clube => {
              const editando = editandoClubeId === clube.id;
              return (
                <div
                  key={clube.id}
                  className="p-3 rounded-xl bg-brand-dark-3/70 border border-brand-dark-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  {editando ? (
                    <div className="flex-1 space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          className="input uppercase text-xs sm:col-span-2"
                          value={editClubeNome}
                          onChange={e => setEditClubeNome(e.target.value)}
                        />
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          className="input text-xs"
                          value={editClubeTaxa}
                          onChange={e => setEditClubeTaxa(e.target.value)}
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                        <input
                          type="text"
                          className="input text-xs"
                          placeholder="Endereço (opcional)"
                          value={editClubeEndereco}
                          onChange={e => setEditClubeEndereco(e.target.value)}
                        />
                        <label className="flex items-center gap-2 text-xs text-gray-300 cursor-pointer">
                          <input
                            type="checkbox"
                            className="accent-amber-500"
                            checked={editClubeRepasse}
                            onChange={e => setEditClubeRepasse(e.target.checked)}
                          />
                          Cobrar junto (repasse ao clube)
                        </label>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditandoClubeId(null)}
                          className="btn-ghost text-xs py-1 px-2.5"
                        >
                          <X size={13} /> Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSalvarEdicaoClube(clube.id)}
                          className="btn-primary bg-emerald-600 hover:bg-emerald-500 text-xs py-1 px-3"
                        >
                          <Check size={13} /> Salvar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-white text-sm">{clube.nome}</span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/15 text-amber-300 border border-amber-500/30">
                            Taxa pista: R$ {Number(clube.taxaPistaDia || 0).toFixed(2).replace('.', ',')}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              clube.taxaCobradaPeloInstrutor
                                ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                                : 'bg-gray-500/15 text-gray-400 border-gray-500/30'
                            }`}
                          >
                            {clube.taxaCobradaPeloInstrutor ? 'Repasse ao Clube' : 'Pago direto no Clube'}
                          </span>
                        </div>
                        {clube.endereco && (
                          <p className="text-[11px] text-gray-400 mt-0.5 truncate">{clube.endereco}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditandoClubeId(clube.id);
                            setEditClubeNome(clube.nome);
                            setEditClubeEndereco(clube.endereco || '');
                            setEditClubeTaxa(String(clube.taxaPistaDia ?? 0));
                            setEditClubeRepasse(clube.taxaCobradaPeloInstrutor);
                          }}
                          className="p-2 rounded-lg text-gray-400 hover:text-amber-300 hover:bg-amber-500/10 transition-colors"
                          title="Editar clube"
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExcluirClube(clube)}
                          className="p-2 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                          title="Excluir clube"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Despachantes Parceiros */}
      <div className="card space-y-4">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Users size={18} className="text-emerald-400" /> Despachantes Parceiros
          </h2>
          <p className="text-xs text-gray-400 mt-1">
            Cadastre os despachantes que encaminham candidatos para aparecerem como opção rápida no agendamento e no ranking financeiro.
          </p>
        </div>

        <form onSubmit={handleAdicionarDespachante} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            className="input uppercase text-xs flex-1"
            placeholder="Nome do Despachante (Ex: GCAC / GUILHERME)"
            value={novoDespNome}
            onChange={e => setNovoDespNome(e.target.value)}
          />
          <input
            type="text"
            className="input text-xs sm:w-44"
            placeholder="WhatsApp (opcional)"
            value={novoDespContato}
            onChange={e => setNovoDespContato(formatarTel(e.target.value))}
          />
          <button
            type="submit"
            disabled={salvandoDespachantes || !novoDespNome.trim()}
            className="btn-primary bg-emerald-600 hover:bg-emerald-500 text-xs px-4 shrink-0"
          >
            <Plus size={14} /> Adicionar
          </button>
        </form>

        {despachantes.length === 0 ? (
          <p className="text-xs text-gray-500 text-center py-4 bg-brand-dark-3/40 rounded-xl border border-dashed border-brand-dark-5">
            Nenhum despachante parceiro cadastrado ainda.
          </p>
        ) : (
          <div className="space-y-2">
            {despachantes.map(desp => {
              const editando = editandoDespId === desp.id;
              return (
                <div
                  key={desp.id}
                  className="p-3 rounded-xl bg-brand-dark-3/70 border border-brand-dark-5 flex items-center justify-between gap-3"
                >
                  {editando ? (
                    <div className="flex-1 flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        className="input uppercase text-xs flex-1"
                        value={editandoDespNome}
                        onChange={e => setEditandoDespNome(e.target.value)}
                      />
                      <input
                        type="text"
                        className="input text-xs sm:w-40"
                        value={editandoDespContato}
                        onChange={e => setEditandoDespContato(formatarTel(e.target.value))}
                      />
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSalvarEdicaoDespachante(desp.id)}
                          className="btn-primary bg-emerald-600 hover:bg-emerald-500 text-xs py-1.5 px-3"
                        >
                          <Check size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditandoDespId(null)}
                          className="btn-ghost text-xs py-1.5 px-2.5"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">{desp.nome}</p>
                        {desp.contato && <p className="text-[11px] text-gray-400">{desp.contato}</p>}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditandoDespId(desp.id);
                            setEditandoDespNome(desp.nome);
                            setEditandoDespContato(desp.contato || '');
                          }}
                          className="p-2 rounded-lg text-gray-400 hover:text-amber-300 hover:bg-amber-500/10"
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExcluirDespachante(desp)}
                          className="p-2 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-500/10"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Notificações Push e Horário Personalizado */}
      <div className="card space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Bell size={18} className="text-amber-400" /> Lembrete Diário no Celular
            </h2>
            <p className="text-xs text-gray-400 mt-1">
              Receba uma notificação no horário que preferir (ou desative) caso algum laudo de tiro do dia ainda esteja sem baixa (Apto / Inapto / Falta / Pagamento).
            </p>
          </div>
        </div>

        <ControleHorarioPushDiario
          horarioPadrao="18:30"
          accent="amber"
          descricaoAtivo="Lembrete de Fechamento do Dia (se houver laudos pendentes)"
          onNotificar={(tipo, msg) => mostrar(tipo, msg)}
        />

        {ehIOS && !pwaInstalado && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-start gap-2.5">
            <Smartphone size={16} className="text-amber-400 shrink-0 mt-0.5" />
            <div>
              <strong>No iPhone:</strong> abra no Safari → toque em <strong>Compartilhar</strong> → <strong>Adicionar à Tela de Início</strong> e abra pelo ícone instalado para ativar notificações.
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          {suportaPush ? (
            <>
              <button
                type="button"
                disabled={carregandoPush}
                onClick={handleTogglePush}
                className={`btn-primary text-xs px-4 ${
                  pushAtivo
                    ? 'bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/30'
                    : 'bg-amber-600 hover:bg-amber-500 text-white'
                }`}
              >
                {pushAtivo ? <BellOff size={15} /> : <Bell size={15} />}
                {carregandoPush
                  ? 'Atualizando...'
                  : pushAtivo
                  ? 'Desativar Notificações neste Aparelho'
                  : 'Ativar Notificações neste Aparelho'}
              </button>
              {pushAtivo && (
                <button
                  type="button"
                  disabled={testandoPush}
                  onClick={handleTestarPush}
                  className="btn-ghost text-xs border border-brand-dark-5"
                >
                  {testandoPush ? 'Enviando...' : 'Testar Notificação'}
                </button>
              )}
            </>
          ) : (
            <p className="text-xs text-gray-500">
              Este navegador não suporta notificações Push (instale o app na tela inicial no celular ou use Chrome/Safari atualizado).
            </p>
          )}
        </div>
      </div>

      {/* Sair da Conta */}
      <div className="card flex items-center justify-between border-red-500/20">
        <div>
          <p className="text-sm font-bold text-white">Sessão Atual</p>
          <p className="text-xs text-gray-400">{usuario?.email}</p>
        </div>
        <button
          type="button"
          onClick={logout}
          className="btn-ghost text-xs text-red-400 hover:bg-red-500/10 border border-red-500/25 px-4"
        >
          <LogOut size={15} /> Sair da Conta
        </button>
      </div>
    </div>
  );
}
