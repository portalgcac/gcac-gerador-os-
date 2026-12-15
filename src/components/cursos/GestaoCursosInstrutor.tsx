import React, { useState, useMemo } from 'react';
import { v4 as uuidv4 } from 'uuid';
import {
  GraduationCap,
  Plus,
  Search,
  Calendar,
  Clock,
  MapPin,
  Users,
  DollarSign,
  CheckCircle2,
  X,
  Edit2,
  Trash2,
  UserPlus,
  Printer,
  Crosshair,
  Award,
  AlertTriangle,
  ArrowLeft,
  RefreshCw,
  CreditCard,
  TrendingUp,
  UserCheck,
  UserX,
  Wallet,
} from 'lucide-react';
import {
  CursoTreinamento,
  AlunoCurso,
  ModalidadeCurso,
  StatusPagamentoAlunoCurso,
  PresencaAlunoCurso,
  Cliente,
} from '../../types';
import { useCursos } from '../../context/CursosContext';
import { useClientes } from '../../context/ClientesContext';
import { useAuth } from '../../context/AuthContext';
import { lerClubesLocais } from '../config/ConfiguracoesInstrutor';
import { formatarMoeda, removerAcentos } from '../../utils/formatters';
import { Notificacao, useNotificacao } from '../common/Notificacao';
import { imprimirPautaCurso } from '../../services/geradorPdfCurso';

const MODALIDADES_CURSO: ModalidadeCurso[] = [
  'Curso em Grupo',
  'Aula Particular',
  'Treinamento Tático',
  'Clínica / Workshop',
  'Habitualidade',
];

const FORMAS_PAGAMENTO_CURSO = [
  'PIX',
  'Dinheiro',
  'Cartão de Crédito',
  'Cartão de Débito',
  'Transferência',
  'Acerto c/ Despachante',
];

export function calcularResumoFinanceiroCurso(curso: CursoTreinamento) {
  let previsto = 0;
  let recebido = 0;
  let aReceber = 0;
  let repassePista = 0;
  let presentes = 0;
  let faltas = 0;
  let pagos = 0;

  (curso.alunos || []).forEach(al => {
    const insc = Number(al.valorInscricao || 0);
    const pago = al.statusPagamento === 'pago' || al.statusPagamento === 'parcial' ? Number(al.valorPago || 0) : 0;
    const pista = Number(al.taxaPista || 0);

    if (al.statusPagamento !== 'cortesia') {
      previsto += insc;
      recebido += pago;
      aReceber += Math.max(0, insc - pago);
    }
    if (al.statusPagamento === 'pago') pagos += 1;

    // Repasse de pista entra para quem não faltou (presente ou pendente)
    if (curso.taxaPistaRepasse && pista > 0 && al.presenca !== 'faltou') {
      repassePista += pista;
    }

    if (al.presenca === 'presente') presentes += 1;
    if (al.presenca === 'faltou') faltas += 1;
  });

  const custos = Number(curso.custosExtras || 0);
  const lucroLiquido = recebido - repassePista - custos;

  return {
    previsto,
    recebido,
    aReceber,
    repassePista,
    custos,
    lucroLiquido,
    presentes,
    faltas,
    pagos,
    totalAlunos: (curso.alunos || []).length,
  };
}

export function GestaoCursosInstrutor() {
  const { usuario } = useAuth();
  const {
    cursos,
    estaCarregando,
    tabelaIndisponivel,
    criarCurso,
    atualizarCurso,
    deletarCurso,
    salvarAlunosCurso,
    concluirCurso,
    reabrirCurso,
  } = useCursos();
  const { clientes, criarCliente } = useClientes();
  const { estado: notif, mostrar, fechar } = useNotificacao();

  const clubesInstrutor = useMemo(() => {
    const doBanco = usuario?.dadosEmpresa?.clubesParceiros || [];
    return doBanco.length > 0 ? doBanco : lerClubesLocais(usuario?.empresaId);
  }, [usuario?.dadosEmpresa?.clubesParceiros, usuario?.empresaId]);

  const valorAulaPadrao = usuario?.dadosEmpresa?.valorAulaPadrao != null ? Number(usuario.dadosEmpresa.valorAulaPadrao) : 250;

  const [filtroStatus, setFiltroStatus] = useState<'todos' | 'agendado' | 'concluido'>('todos');
  const [busca, setBusca] = useState('');

  // Curso selecionado para gestão completa (alunos + financeiro + fechamento)
  const [cursoSelecionadoId, setCursoSelecionadoId] = useState<string | null>(null);
  const cursoSelecionado = useMemo(
    () => cursos.find(c => c.id === cursoSelecionadoId) || null,
    [cursos, cursoSelecionadoId]
  );

  // Modal Criar/Editar Curso
  const [modalCursoAberto, setModalCursoAberto] = useState(false);
  const [cursoEditando, setCursoEditando] = useState<CursoTreinamento | null>(null);
  const [salvandoCurso, setSalvandoCurso] = useState(false);

  const hojeIso = new Date().toISOString().split('T')[0];

  const [formCurso, setFormCurso] = useState({
    titulo: '',
    modalidade: 'Curso em Grupo' as ModalidadeCurso,
    data: hojeIso,
    horario: '08:00H',
    local: clubesInstrutor[0]?.nome || '',
    armasCalibres: '',
    vagas: '10',
    valorPorAluno: String(valorAulaPadrao),
    taxaPistaPorAluno: String(clubesInstrutor[0]?.taxaPistaDia ?? 0),
    taxaPistaRepasse: clubesInstrutor[0]?.taxaCobradaPeloInstrutor ?? true,
    custosExtras: '0',
    descricaoCustos: '',
    observacoes: '',
  });

  // Modal Adicionar Aluno ao Curso
  const [modalAlunoAberto, setModalAlunoAberto] = useState(false);
  const [focoBuscaAluno, setFocoBuscaAluno] = useState(false);
  const [salvandoAluno, setSalvandoAluno] = useState(false);
  const [formAluno, setFormAluno] = useState({
    clienteId: '' as string,
    nome: '',
    cpf: '',
    contato: '',
    valorInscricao: '0',
    taxaPista: '0',
    statusPagamento: 'pendente' as StatusPagamentoAlunoCurso,
    valorPago: '0',
    formaPagamento: 'PIX',
    dataPagamento: hojeIso,
    observacao: '',
    salvarNosClientes: true,
  });

  // Modal Editar Pagamento de Aluno
  const [alunoEditandoPgto, setAlunoEditandoPgto] = useState<AlunoCurso | null>(null);
  const [formPgtoAluno, setFormPgtoAluno] = useState({
    valorInscricao: '0',
    taxaPista: '0',
    statusPagamento: 'pago' as StatusPagamentoAlunoCurso,
    valorPago: '0',
    formaPagamento: 'PIX',
    dataPagamento: hojeIso,
    observacao: '',
  });

  // Modal Concluir Curso
  const [modalConcluirAberto, setModalConcluirAberto] = useState(false);
  const [marcarPendentesPresentes, setMarcarPendentesPresentes] = useState(true);
  const [concluindoCurso, setConcluindoCurso] = useState(false);

  const abrirModalNovoCurso = () => {
    const primeiroClube = clubesInstrutor[0];
    setCursoEditando(null);
    setFormCurso({
      titulo: '',
      modalidade: 'Curso em Grupo',
      data: hojeIso,
      horario: '08:00H',
      local: primeiroClube?.nome || '',
      armasCalibres: '',
      vagas: '10',
      valorPorAluno: String(valorAulaPadrao),
      taxaPistaPorAluno: String(primeiroClube?.taxaPistaDia ?? 0),
      taxaPistaRepasse: primeiroClube?.taxaCobradaPeloInstrutor ?? true,
      custosExtras: '0',
      descricaoCustos: '',
      observacoes: '',
    });
    setModalCursoAberto(true);
  };

  const abrirModalEditarCurso = (c: CursoTreinamento) => {
    setCursoEditando(c);
    setFormCurso({
      titulo: c.titulo,
      modalidade: c.modalidade,
      data: c.data,
      horario: c.horario || '',
      local: c.local || '',
      armasCalibres: c.armasCalibres || '',
      vagas: String(c.vagas || 10),
      valorPorAluno: String(c.valorPorAluno ?? 0),
      taxaPistaPorAluno: String(c.taxaPistaPorAluno ?? 0),
      taxaPistaRepasse: c.taxaPistaRepasse,
      custosExtras: String(c.custosExtras ?? 0),
      descricaoCustos: c.descricaoCustos || '',
      observacoes: c.observacoes || '',
    });
    setModalCursoAberto(true);
  };

  const handleSalvarCurso = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCurso.titulo.trim() || !formCurso.data) {
      mostrar('erro', 'Informe o título e a data do curso/treinamento.');
      return;
    }
    setSalvandoCurso(true);
    try {
      const payload = {
        titulo: formCurso.titulo.trim(),
        modalidade: formCurso.modalidade,
        data: formCurso.data,
        horario: formCurso.horario.trim(),
        local: formCurso.local.trim().toUpperCase(),
        armasCalibres: formCurso.armasCalibres.trim(),
        vagas: Math.max(1, parseInt(formCurso.vagas, 10) || 1),
        valorPorAluno: Math.max(0, parseFloat(formCurso.valorPorAluno.replace(',', '.')) || 0),
        taxaPistaPorAluno: Math.max(0, parseFloat(formCurso.taxaPistaPorAluno.replace(',', '.')) || 0),
        taxaPistaRepasse: formCurso.taxaPistaRepasse,
        custosExtras: Math.max(0, parseFloat(formCurso.custosExtras.replace(',', '.')) || 0),
        descricaoCustos: formCurso.descricaoCustos.trim(),
        observacoes: formCurso.observacoes.trim(),
      };

      if (cursoEditando) {
        await atualizarCurso(cursoEditando.id, payload);
        mostrar('sucesso', 'Curso/Treinamento atualizado com sucesso!');
      } else {
        const novoId = await criarCurso({
          ...payload,
          status: 'agendado',
          alunos: [],
        });
        setCursoSelecionadoId(novoId);
        mostrar('sucesso', 'Curso criado! Agora você já pode adicionar os alunos da turma.');
      }
      setModalCursoAberto(false);
    } catch (err: any) {
      mostrar('erro', err?.message || 'Erro ao salvar curso. Verifique se a migração SQL foi executada.');
    } finally {
      setSalvandoCurso(false);
    }
  };

  const handleExcluirCurso = async (c: CursoTreinamento) => {
    if (!window.confirm(`Deseja excluir o curso "${c.titulo}" e todos os registros de alunos desta turma?`)) return;
    try {
      await deletarCurso(c.id);
      if (cursoSelecionadoId === c.id) setCursoSelecionadoId(null);
      mostrar('sucesso', 'Curso excluído.');
    } catch (err: any) {
      mostrar('erro', err?.message || 'Erro ao excluir curso.');
    }
  };

  // ── Gestão de Alunos na Turma ─────────────────────────────────────────────
  const abrirModalNovoAluno = (curso: CursoTreinamento) => {
    const taxaCobrada = curso.taxaPistaRepasse ? Number(curso.taxaPistaPorAluno || 0) : 0;
    const valorPadraoTotal = Number(curso.valorPorAluno || 0) + taxaCobrada;
    setFormAluno({
      clienteId: '',
      nome: '',
      cpf: '',
      contato: '',
      valorInscricao: String(valorPadraoTotal),
      taxaPista: String(curso.taxaPistaPorAluno || 0),
      statusPagamento: 'pendente',
      valorPago: String(valorPadraoTotal),
      formaPagamento: 'PIX',
      dataPagamento: hojeIso,
      observacao: '',
      salvarNosClientes: true,
    });
    setModalAlunoAberto(true);
  };

  const clientesSugeridos = useMemo(() => {
    if (!formAluno.nome.trim()) return [];
    const termo = removerAcentos(formAluno.nome.toLowerCase());
    return clientes
      .filter(
        c =>
          removerAcentos(c.nome.toLowerCase()).includes(termo) ||
          (c.cpf && c.cpf.includes(formAluno.nome))
      )
      .slice(0, 6);
  }, [clientes, formAluno.nome]);

  const selecionarClienteParaCurso = (c: Cliente) => {
    setFormAluno(f => ({
      ...f,
      clienteId: c.id,
      nome: c.nome,
      cpf: c.cpf || '',
      contato: c.contato || '',
      salvarNosClientes: false,
    }));
    setFocoBuscaAluno(false);
  };

  const handleCPF = (v: string) => {
    const n = v.replace(/\D/g, '').slice(0, 11);
    return n
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
      .replace(/(\d{3})\.(\d{3})\.(\d{3})(\d)/, '$1.$2.$3-$4');
  };

  const handleTel = (v: string) => {
    const n = v.replace(/\D/g, '').slice(0, 11);
    if (!n) return '';
    return n.length <= 10
      ? n.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3')
      : n.replace(/(\d{2})(\d{5})(\d{0,4})/, '($1) $2-$3');
  };

  const handleAdicionarAluno = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cursoSelecionado || !formAluno.nome.trim()) return;

    setSalvandoAluno(true);
    try {
      let clienteIdFinal = formAluno.clienteId || undefined;

      // Opcionalmente salvar aluno também na base de Alunos/Candidatos
      if (!clienteIdFinal && formAluno.salvarNosClientes && formAluno.cpf.replace(/\D/g, '').length === 11) {
        const jaExiste = clientes.find(
          c => c.cpf.replace(/\D/g, '') === formAluno.cpf.replace(/\D/g, '')
        );
        if (jaExiste) {
          clienteIdFinal = jaExiste.id;
        } else {
          try {
            clienteIdFinal = await criarCliente({
              nome: formAluno.nome.trim().toUpperCase(),
              cpf: formAluno.cpf.trim(),
              contato: formAluno.contato.trim(),
              senhaGov: '',
              filiadoProTiro: false,
              clubeFiliado: '',
              observacoes: '',
              endereco: '',
            });
          } catch {
            // Se falhar cadastro auxiliar, não impede inscrição no curso
          }
        }
      }

      const valorInsc = Math.max(0, parseFloat(formAluno.valorInscricao.replace(',', '.')) || 0);
      const taxaP = Math.max(0, parseFloat(formAluno.taxaPista.replace(',', '.')) || 0);
      const valorPg =
        formAluno.statusPagamento === 'pago'
          ? Math.max(0, parseFloat(formAluno.valorPago.replace(',', '.')) || valorInsc)
          : formAluno.statusPagamento === 'parcial'
            ? Math.max(0, parseFloat(formAluno.valorPago.replace(',', '.')) || 0)
            : 0;

      const novoAluno: AlunoCurso = {
        id: uuidv4(),
        clienteId: clienteIdFinal,
        nome: formAluno.nome.trim().toUpperCase(),
        cpf: formAluno.cpf.trim() || undefined,
        contato: formAluno.contato.trim() || undefined,
        valorInscricao: valorInsc,
        taxaPista: taxaP,
        valorPago: valorPg,
        statusPagamento: formAluno.statusPagamento,
        formaPagamento:
          formAluno.statusPagamento === 'pago' || formAluno.statusPagamento === 'parcial'
            ? formAluno.formaPagamento
            : undefined,
        dataPagamento:
          formAluno.statusPagamento === 'pago' || formAluno.statusPagamento === 'parcial'
            ? formAluno.dataPagamento || hojeIso
            : undefined,
        presenca: cursoSelecionado.status === 'concluido' ? 'presente' : 'pendente',
        certificadoEmitido: false,
        observacao: formAluno.observacao.trim() || undefined,
      };

      await salvarAlunosCurso(cursoSelecionado.id, [...cursoSelecionado.alunos, novoAluno]);
      setModalAlunoAberto(false);
      mostrar('sucesso', `${novoAluno.nome} inscrito na turma!`);
    } catch (err: any) {
      mostrar('erro', err?.message || 'Erro ao adicionar aluno.');
    } finally {
      setSalvandoAluno(false);
    }
  };

  const handleAlterarPresenca = async (alunoId: string, presenca: PresencaAlunoCurso) => {
    if (!cursoSelecionado) return;
    const novaLista = cursoSelecionado.alunos.map(al =>
      al.id === alunoId ? { ...al, presenca } : al
    );
    await salvarAlunosCurso(cursoSelecionado.id, novaLista);
  };

  const handleToggleCertificado = async (alunoId: string) => {
    if (!cursoSelecionado) return;
    const novaLista = cursoSelecionado.alunos.map(al =>
      al.id === alunoId ? { ...al, certificadoEmitido: !al.certificadoEmitido } : al
    );
    await salvarAlunosCurso(cursoSelecionado.id, novaLista);
  };

  const handleRemoverAluno = async (aluno: AlunoCurso) => {
    if (!cursoSelecionado) return;
    if (!window.confirm(`Remover ${aluno.nome} desta turma?`)) return;
    const novaLista = cursoSelecionado.alunos.filter(a => a.id !== aluno.id);
    await salvarAlunosCurso(cursoSelecionado.id, novaLista);
    mostrar('info', 'Aluno removido da turma.');
  };

  const abrirModalPgtoAluno = (aluno: AlunoCurso) => {
    setAlunoEditandoPgto(aluno);
    setFormPgtoAluno({
      valorInscricao: String(aluno.valorInscricao ?? 0),
      taxaPista: String(aluno.taxaPista ?? 0),
      statusPagamento: aluno.statusPagamento === 'pendente' ? 'pago' : aluno.statusPagamento,
      valorPago: String(aluno.valorPago > 0 ? aluno.valorPago : aluno.valorInscricao || 0),
      formaPagamento: aluno.formaPagamento || 'PIX',
      dataPagamento: aluno.dataPagamento || hojeIso,
      observacao: aluno.observacao || '',
    });
  };

  const handleSalvarPgtoAluno = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cursoSelecionado || !alunoEditandoPgto) return;

    const valorInsc = Math.max(0, parseFloat(formPgtoAluno.valorInscricao.replace(',', '.')) || 0);
    const taxaP = Math.max(0, parseFloat(formPgtoAluno.taxaPista.replace(',', '.')) || 0);
    const valorPg =
      formPgtoAluno.statusPagamento === 'pago' || formPgtoAluno.statusPagamento === 'parcial'
        ? Math.max(0, parseFloat(formPgtoAluno.valorPago.replace(',', '.')) || 0)
        : 0;

    const novaLista = cursoSelecionado.alunos.map(al =>
      al.id === alunoEditandoPgto.id
        ? {
            ...al,
            valorInscricao: valorInsc,
            taxaPista: taxaP,
            statusPagamento: formPgtoAluno.statusPagamento,
            valorPago: valorPg,
            formaPagamento:
              formPgtoAluno.statusPagamento === 'pago' || formPgtoAluno.statusPagamento === 'parcial'
                ? formPgtoAluno.formaPagamento
                : undefined,
            dataPagamento:
              formPgtoAluno.statusPagamento === 'pago' || formPgtoAluno.statusPagamento === 'parcial'
                ? formPgtoAluno.dataPagamento || hojeIso
                : undefined,
            observacao: formPgtoAluno.observacao.trim() || undefined,
          }
        : al
    );

    await salvarAlunosCurso(cursoSelecionado.id, novaLista);
    setAlunoEditandoPgto(null);
    mostrar('sucesso', 'Pagamento do aluno atualizado!');
  };

  const handleConfirmarConclusaoCurso = async () => {
    if (!cursoSelecionado) return;
    setConcluindoCurso(true);
    try {
      const alunosFinais = marcarPendentesPresentes
        ? cursoSelecionado.alunos.map(al =>
            al.presenca === 'pendente' ? { ...al, presenca: 'presente' as PresencaAlunoCurso } : al
          )
        : cursoSelecionado.alunos;
      await concluirCurso(cursoSelecionado.id, alunosFinais);
      setModalConcluirAberto(false);
      mostrar('sucesso', 'Curso marcado como CONCLUÍDO (Ministrado)!');
    } catch (err: any) {
      mostrar('erro', err?.message || 'Erro ao concluir curso.');
    } finally {
      setConcluindoCurso(false);
    }
  };

  // KPIs Gerais de Cursos
  const resumoGeral = useMemo(() => {
    let agendados = 0;
    let concluidos = 0;
    let totalAlunos = 0;
    let totalRecebido = 0;
    let totalAReceber = 0;

    cursos.forEach(c => {
      if (c.status === 'concluido') concluidos += 1;
      else if (c.status === 'agendado' || c.status === 'em_andamento') agendados += 1;
      const r = calcularResumoFinanceiroCurso(c);
      totalAlunos += r.totalAlunos;
      totalRecebido += r.recebido;
      totalAReceber += r.aReceber;
    });

    return { agendados, concluidos, totalAlunos, totalRecebido, totalAReceber };
  }, [cursos]);

  const cursosFiltrados = useMemo(() => {
    const termo = removerAcentos(busca.toLowerCase().trim());
    return cursos.filter(c => {
      if (filtroStatus === 'agendado' && c.status !== 'agendado' && c.status !== 'em_andamento') return false;
      if (filtroStatus === 'concluido' && c.status !== 'concluido') return false;
      if (!termo) return true;
      return (
        removerAcentos(c.titulo.toLowerCase()).includes(termo) ||
        removerAcentos((c.local || '').toLowerCase()).includes(termo) ||
        removerAcentos((c.modalidade || '').toLowerCase()).includes(termo) ||
        (c.alunos || []).some(al => removerAcentos(al.nome.toLowerCase()).includes(termo))
      );
    });
  }, [cursos, filtroStatus, busca]);

  // ═══════════════════════════════════════════════════════════════════════════
  // VISÃO INTERNA DE UMA TURMA / CURSO SELECIONADO
  // ═══════════════════════════════════════════════════════════════════════════
  if (cursoSelecionado) {
    const fin = calcularResumoFinanceiroCurso(cursoSelecionado);
    const concluido = cursoSelecionado.status === 'concluido';

    return (
      <div className="space-y-6 pb-20 animate-in fade-in duration-300">
        <Notificacao {...notif} onFechar={fechar} />

        {/* Header da Turma */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => setCursoSelecionadoId(null)}
              className="p-2.5 bg-brand-dark-3 hover:bg-brand-dark-4 text-gray-300 hover:text-white rounded-xl border border-brand-dark-5 shrink-0 mt-0.5"
            >
              <ArrowLeft size={18} />
            </button>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  {cursoSelecionado.modalidade}
                </span>
                {concluido ? (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1">
                    <CheckCircle2 size={11} /> Ministrado / Concluído
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-sky-500/15 text-sky-300 border border-sky-500/30">
                    Agendado / Turma Aberta
                  </span>
                )}
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-white mt-1">{cursoSelecionado.titulo}</h1>
              <div className="flex flex-wrap items-center gap-3 text-xs text-gray-400 mt-1">
                <span className="flex items-center gap-1">
                  <Calendar size={13} className="text-amber-400" />
                  {cursoSelecionado.data.split('-').reverse().join('/')}
                </span>
                {cursoSelecionado.horario && (
                  <span className="flex items-center gap-1">
                    <Clock size={13} className="text-amber-400" />
                    {cursoSelecionado.horario}
                  </span>
                )}
                {cursoSelecionado.local && (
                  <span className="flex items-center gap-1 uppercase">
                    <MapPin size={13} className="text-amber-400" />
                    {cursoSelecionado.local}
                  </span>
                )}
                {cursoSelecionado.armasCalibres && (
                  <span className="flex items-center gap-1 text-gray-300">
                    <Crosshair size={13} className="text-amber-400" />
                    {cursoSelecionado.armasCalibres}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => imprimirPautaCurso(cursoSelecionado)}
              className="btn-ghost text-xs border border-amber-500/30 text-amber-300 hover:bg-amber-500/10 py-2.5 px-3.5"
            >
              <Printer size={15} /> Lista PDF
            </button>
            <button
              type="button"
              onClick={() => abrirModalEditarCurso(cursoSelecionado)}
              className="btn-ghost text-xs border border-brand-dark-5 py-2.5 px-3.5"
            >
              <Edit2 size={15} /> Editar Curso
            </button>
            {concluido ? (
              <button
                type="button"
                onClick={async () => {
                  if (window.confirm('Reabrir este curso para edição de turma/status?')) {
                    await reabrirCurso(cursoSelecionado.id);
                    mostrar('info', 'Curso reaberto.');
                  }
                }}
                className="btn-ghost text-xs border border-brand-dark-5 py-2.5 px-3.5"
              >
                <RefreshCw size={15} /> Reabrir
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setModalConcluirAberto(true)}
                className="btn-primary bg-emerald-600 hover:bg-emerald-500 text-xs py-2.5 px-4"
              >
                <CheckCircle2 size={16} /> Concluir Curso (Ministrado)
              </button>
            )}
          </div>
        </div>

        {/* Painel Financeiro da Turma */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="card p-3.5 border-emerald-500/20">
            <p className="text-[10px] font-black uppercase text-gray-400">Recebido na Turma</p>
            <p className="text-lg font-black text-emerald-400 mt-1">{formatarMoeda(fin.recebido)}</p>
            <p className="text-[10px] text-gray-500 mt-0.5">
              Previsto: {formatarMoeda(fin.previsto)}
            </p>
          </div>
          <div className="card p-3.5 border-amber-500/20">
            <p className="text-[10px] font-black uppercase text-gray-400">A Receber</p>
            <p className="text-lg font-black text-amber-400 mt-1">{formatarMoeda(fin.aReceber)}</p>
            <p className="text-[10px] text-gray-500 mt-0.5">
              {fin.pagos}/{fin.totalAlunos} quitados
            </p>
          </div>
          <div className="card p-3.5 border-sky-500/20">
            <p className="text-[10px] font-black uppercase text-gray-400">Repasse Pista Clube</p>
            <p className="text-lg font-black text-sky-400 mt-1">{formatarMoeda(fin.repassePista)}</p>
            <p className="text-[10px] text-gray-500 mt-0.5">
              {cursoSelecionado.taxaPistaRepasse
                ? `${formatarMoeda(cursoSelecionado.taxaPistaPorAluno)}/aluno`
                : 'Pago direto no clube'}
            </p>
          </div>
          <div className="card p-3.5 border-red-500/20">
            <p className="text-[10px] font-black uppercase text-gray-400">Custos do Curso</p>
            <p className="text-lg font-black text-red-400 mt-1">{formatarMoeda(fin.custos)}</p>
            <p className="text-[10px] text-gray-500 mt-0.5 truncate">
              {cursoSelecionado.descricaoCustos || 'Munição / alvos / insumos'}
            </p>
          </div>
          <div className="card p-3.5 col-span-2 lg:col-span-1 border-amber-500/30 bg-amber-500/5">
            <p className="text-[10px] font-black uppercase text-amber-300 flex items-center gap-1">
              <TrendingUp size={12} /> Lucro Líquido
            </p>
            <p className={`text-lg font-black mt-1 ${fin.lucroLiquido >= 0 ? 'text-white' : 'text-red-400'}`}>
              {formatarMoeda(fin.lucroLiquido)}
            </p>
            <p className="text-[10px] text-gray-400 mt-0.5">Recebido − Pista − Custos</p>
          </div>
        </div>

        {/* Lista de Alunos da Turma */}
        <div className="card space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Users size={18} className="text-amber-400" />
                Alunos Inscritos ({cursoSelecionado.alunos.length} / {cursoSelecionado.vagas} vagas)
              </h2>
              <p className="text-xs text-gray-400 mt-0.5">
                Cadastre quantos alunos participarem deste treinamento e controle presença, certificado e pagamento individual.
              </p>
            </div>
            <button
              type="button"
              onClick={() => abrirModalNovoAluno(cursoSelecionado)}
              className="btn-primary bg-amber-600 hover:bg-amber-500 text-xs py-2.5 px-4 shrink-0"
            >
              <UserPlus size={16} /> Adicionar Aluno
            </button>
          </div>

          {cursoSelecionado.alunos.length === 0 ? (
            <div className="py-12 text-center bg-brand-dark-3/40 rounded-2xl border border-dashed border-brand-dark-5 space-y-3">
              <Users size={36} className="text-gray-600 mx-auto" />
              <p className="text-sm text-gray-400">Nenhum aluno inscrito nesta turma ainda.</p>
              <button
                type="button"
                onClick={() => abrirModalNovoAluno(cursoSelecionado)}
                className="btn-primary bg-amber-600 hover:bg-amber-500 text-xs mx-auto"
              >
                <UserPlus size={15} /> Inscrever Primeiro Aluno
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {cursoSelecionado.alunos.map((al, idx) => {
                const restante =
                  al.statusPagamento === 'cortesia'
                    ? 0
                    : Math.max(0, Number(al.valorInscricao || 0) - Number(al.valorPago || 0));
                return (
                  <div
                    key={al.id}
                    className="p-3.5 rounded-xl bg-brand-dark-3/70 border border-brand-dark-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-black text-amber-400">#{idx + 1}</span>
                        <p className="font-bold text-white text-sm">{al.nome}</p>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${
                            al.statusPagamento === 'pago'
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : al.statusPagamento === 'parcial'
                                ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                                : al.statusPagamento === 'cortesia'
                                  ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                                  : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                          }`}
                        >
                          {al.statusPagamento === 'pago'
                            ? `Pago • ${formatarMoeda(al.valorPago)}${al.formaPagamento ? ` (${al.formaPagamento})` : ''}`
                            : al.statusPagamento === 'parcial'
                              ? `Parcial • Pago ${formatarMoeda(al.valorPago)} / Falta ${formatarMoeda(restante)}`
                              : al.statusPagamento === 'cortesia'
                                ? 'Cortesia'
                                : `A Receber • ${formatarMoeda(al.valorInscricao)}`}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-gray-400">
                        {al.cpf && <span>CPF: {al.cpf}</span>}
                        {al.contato && <span>Tel: {al.contato}</span>}
                        {al.taxaPista > 0 && (
                          <span className="text-amber-300/90">
                            Pista: {formatarMoeda(al.taxaPista)}
                          </span>
                        )}
                        {al.observacao && <span className="italic text-gray-500">"{al.observacao}"</span>}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {/* Presença */}
                      <button
                        type="button"
                        onClick={() =>
                          handleAlterarPresenca(
                            al.id,
                            al.presenca === 'presente' ? 'pendente' : 'presente'
                          )
                        }
                        className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase border flex items-center gap-1 transition-all ${
                          al.presenca === 'presente'
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                            : 'bg-brand-dark-2 text-gray-400 border-brand-dark-5 hover:text-white'
                        }`}
                      >
                        <UserCheck size={12} /> Presente
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleAlterarPresenca(
                            al.id,
                            al.presenca === 'faltou' ? 'pendente' : 'faltou'
                          )
                        }
                        className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase border flex items-center gap-1 transition-all ${
                          al.presenca === 'faltou'
                            ? 'bg-red-500/20 text-red-300 border-red-500/40'
                            : 'bg-brand-dark-2 text-gray-400 border-brand-dark-5 hover:text-white'
                        }`}
                      >
                        <UserX size={12} /> Faltou
                      </button>

                      {/* Certificado */}
                      <button
                        type="button"
                        onClick={() => handleToggleCertificado(al.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase border flex items-center gap-1 transition-all ${
                          al.certificadoEmitido
                            ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                            : 'bg-brand-dark-2 text-gray-400 border-brand-dark-5 hover:text-white'
                        }`}
                        title="Marcar se o certificado de conclusão foi emitido"
                      >
                        <Award size={12} /> {al.certificadoEmitido ? 'Certificado OK' : 'Certificado'}
                      </button>

                      {/* Pagamento */}
                      <button
                        type="button"
                        onClick={() => abrirModalPgtoAluno(al)}
                        className="px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 flex items-center gap-1"
                      >
                        <DollarSign size={12} /> Pagamento
                      </button>

                      <button
                        type="button"
                        onClick={() => handleRemoverAluno(al)}
                        className="p-1.5 rounded-lg text-gray-500 hover:text-red-400 hover:bg-red-500/10"
                        title="Remover aluno"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Modal Adicionar Aluno */}
        {modalAlunoAberto && (
          <div
            className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
            onClick={() => setModalAlunoAberto(false)}
          >
            <div
              className="bg-brand-dark-2 border border-amber-500/30 w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto"
              onClick={e => e.stopPropagation()}
            >
              <div className="p-4 border-b border-brand-dark-5 bg-brand-dark-3 flex items-center justify-between">
                <div>
                  <h3 className="text-white font-bold text-base">Inscrever Aluno na Turma</h3>
                  <p className="text-[11px] text-gray-400">{cursoSelecionado.titulo}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setModalAlunoAberto(false)}
                  className="text-gray-400 hover:text-white p-1"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleAdicionarAluno} className="p-5 space-y-4">
                <div className="relative">
                  <label className="label label-required">Nome do Aluno (busca automática)</label>
                  <input
                    type="text"
                    className="input uppercase"
                    placeholder="DIGITE PARA BUSCAR OU CADASTRAR NOVO ALUNO"
                    value={formAluno.nome}
                    onChange={e =>
                      setFormAluno(f => ({ ...f, nome: e.target.value, clienteId: '' }))
                    }
                    onFocus={() => setFocoBuscaAluno(true)}
                    onBlur={() => setTimeout(() => setFocoBuscaAluno(false), 200)}
                    required
                  />
                  {focoBuscaAluno && clientesSugeridos.length > 0 && (
                    <div className="absolute left-0 top-full mt-1 z-50 w-full bg-brand-dark-3 border border-brand-dark-5 rounded-xl shadow-2xl overflow-hidden max-h-44 overflow-y-auto">
                      {clientesSugeridos.map(c => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => selecionarClienteParaCurso(c)}
                          className="w-full text-left px-3.5 py-2.5 border-b border-brand-dark-5 hover:bg-amber-500/15 transition-colors"
                        >
                          <p className="text-xs font-bold text-white">{c.nome}</p>
                          <p className="text-[10px] text-gray-400">
                            CPF: {c.cpf || '—'} {c.contato ? `• ${c.contato}` : ''}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="label">CPF (Opcional)</label>
                    <input
                      type="text"
                      className="input"
                      placeholder="000.000.000-00"
                      value={formAluno.cpf}
                      onChange={e => setFormAluno(f => ({ ...f, cpf: handleCPF(e.target.value) }))}
                    />
                  </div>
                  <div>
                    <label className="label">WhatsApp / Contato (Opcional)</label>
                    <input
                      type="tel"
                      className="input"
                      placeholder="(00) 00000-0000"
                      value={formAluno.contato}
                      onChange={e => setFormAluno(f => ({ ...f, contato: handleTel(e.target.value) }))}
                    />
                  </div>
                </div>

                {!formAluno.clienteId && formAluno.cpf.replace(/\D/g, '').length === 11 && (
                  <label className="flex items-center gap-2 text-xs text-gray-300 cursor-pointer">
                    <input
                      type="checkbox"
                      className="accent-amber-500"
                      checked={formAluno.salvarNosClientes}
                      onChange={e => setFormAluno(f => ({ ...f, salvarNosClientes: e.target.checked }))}
                    />
                    Salvar também na minha lista geral de Alunos / Candidatos
                  </label>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">Valor Inscrição Total (R$)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="input"
                      value={formAluno.valorInscricao}
                      onChange={e =>
                        setFormAluno(f => ({
                          ...f,
                          valorInscricao: e.target.value,
                          valorPago: f.statusPagamento === 'pago' ? e.target.value : f.valorPago,
                        }))
                      }
                    />
                  </div>
                  <div>
                    <label className="label">Taxa de Pista (R$)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="input"
                      value={formAluno.taxaPista}
                      onChange={e => setFormAluno(f => ({ ...f, taxaPista: e.target.value }))}
                    />
                  </div>
                </div>

                <div>
                  <label className="label">Situação do Pagamento</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {([
                      { id: 'pendente', label: 'A Receber' },
                      { id: 'parcial', label: 'Sinal/Parcial' },
                      { id: 'pago', label: 'Pago' },
                      { id: 'cortesia', label: 'Cortesia' },
                    ] as const).map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setFormAluno(f => ({
                            ...f,
                            statusPagamento: opt.id,
                            valorPago: opt.id === 'pago' ? f.valorInscricao : opt.id === 'parcial' ? f.valorPago : '0',
                          }))
                        }
                        className={`py-2 px-1.5 rounded-xl text-[10px] font-black uppercase border transition-all ${
                          formAluno.statusPagamento === opt.id
                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                            : 'bg-brand-dark-3 border-brand-dark-5 text-gray-400 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {(formAluno.statusPagamento === 'pago' || formAluno.statusPagamento === 'parcial') && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="label">Valor Pago (R$)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        className="input"
                        value={formAluno.valorPago}
                        onChange={e => setFormAluno(f => ({ ...f, valorPago: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="label">Forma Pgto</label>
                      <select
                        className="input bg-brand-dark-3"
                        value={formAluno.formaPagamento}
                        onChange={e => setFormAluno(f => ({ ...f, formaPagamento: e.target.value }))}
                      >
                        {FORMAS_PAGAMENTO_CURSO.map(fp => (
                          <option key={fp} value={fp}>{fp}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="label">Data Pgto</label>
                      <input
                        type="date"
                        className="input"
                        value={formAluno.dataPagamento}
                        onChange={e => setFormAluno(f => ({ ...f, dataPagamento: e.target.value }))}
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="label">Observação (Opcional)</label>
                  <input
                    type="text"
                    className="input"
                    placeholder="Ex: Arma própria, trouxe munição, desconto de grupo..."
                    value={formAluno.observacao}
                    onChange={e => setFormAluno(f => ({ ...f, observacao: e.target.value }))}
                  />
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalAlunoAberto(false)}
                    className="btn-ghost flex-1"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={salvandoAluno}
                    className="btn-primary flex-1 bg-amber-600 hover:bg-amber-500"
                  >
                    <UserPlus size={16} /> {salvandoAluno ? 'Inscrevendo...' : 'Confirmar Inscrição'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal Editar Pagamento de Aluno */}
        {alunoEditandoPgto && (
          <div
            className="fixed inset-0 z-[115] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
            onClick={() => setAlunoEditandoPgto(null)}
          >
            <div
              className="bg-brand-dark-2 border border-amber-500/30 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden"
              onClick={e => e.stopPropagation()}
            >
              <div className="p-4 border-b border-brand-dark-5 bg-brand-dark-3 flex items-center justify-between">
                <div>
                  <h3 className="text-white font-bold text-base">Pagamento do Aluno</h3>
                  <p className="text-[11px] text-gray-400">{alunoEditandoPgto.nome}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setAlunoEditandoPgto(null)}
                  className="text-gray-400 hover:text-white p-1"
                >
                  <X size={20} />
                </button>
              </div>
              <form onSubmit={handleSalvarPgtoAluno} className="p-5 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">Valor Inscrição (R$)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="input"
                      value={formPgtoAluno.valorInscricao}
                      onChange={e => setFormPgtoAluno(f => ({ ...f, valorInscricao: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="label">Taxa Pista (R$)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="input"
                      value={formPgtoAluno.taxaPista}
                      onChange={e => setFormPgtoAluno(f => ({ ...f, taxaPista: e.target.value }))}
                    />
                  </div>
                </div>

                <div>
                  <label className="label">Status</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {([
                      { id: 'pago', label: 'Pago' },
                      { id: 'parcial', label: 'Parcial' },
                      { id: 'pendente', label: 'A Receber' },
                      { id: 'cortesia', label: 'Cortesia' },
                    ] as const).map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setFormPgtoAluno(f => ({
                            ...f,
                            statusPagamento: opt.id,
                            valorPago: opt.id === 'pago' ? f.valorInscricao : opt.id === 'parcial' ? f.valorPago : '0',
                          }))
                        }
                        className={`py-2 px-1.5 rounded-xl text-[10px] font-black uppercase border ${
                          formPgtoAluno.statusPagamento === opt.id
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                            : 'bg-brand-dark-3 border-brand-dark-5 text-gray-400'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {(formPgtoAluno.statusPagamento === 'pago' || formPgtoAluno.statusPagamento === 'parcial') && (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="label">Valor Recebido (R$)</label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          className="input"
                          value={formPgtoAluno.valorPago}
                          onChange={e => setFormPgtoAluno(f => ({ ...f, valorPago: e.target.value }))}
                        />
                      </div>
                      <div>
                        <label className="label">Data Pgto</label>
                        <input
                          type="date"
                          className="input"
                          value={formPgtoAluno.dataPagamento}
                          onChange={e => setFormPgtoAluno(f => ({ ...f, dataPagamento: e.target.value }))}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="label">Forma de Pagamento</label>
                      <div className="relative">
                        <CreditCard size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                        <select
                          className="input pl-9 bg-brand-dark-3"
                          value={formPgtoAluno.formaPagamento}
                          onChange={e => setFormPgtoAluno(f => ({ ...f, formaPagamento: e.target.value }))}
                        >
                          {FORMAS_PAGAMENTO_CURSO.map(fp => (
                            <option key={fp} value={fp}>{fp}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label className="label">Observação</label>
                  <input
                    type="text"
                    className="input"
                    value={formPgtoAluno.observacao}
                    onChange={e => setFormPgtoAluno(f => ({ ...f, observacao: e.target.value }))}
                  />
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setAlunoEditandoPgto(null)}
                    className="btn-ghost flex-1"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="btn-primary flex-1 bg-emerald-600 hover:bg-emerald-500"
                  >
                    <CheckCircle2 size={16} /> Salvar
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal Concluir Curso (Ministrado) */}
        {modalConcluirAberto && (
          <div
            className="fixed inset-0 z-[115] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
            onClick={() => setModalConcluirAberto(false)}
          >
            <div
              className="bg-brand-dark-2 border border-emerald-500/30 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden"
              onClick={e => e.stopPropagation()}
            >
              <div className="p-4 border-b border-brand-dark-5 bg-brand-dark-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={20} className="text-emerald-400" />
                  <h3 className="text-white font-bold text-base">Concluir Curso (Ministrado)</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setModalConcluirAberto(false)}
                  className="text-gray-400 hover:text-white p-1"
                >
                  <X size={20} />
                </button>
              </div>
              <div className="p-5 space-y-4">
                <p className="text-xs text-gray-300 leading-relaxed">
                  Ao concluir <strong>{cursoSelecionado.titulo}</strong>, o curso entra como <strong>Ministrado</strong> no seu histórico e consolida o faturamento no seu Financeiro.
                </p>

                <div className="bg-brand-dark-3/70 border border-brand-dark-5 rounded-xl p-3.5 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-gray-400">Alunos inscritos:</span>
                    <strong className="text-white">{fin.totalAlunos}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Total recebido:</span>
                    <strong className="text-emerald-400">{formatarMoeda(fin.recebido)}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Ainda a receber:</span>
                    <strong className="text-amber-400">{formatarMoeda(fin.aReceber)}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Repasse pista + custos:</span>
                    <strong className="text-red-400">{formatarMoeda(fin.repassePista + fin.custos)}</strong>
                  </div>
                  <div className="flex justify-between border-t border-brand-dark-5 pt-1.5">
                    <span className="text-gray-300 font-bold">Lucro líquido da turma:</span>
                    <strong className="text-white">{formatarMoeda(fin.lucroLiquido)}</strong>
                  </div>
                </div>

                {cursoSelecionado.alunos.some(a => a.presenca === 'pendente') && (
                  <label className="flex items-start gap-2.5 p-3 rounded-xl bg-brand-dark-3 border border-brand-dark-5 cursor-pointer">
                    <input
                      type="checkbox"
                      className="mt-0.5 accent-emerald-500"
                      checked={marcarPendentesPresentes}
                      onChange={e => setMarcarPendentesPresentes(e.target.checked)}
                    />
                    <span className="text-xs text-gray-300">
                      Marcar automaticamente como <strong>Presente</strong> os alunos que ainda estão sem presença registrada.
                    </span>
                  </label>
                )}

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalConcluirAberto(false)}
                    className="btn-ghost flex-1"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={concluindoCurso}
                    onClick={handleConfirmarConclusaoCurso}
                    className="btn-primary flex-1 bg-emerald-600 hover:bg-emerald-500"
                  >
                    <CheckCircle2 size={16} /> {concluindoCurso ? 'Concluindo...' : 'Confirmar Conclusão'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modal Editar Curso (reaproveitado abaixo) */}
        {modalCursoAberto && renderModalCurso()}
      </div>
    );
  }

  function renderModalCurso() {
    return (
      <div
        className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
        onClick={() => setModalCursoAberto(false)}
      >
        <div
          className="bg-brand-dark-2 border border-amber-500/30 w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto"
          onClick={e => e.stopPropagation()}
        >
          <div className="p-4 border-b border-brand-dark-5 bg-brand-dark-3 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-amber-400">
                Aulas de Tiro & Treinamentos
              </span>
              <h3 className="text-white font-bold text-base">
                {cursoEditando ? 'Editar Curso / Treinamento' : 'Novo Curso / Aula de Tiro'}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setModalCursoAberto(false)}
              className="text-gray-400 hover:text-white p-1"
            >
              <X size={20} />
            </button>
          </div>

          <form onSubmit={handleSalvarCurso} className="p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="label label-required">Título do Curso / Aula</label>
                <input
                  type="text"
                  className="input"
                  placeholder="Ex: Curso Básico de Pistola — Turma Sábado"
                  value={formCurso.titulo}
                  onChange={e => setFormCurso(f => ({ ...f, titulo: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label className="label">Modalidade</label>
                <select
                  className="input bg-brand-dark-3"
                  value={formCurso.modalidade}
                  onChange={e => {
                    const mod = e.target.value as ModalidadeCurso;
                    setFormCurso(f => ({
                      ...f,
                      modalidade: mod,
                      vagas: mod === 'Aula Particular' ? '1' : f.vagas === '1' ? '10' : f.vagas,
                    }));
                  }}
                >
                  {MODALIDADES_CURSO.map(m => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="label label-required">Data</label>
                <input
                  type="date"
                  className="input"
                  value={formCurso.data}
                  onChange={e => setFormCurso(f => ({ ...f, data: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label className="label">Horário</label>
                <input
                  type="text"
                  className="input"
                  placeholder="08:00H às 12:00H"
                  value={formCurso.horario}
                  onChange={e => setFormCurso(f => ({ ...f, horario: e.target.value }))}
                />
              </div>
              <div>
                <label className="label">Nº de Vagas</label>
                <input
                  type="number"
                  min="1"
                  className="input"
                  value={formCurso.vagas}
                  onChange={e => setFormCurso(f => ({ ...f, vagas: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label">Clube / Estande</label>
                <select
                  className="input bg-brand-dark-3 uppercase"
                  value={
                    clubesInstrutor.some(c => c.nome.toUpperCase() === formCurso.local.toUpperCase())
                      ? formCurso.local.toUpperCase()
                      : formCurso.local
                        ? '__CUSTOM__'
                        : ''
                  }
                  onChange={e => {
                    const val = e.target.value;
                    if (val === '__CUSTOM__') return;
                    const clube = clubesInstrutor.find(c => c.nome.toUpperCase() === val.toUpperCase());
                    setFormCurso(f => ({
                      ...f,
                      local: val,
                      taxaPistaPorAluno: clube ? String(clube.taxaPistaDia ?? 0) : f.taxaPistaPorAluno,
                      taxaPistaRepasse: clube ? clube.taxaCobradaPeloInstrutor : f.taxaPistaRepasse,
                    }));
                  }}
                >
                  <option value="">Selecione ou digite abaixo...</option>
                  {clubesInstrutor.map(c => (
                    <option key={c.id} value={c.nome.toUpperCase()}>
                      {c.nome.toUpperCase()} {c.taxaPistaDia > 0 ? `(Pista R$ ${c.taxaPistaDia})` : ''}
                    </option>
                  ))}
                  {formCurso.local && !clubesInstrutor.some(c => c.nome.toUpperCase() === formCurso.local.toUpperCase()) && (
                    <option value="__CUSTOM__">{formCurso.local.toUpperCase()}</option>
                  )}
                </select>
                <input
                  type="text"
                  className="input uppercase text-xs mt-1.5"
                  placeholder="Ou digite o local manualmente"
                  value={formCurso.local}
                  onChange={e => setFormCurso(f => ({ ...f, local: e.target.value }))}
                />
              </div>
              <div>
                <label className="label">Armas / Calibres (Opcional)</label>
                <input
                  type="text"
                  className="input"
                  placeholder="Ex: Pistola 9mm, Carabina .22LR"
                  value={formCurso.armasCalibres}
                  onChange={e => setFormCurso(f => ({ ...f, armasCalibres: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-brand-dark-5">
              <div>
                <label className="label">Valor por Aluno (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="input"
                  value={formCurso.valorPorAluno}
                  onChange={e => setFormCurso(f => ({ ...f, valorPorAluno: e.target.value }))}
                />
              </div>
              <div>
                <label className="label">Taxa Pista / Aluno (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="input"
                  value={formCurso.taxaPistaPorAluno}
                  onChange={e => setFormCurso(f => ({ ...f, taxaPistaPorAluno: e.target.value }))}
                />
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 p-2.5 w-full rounded-xl bg-brand-dark-3 border border-brand-dark-5 cursor-pointer h-[42px]">
                  <input
                    type="checkbox"
                    className="accent-amber-500"
                    checked={formCurso.taxaPistaRepasse}
                    onChange={e => setFormCurso(f => ({ ...f, taxaPistaRepasse: e.target.checked }))}
                  />
                  <span className="text-[11px] font-bold text-gray-200 leading-tight">Repasse ao Clube</span>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label">Custos Extras da Turma (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="input"
                  placeholder="0.00"
                  value={formCurso.custosExtras}
                  onChange={e => setFormCurso(f => ({ ...f, custosExtras: e.target.value }))}
                />
              </div>
              <div>
                <label className="label">Descrição dos Custos</label>
                <input
                  type="text"
                  className="input"
                  placeholder="Ex: 500 munições, alvos, coffee break"
                  value={formCurso.descricaoCustos}
                  onChange={e => setFormCurso(f => ({ ...f, descricaoCustos: e.target.value }))}
                />
              </div>
            </div>

            <div>
              <label className="label">Observações / Conteúdo Programático</label>
              <textarea
                className="input h-16 resize-none"
                placeholder="Detalhes da aula, requisitos, materiais..."
                value={formCurso.observacoes}
                onChange={e => setFormCurso(f => ({ ...f, observacoes: e.target.value }))}
              />
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setModalCursoAberto(false)}
                className="btn-ghost flex-1"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvandoCurso}
                className="btn-primary flex-1 bg-amber-600 hover:bg-amber-500"
              >
                <GraduationCap size={16} /> {salvandoCurso ? 'Salvando...' : cursoEditando ? 'Salvar Alterações' : 'Criar Curso / Aula'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // LISTAGEM PRINCIPAL DE CURSOS & TREINAMENTOS
  // ═══════════════════════════════════════════════════════════════════════════
  return (
    <div className="space-y-6 pb-20 animate-in fade-in duration-300">
      <Notificacao {...notif} onFechar={fechar} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <GraduationCap size={28} className="text-amber-400" />
            Cursos, Aulas de Tiro & Treinamentos
          </h1>
          <p className="text-sm text-gray-400 mt-1">
            Crie turmas ou aulas particulares, inscreva múltiplos alunos, controle o financeiro do curso e marque como concluído quando ministrado.
          </p>
        </div>
        <button
          type="button"
          onClick={abrirModalNovoCurso}
          className="btn-primary bg-amber-600 hover:bg-amber-500 text-white px-5 py-3 h-12 shrink-0"
        >
          <Plus size={18} /> Novo Curso / Aula
        </button>
      </div>

      {tabelaIndisponivel && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3 text-xs text-amber-200">
          <AlertTriangle size={18} className="text-amber-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Tabela de Cursos ainda não criada no Supabase.</p>
            <p className="opacity-80 mt-0.5">
              Execute o script SQL <code className="text-white">20261215_perfil_instrutor_tiro.sql</code> no SQL Editor do Supabase para habilitar o salvamento em nuvem.
            </p>
          </div>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card p-4 border-amber-500/20">
          <p className="text-[10px] font-black uppercase text-gray-400">Turmas Agendadas</p>
          <p className="text-2xl font-black text-amber-400 mt-1">{resumoGeral.agendados}</p>
          <p className="text-[11px] text-gray-500 mt-0.5">{resumoGeral.concluidos} ministrado(s)</p>
        </div>
        <div className="card p-4">
          <p className="text-[10px] font-black uppercase text-gray-400">Total de Alunos</p>
          <p className="text-2xl font-black text-white mt-1">{resumoGeral.totalAlunos}</p>
          <p className="text-[11px] text-gray-500 mt-0.5">em {cursos.length} curso(s)</p>
        </div>
        <div className="card p-4 border-emerald-500/20">
          <p className="text-[10px] font-black uppercase text-gray-400">Recebido (Cursos)</p>
          <p className="text-2xl font-black text-emerald-400 mt-1">{formatarMoeda(resumoGeral.totalRecebido)}</p>
          <p className="text-[11px] text-gray-500 mt-0.5">em inscrições pagas</p>
        </div>
        <div className="card p-4 border-sky-500/20">
          <p className="text-[10px] font-black uppercase text-gray-400">A Receber (Cursos)</p>
          <p className="text-2xl font-black text-sky-400 mt-1">{formatarMoeda(resumoGeral.totalAReceber)}</p>
          <p className="text-[11px] text-gray-500 mt-0.5">saldo pendente de alunos</p>
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <div className="flex bg-brand-dark-2 p-1 rounded-xl border border-brand-dark-5 w-fit">
          {([
            { id: 'todos', label: 'Todos' },
            { id: 'agendado', label: 'Agendados' },
            { id: 'concluido', label: 'Concluídos' },
          ] as const).map(f => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFiltroStatus(f.id)}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                filtroStatus === f.id
                  ? 'bg-amber-600 text-white'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative flex-1">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500" />
          <input
            type="text"
            className="input pl-10"
            placeholder="Buscar por curso, clube ou nome do aluno..."
            value={busca}
            onChange={e => setBusca(e.target.value)}
          />
        </div>
      </div>

      {/* Cards de Cursos */}
      {estaCarregando ? (
        <div className="py-16 text-center text-gray-400 text-sm">Carregando cursos e treinamentos...</div>
      ) : cursosFiltrados.length === 0 ? (
        <div className="card py-16 text-center border-dashed border-2 border-brand-dark-5 space-y-3">
          <GraduationCap size={42} className="text-gray-600 mx-auto" />
          <h3 className="text-white font-bold text-lg">Nenhum curso ou aula encontrado</h3>
          <p className="text-xs text-gray-400 max-w-sm mx-auto">
            Clique em <strong>Novo Curso / Aula</strong> para agendar uma turma ou treinamento particular e controlar os alunos e o financeiro.
          </p>
          <button
            type="button"
            onClick={abrirModalNovoCurso}
            className="btn-primary bg-amber-600 hover:bg-amber-500 text-xs mx-auto"
          >
            <Plus size={15} /> Criar Primeiro Curso / Aula
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {cursosFiltrados.map(c => {
            const fin = calcularResumoFinanceiroCurso(c);
            const concluido = c.status === 'concluido';
            return (
              <div
                key={c.id}
                onClick={() => setCursoSelecionadoId(c.id)}
                className={`card p-4 cursor-pointer transition-all hover:border-amber-500/50 flex flex-col justify-between gap-4 ${
                  concluido ? 'border-emerald-500/25' : 'border-brand-dark-5'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2 py-0.5 rounded text-[9px] font-black uppercase bg-amber-500/15 text-amber-300 border border-amber-500/30">
                        {c.modalidade}
                      </span>
                      {concluido ? (
                        <span className="px-2 py-0.5 rounded text-[9px] font-black uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          ✓ Ministrado
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[9px] font-black uppercase bg-sky-500/15 text-sky-300 border border-sky-500/30">
                          Agendado
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => abrirModalEditarCurso(c)}
                        className="p-1 text-gray-400 hover:text-white"
                      >
                        <Edit2 size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExcluirCurso(c)}
                        className="p-1 text-gray-400 hover:text-red-400"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  <div>
                    <h3 className="font-bold text-white text-base leading-snug">{c.titulo}</h3>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-gray-400 mt-1.5">
                      <span className="flex items-center gap-1">
                        <Calendar size={12} className="text-amber-400" />
                        {c.data.split('-').reverse().join('/')}
                      </span>
                      {c.horario && (
                        <span className="flex items-center gap-1">
                          <Clock size={12} className="text-amber-400" />
                          {c.horario}
                        </span>
                      )}
                      {c.local && (
                        <span className="flex items-center gap-1 truncate uppercase">
                          <MapPin size={12} className="text-amber-400" />
                          {c.local}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Barra de vagas */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-gray-400 flex items-center gap-1">
                        <Users size={12} className="text-amber-400" />
                        {fin.totalAlunos} / {c.vagas} aluno(s)
                      </span>
                      <span className="text-gray-400">
                        {formatarMoeda(c.valorPorAluno)}/aluno
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-brand-dark-4 overflow-hidden">
                      <div
                        className="h-full bg-amber-500 rounded-full transition-all"
                        style={{ width: `${Math.min(100, (fin.totalAlunos / Math.max(1, c.vagas)) * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Rodapé Financeiro do Card */}
                <div className="pt-3 border-t border-brand-dark-5 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-3">
                    <div>
                      <span className="text-[10px] text-gray-500 block">Recebido</span>
                      <strong className="text-emerald-400">{formatarMoeda(fin.recebido)}</strong>
                    </div>
                    {fin.aReceber > 0 && (
                      <div>
                        <span className="text-[10px] text-gray-500 block">A Receber</span>
                        <strong className="text-amber-400">{formatarMoeda(fin.aReceber)}</strong>
                      </div>
                    )}
                  </div>
                  <span className="text-[11px] font-black text-amber-300 flex items-center gap-1">
                    <Wallet size={13} /> Abrir Turma →
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalCursoAberto && renderModalCurso()}
    </div>
  );
}
