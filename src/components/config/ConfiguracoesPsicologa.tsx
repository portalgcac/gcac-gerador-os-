import React, { useState, useEffect, useRef } from 'react';
import { v4 as uuidv4 } from 'uuid';
import {
  Save,
  Building2,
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
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../db/supabase';
import { Notificacao, useNotificacao } from '../common/Notificacao';
import { compressImage, fileToBase64 } from '../../utils/fileUtils';
import { DespachanteParceiro } from '../../types';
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

export const getChaveDespachantesLocal = (empresaId?: string) =>
  `gcac_despachantes_parceiros_${empresaId || 'default'}`;

export function lerDespachantesLocais(empresaId?: string): DespachanteParceiro[] {
  try {
    const raw = localStorage.getItem(getChaveDespachantesLocal(empresaId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function salvarDespachantesLocais(empresaId: string | undefined, lista: DespachanteParceiro[]) {
  try {
    localStorage.setItem(getChaveDespachantesLocal(empresaId), JSON.stringify(lista));
  } catch {
    // ignore storage quota
  }
}

export function ConfiguracoesPsicologa() {
  const { usuario, refreshUsuario, logout } = useAuth();
  const { estado: notif, mostrar, fechar } = useNotificacao();
  const [salvando, setSalvando] = useState(false);
  const [processandoLogo, setProcessandoLogo] = useState(false);
  const fileInputLogoRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState({
    razaoSocial: usuario?.dadosEmpresa?.razaoSocialFantasia || usuario?.empresaNome || '',
    responsavelNome: usuario?.dadosEmpresa?.responsavelNome || usuario?.nome || '',
    crp: usuario?.dadosEmpresa?.crp || '',
    telefone: usuario?.dadosEmpresa?.contatoTelefone || usuario?.contato || '',
    endereco: usuario?.dadosEmpresa?.endereco || '',
    valorLaudoPadrao: String(usuario?.dadosEmpresa?.valorLaudoPadrao ?? 300),
    logoUrl: usuario?.dadosEmpresa?.logoUrl || '',
  });

  // Gestão de Despachantes Parceiros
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

  // Notificações Push (Lembrete de fim do dia)
  const [pushAtivo, setPushAtivo] = useState(false);
  const [carregandoPush, setCarregandoPush] = useState(false);
  const [testandoPush, setTestandoPush] = useState(false);
  const ehIOS = isIOS();
  const pwaInstalado = isPWAInstalado();
  const suportaPush = suportaPushNotification();

  useEffect(() => {
    verificarSubscriptionAtiva().then(setPushAtivo).catch(() => {});
  }, []);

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
          mostrar('sucesso', 'Notificações ativadas! Você receberá o lembrete diário às 18h30 se houver agendamentos sem baixa.');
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

  useEffect(() => {
    if (usuario?.dadosEmpresa) {
      setForm({
        razaoSocial: usuario.dadosEmpresa.razaoSocialFantasia || usuario.empresaNome || '',
        responsavelNome: usuario.dadosEmpresa.responsavelNome || usuario.nome || '',
        crp: usuario.dadosEmpresa.crp || '',
        telefone: usuario.dadosEmpresa.contatoTelefone || usuario.contato || '',
        endereco: usuario.dadosEmpresa.endereco || '',
        valorLaudoPadrao: String(usuario.dadosEmpresa.valorLaudoPadrao ?? 300),
        logoUrl: usuario.dadosEmpresa.logoUrl || '',
      });
      const doBanco = usuario.dadosEmpresa.despachantesParceiros || [];
      if (doBanco.length > 0) {
        setDespachantes(doBanco);
        salvarDespachantesLocais(usuario.empresaId, doBanco);
      } else {
        setDespachantes(lerDespachantesLocais(usuario.empresaId));
      }
    }
  }, [usuario?.dadosEmpresa, usuario?.empresaId, usuario?.empresaNome, usuario?.nome, usuario?.contato]);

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
    } catch (err) {
      console.error('Erro ao comprimir logo, tentando base64 direto:', err);
      try {
        const rawBase64 = await fileToBase64(file);
        setForm(f => ({ ...f, logoUrl: rawBase64 }));
        mostrar('sucesso', 'Logotipo carregado! Clique em "Salvar Configurações" para confirmar.');
      } catch (fallbackErr) {
        console.error('Falha ao ler logo:', fallbackErr);
        mostrar('erro', 'Não foi possível processar a imagem selecionada.');
      }
    } finally {
      setProcessandoLogo(false);
      if (e.target) e.target.value = '';
    }
  };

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
          mostrar('info', 'Lista salva neste dispositivo. Execute a migração SQL no Supabase para sincronizar entre dispositivos.');
        } else {
          throw error;
        }
      } else {
        await refreshUsuario();
        mostrar('sucesso', 'Lista de despachantes atualizada!');
      }
    } catch (err: any) {
      console.error('Erro ao salvar despachantes:', err);
      mostrar('erro', err?.message || 'Erro ao salvar lista de despachantes.');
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
    if (!window.confirm(`Remover "${desp.nome}" da lista de despachantes pré-cadastrados?`)) return;
    const novaLista = despachantes.filter(d => d.id !== desp.id);
    await persistirDespachantes(novaLista);
  };

  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usuario?.empresaId) return;

    setSalvando(true);
    try {
      const valorNum = parseFloat(form.valorLaudoPadrao.replace(',', '.')) || 0;
      const payload: any = {
        razao_social_fantasia: form.razaoSocial.trim(),
        responsavel_nome: form.responsavelNome.trim(),
        crp: form.crp.trim().toUpperCase(),
        contato_telefone: form.telefone.trim(),
        endereco: form.endereco.trim().toUpperCase(),
        valor_laudo_padrao: valorNum,
        logo_url: form.logoUrl || null,
      };

      const { error } = await supabase
        .from('empresas')
        .update(payload)
        .eq('id', usuario.empresaId);

      if (error) {
        // Fallback caso crp/valor_laudo_padrao ainda não existam na tabela
        if (error.message?.includes('column') || error.code === '42703') {
          const { error: fallbackErr } = await supabase
            .from('empresas')
            .update({
              razao_social_fantasia: form.razaoSocial.trim(),
              responsavel_nome: form.responsavelNome.trim(),
              contato_telefone: form.telefone.trim(),
              endereco: form.endereco.trim().toUpperCase(),
              logo_url: form.logoUrl || null,
            })
            .eq('id', usuario.empresaId);
          if (fallbackErr) throw fallbackErr;
        } else {
          throw error;
        }
      }

      await refreshUsuario();
      mostrar('sucesso', 'Dados da clínica atualizados com sucesso!');
    } catch (err: any) {
      console.error('Erro ao salvar config psicóloga:', err);
      mostrar('erro', err?.message || 'Erro ao salvar configurações.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-fade-in pb-10">
      <div>
        <span className="text-[10px] font-black uppercase tracking-widest text-purple-400">
          Psicóloga Credenciada PF
        </span>
        <h1 className="text-2xl font-bold text-white mt-0.5">Minha Clínica & Configurações</h1>
        <p className="text-gray-400 text-sm mt-1">
          Configure os dados da clínica, logotipo e despachantes parceiros para seleção rápida nos agendamentos.
        </p>
      </div>

      {/* Card 1: Dados da Clínica e Logo */}
      <form onSubmit={handleSalvar} className="card space-y-5 border-purple-500/20">
        {/* Logo */}
        <div className="flex items-center gap-4 pb-4 border-b border-brand-dark-5">
          <div className="w-20 h-20 rounded-2xl bg-brand-dark-3 border border-brand-dark-5 flex items-center justify-center overflow-hidden shrink-0">
            {form.logoUrl ? (
              <img
                src={form.logoUrl}
                alt="Logo"
                className="w-full h-full object-contain p-1"
                onError={e => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
              />
            ) : (
              <Building2 size={28} className="text-purple-400/60" />
            )}
          </div>
          <div className="space-y-2 flex-1">
            <p className="text-xs font-bold text-white">Logotipo da Clínica (Opcional)</p>
            <input
              ref={fileInputLogoRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              className="hidden"
              onChange={handleUploadLogo}
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={processandoLogo}
                onClick={() => fileInputLogoRef.current?.click()}
                className="btn-ghost text-xs border border-brand-dark-5 py-1.5 px-3 flex items-center gap-1.5"
              >
                {processandoLogo ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                {processandoLogo ? 'Processando...' : 'Escolher Logotipo'}
              </button>
              {form.logoUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setForm(f => ({ ...f, logoUrl: '' }));
                    mostrar('info', 'Logotipo removido. Clique em "Salvar Configurações" para confirmar.');
                  }}
                  className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1 font-semibold px-2 py-1"
                >
                  <Trash2 size={13} /> Remover
                </button>
              )}
            </div>
            <p className="text-[10px] text-gray-500">
              PNG, JPG ou WEBP. Redimensionado automaticamente para 350x350px.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label">Nome da Clínica / Consultório</label>
            <div className="relative">
              <Building2 size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                type="text"
                className="input pl-9"
                placeholder="Ex: Clínica Metra"
                value={form.razaoSocial}
                onChange={e => setForm(f => ({ ...f, razaoSocial: e.target.value }))}
              />
            </div>
          </div>
          <div>
            <label className="label">Nome da Psicóloga</label>
            <div className="relative">
              <User size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                type="text"
                className="input pl-9"
                placeholder="Ex: Dra. Millena Queluz"
                value={form.responsavelNome}
                onChange={e => setForm(f => ({ ...f, responsavelNome: e.target.value }))}
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="label">Registro CRP</label>
            <div className="relative">
              <ShieldCheck size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                type="text"
                className="input pl-9 uppercase"
                placeholder="Ex: 09/12345"
                value={form.crp}
                onChange={e => setForm(f => ({ ...f, crp: e.target.value }))}
              />
            </div>
          </div>
          <div>
            <label className="label">WhatsApp / Telefone</label>
            <div className="relative">
              <Phone size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                type="text"
                className="input pl-9"
                placeholder="(64) 99999-9999"
                value={form.telefone}
                onChange={e => setForm(f => ({ ...f, telefone: e.target.value }))}
              />
            </div>
          </div>
          <div>
            <label className="label">Valor Padrão do Laudo (R$)</label>
            <div className="relative">
              <DollarSign size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                type="number"
                step="0.01"
                min="0"
                className="input pl-9"
                value={form.valorLaudoPadrao}
                onChange={e => setForm(f => ({ ...f, valorLaudoPadrao: e.target.value }))}
              />
            </div>
          </div>
        </div>

        <div>
          <label className="label">Endereço Padrão de Atendimento</label>
          <div className="relative">
            <MapPin size={14} className="absolute left-3 top-3 text-gray-500" />
            <input
              type="text"
              className="input pl-9 uppercase"
              placeholder="EX: CLÍNICA METRA — RUA X, CENTRO, RIO VERDE-GO"
              value={form.endereco}
              onChange={e => setForm(f => ({ ...f, endereco: e.target.value }))}
            />
          </div>
          <p className="text-[11px] text-gray-500 mt-1">
            Este endereço é preenchido automaticamente em todos os novos agendamentos e na confirmação do WhatsApp.
          </p>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={salvando}
            className="btn-primary bg-purple-600 hover:bg-purple-500 px-6"
          >
            <Save size={16} />
            {salvando ? 'Salvando...' : 'Salvar Configurações'}
          </button>
        </div>
      </form>

      {/* Card 2: Despachantes Parceiros Pré-Cadastrados */}
      <div className="card space-y-5 border-purple-500/20">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Users size={18} className="text-purple-400" />
            Despachantes Parceiros
          </h2>
          <p className="text-xs text-gray-400 mt-1">
            Cadastre os despachantes que encaminham candidatos. Eles aparecerão prontos para seleção na tela de agendamento.
          </p>
        </div>

        <form onSubmit={handleAdicionarDespachante} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-6">
            <input
              type="text"
              className="input uppercase text-xs"
              placeholder="NOME DO DESPACHANTE / ESCRITÓRIO"
              value={novoDespNome}
              onChange={e => setNovoDespNome(e.target.value)}
              required
            />
          </div>
          <div className="sm:col-span-4">
            <input
              type="tel"
              className="input text-xs"
              placeholder="WhatsApp (opcional)"
              value={novoDespContato}
              onChange={e => setNovoDespContato(formatarTel(e.target.value))}
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={salvandoDespachantes || !novoDespNome.trim()}
              className="btn-primary bg-purple-600 hover:bg-purple-500 w-full h-full justify-center text-xs py-2.5"
            >
              <Plus size={15} />
              Add
            </button>
          </div>
        </form>

        {despachantes.length === 0 ? (
          <div className="text-center py-6 bg-brand-dark-3/40 rounded-xl border border-dashed border-brand-dark-5">
            <p className="text-xs text-gray-500">
              Nenhum despachante pré-cadastrado ainda. Adicione acima para selecionar com 1 clique nos agendamentos.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-brand-dark-5 border border-brand-dark-5 rounded-xl overflow-hidden bg-brand-dark-3/30">
            {despachantes.map(desp => (
              <div key={desp.id} className="px-4 py-3 flex items-center justify-between gap-3">
                {editandoDespId === desp.id ? (
                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      className="input uppercase text-xs py-1.5"
                      value={editandoDespNome}
                      onChange={e => setEditandoDespNome(e.target.value)}
                      autoFocus
                    />
                    <input
                      type="tel"
                      className="input text-xs py-1.5"
                      placeholder="WhatsApp (opcional)"
                      value={editandoDespContato}
                      onChange={e => setEditandoDespContato(formatarTel(e.target.value))}
                    />
                  </div>
                ) : (
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white uppercase truncate">{desp.nome}</p>
                    {desp.contato && (
                      <p className="text-[11px] text-gray-400">{desp.contato}</p>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-1 shrink-0">
                  {editandoDespId === desp.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleSalvarEdicaoDespachante(desp.id)}
                        className="p-1.5 text-emerald-400 hover:bg-emerald-500/15 rounded-lg"
                        title="Salvar"
                      >
                        <Check size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditandoDespId(null)}
                        className="p-1.5 text-gray-400 hover:text-white rounded-lg"
                        title="Cancelar"
                      >
                        <X size={15} />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditandoDespId(desp.id);
                          setEditandoDespNome(desp.nome);
                          setEditandoDespContato(desp.contato || '');
                        }}
                        className="p-1.5 text-gray-400 hover:text-purple-300 rounded-lg transition-colors"
                        title="Editar despachante"
                      >
                        <Edit2 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExcluirDespachante(desp)}
                        className="p-1.5 text-gray-400 hover:text-red-400 rounded-lg transition-colors"
                        title="Remover despachante"
                      >
                        <Trash2 size={14} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Card 3: App no Celular (iPhone / Android) e Lembrete de Fim do Dia */}
      <div className="card space-y-4 border-purple-500/20">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Bell size={18} className="text-purple-400" />
            App no Celular & Lembrete de Fim do Dia
          </h2>
          <p className="text-xs text-gray-400 mt-1">
            Ative as notificações neste aparelho e escolha o horário preferido (ou desative) para o lembrete diário de baixa de agendamentos (Concluído ou Não Compareceu).
          </p>
        </div>

        <ControleHorarioPushDiario
          horarioPadrao="18:30"
          accent="purple"
          descricaoAtivo="Lembrete de Fechamento do Dia (se houver pendências)"
          onNotificar={(tipo, msg) => mostrar(tipo, msg)}
        />

        {ehIOS && !pwaInstalado && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 space-y-1">
            <p className="font-bold text-amber-300">📱 Usando iPhone?</p>
            <p>
              Para ativar notificações no iPhone, primeiro salve o Portal G CAC na <strong>Tela de Início</strong> pelo Safari (botão <strong>Compartilhar ↑ → Adicionar à Tela de Início</strong>) e abra o app pelo ícone criado.
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          {suportaPush ? (
            <button
              type="button"
              disabled={carregandoPush}
              onClick={handleTogglePush}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all border ${
                pushAtivo
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                  : 'bg-purple-600 hover:bg-purple-500 text-white border-purple-500/40'
              }`}
            >
              {pushAtivo ? <BellOff size={15} /> : <Bell size={15} />}
              {carregandoPush
                ? 'Processando...'
                : pushAtivo
                  ? 'Notificações Ativas (Clique p/ Desativar)'
                  : 'Ativar Lembrete no Celular'}
            </button>
          ) : (
            <span className="text-xs text-gray-400 bg-brand-dark-3 px-3 py-2 rounded-xl border border-brand-dark-5">
              {ehIOS
                ? 'Instale na Tela de Início pelo Safari para liberar notificações neste iPhone.'
                : 'Este navegador não suporta notificações push.'}
            </span>
          )}

          {pushAtivo && (
            <button
              type="button"
              disabled={testandoPush}
              onClick={handleTestarPush}
              className="btn-ghost text-xs border border-brand-dark-5 py-2.5 px-3.5"
            >
              {testandoPush ? 'Enviando...' : 'Testar Notificação'}
            </button>
          )}

          {!pwaInstalado && (
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('gcac-abrir-instalar-pwa'))}
              className="btn-ghost text-xs border border-purple-500/30 text-purple-300 hover:text-white py-2.5 px-3.5 flex items-center gap-1.5"
            >
              <Smartphone size={14} />
              Como Instalar no iPhone / Android
            </button>
          )}
        </div>
      </div>

      {/* Conta conectada */}
      <div className="card flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-white">{usuario?.nome}</p>
          <p className="text-xs text-gray-500">{usuario?.email}</p>
        </div>
        <button
          type="button"
          onClick={logout}
          className="btn-danger-soft text-xs px-4 py-2 flex items-center gap-2"
        >
          <LogOut size={15} />
          Sair da Conta
        </button>
      </div>

      <Notificacao {...notif} onFechar={fechar} />
    </div>
  );
}
