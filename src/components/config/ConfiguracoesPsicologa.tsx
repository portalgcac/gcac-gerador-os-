import React, { useState, useEffect } from 'react';
import { Save, Building2, User, MapPin, Phone, DollarSign, ShieldCheck, LogOut, Upload, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../db/supabase';
import { Notificacao, useNotificacao } from '../common/Notificacao';
import { compressImage } from '../../utils/fileUtils';

export function ConfiguracoesPsicologa() {
  const { usuario, refreshUsuario, logout } = useAuth();
  const { estado: notif, mostrar, fechar } = useNotificacao();
  const [salvando, setSalvando] = useState(false);

  const [form, setForm] = useState({
    razaoSocial: usuario?.dadosEmpresa?.razaoSocialFantasia || usuario?.empresaNome || '',
    responsavelNome: usuario?.dadosEmpresa?.responsavelNome || usuario?.nome || '',
    crp: usuario?.dadosEmpresa?.crp || '',
    telefone: usuario?.dadosEmpresa?.contatoTelefone || usuario?.contato || '',
    endereco: usuario?.dadosEmpresa?.endereco || '',
    valorLaudoPadrao: String(usuario?.dadosEmpresa?.valorLaudoPadrao ?? 300),
    logoUrl: usuario?.dadosEmpresa?.logoUrl || '',
  });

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
    }
  }, [usuario]);

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImage(file, 400, 0.85);
      setForm(f => ({ ...f, logoUrl: compressed }));
    } catch {
      mostrar('erro', 'Não foi possível processar a imagem.');
    }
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
        <h1 className="text-2xl font-bold text-white mt-0.5">Minha Clínica & Padrões</h1>
        <p className="text-gray-400 text-sm mt-1">
          Os dados abaixo preenchem automaticamente seus agendamentos, confirmações de WhatsApp e PDFs.
        </p>
      </div>

      <form onSubmit={handleSalvar} className="card space-y-5 border-purple-500/20">
        {/* Logo */}
        <div className="flex items-center gap-4 pb-4 border-b border-brand-dark-5">
          <div className="w-20 h-20 rounded-2xl bg-brand-dark-3 border border-brand-dark-5 flex items-center justify-center overflow-hidden shrink-0">
            {form.logoUrl ? (
              <img src={form.logoUrl} alt="Logo" className="w-full h-full object-contain p-1" />
            ) : (
              <Building2 size={28} className="text-purple-400/60" />
            )}
          </div>
          <div className="space-y-2">
            <p className="text-xs font-bold text-white">Logotipo da Clínica (Opcional)</p>
            <div className="flex items-center gap-2">
              <label className="btn-ghost text-xs border border-brand-dark-5 cursor-pointer py-1.5 px-3">
                <Upload size={14} /> Enviar Logo
                <input type="file" accept="image/*" className="hidden" onChange={handleUploadLogo} />
              </label>
              {form.logoUrl && (
                <button
                  type="button"
                  onClick={() => setForm(f => ({ ...f, logoUrl: '' }))}
                  className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1 font-semibold"
                >
                  <Trash2 size={13} /> Remover
                </button>
              )}
            </div>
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
