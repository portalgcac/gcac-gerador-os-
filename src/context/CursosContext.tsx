import React, { createContext, useContext, useCallback, useState, useEffect } from 'react';
import { CursoTreinamento, AlunoCurso, ModalidadeCurso, StatusCurso } from '../types';
import { supabase } from '../db/supabase';
import { useAuth } from './AuthContext';

interface CursosContextType {
  cursos: CursoTreinamento[];
  estaCarregando: boolean;
  tabelaIndisponivel: boolean;
  carregarCursos: () => Promise<void>;
  criarCurso: (
    dados: Omit<CursoTreinamento, 'id' | 'empresaId' | 'usuarioId' | 'criadoEm' | 'atualizadoEm'>
  ) => Promise<string>;
  atualizarCurso: (id: string, dados: Partial<CursoTreinamento>) => Promise<void>;
  deletarCurso: (id: string) => Promise<void>;
  salvarAlunosCurso: (cursoId: string, alunos: AlunoCurso[]) => Promise<void>;
  concluirCurso: (cursoId: string, alunosAtualizados?: AlunoCurso[]) => Promise<void>;
  reabrirCurso: (cursoId: string) => Promise<void>;
}

const CursosContext = createContext<CursosContextType | null>(null);

const mapFromDB = (row: any): CursoTreinamento => ({
  id: row.id,
  empresaId: row.empresa_id,
  usuarioId: row.usuario_id || undefined,
  titulo: row.titulo,
  modalidade: (row.modalidade || 'Curso em Grupo') as ModalidadeCurso,
  data: row.data,
  horario: row.horario || '',
  local: row.local || '',
  armasCalibres: row.armas_calibres || '',
  vagas: Number(row.vagas) || 10,
  valorPorAluno: row.valor_por_aluno != null ? Number(row.valor_por_aluno) : 0,
  taxaPistaPorAluno: row.taxa_pista_por_aluno != null ? Number(row.taxa_pista_por_aluno) : 0,
  taxaPistaRepasse:
    row.taxa_pista_repasse !== undefined && row.taxa_pista_repasse !== null
      ? Boolean(row.taxa_pista_repasse)
      : true,
  custosExtras: row.custos_extras != null ? Number(row.custos_extras) : 0,
  descricaoCustos: row.descricao_custos || '',
  status: (row.status || 'agendado') as StatusCurso,
  concluidoEm: row.concluido_em || undefined,
  observacoes: row.observacoes || '',
  alunos: Array.isArray(row.alunos) ? row.alunos : [],
  criadoEm: row.criado_em,
  atualizadoEm: row.atualizado_em || undefined,
});

const mapToDB = (dados: Partial<CursoTreinamento>) => {
  const payload: any = {
    atualizado_em: new Date().toISOString(),
  };
  if (dados.titulo !== undefined) payload.titulo = String(dados.titulo).trim();
  if (dados.modalidade !== undefined) payload.modalidade = dados.modalidade;
  if (dados.data !== undefined) payload.data = dados.data;
  if (dados.horario !== undefined) payload.horario = dados.horario;
  if (dados.local !== undefined) payload.local = dados.local;
  if (dados.armasCalibres !== undefined) payload.armas_calibres = dados.armasCalibres;
  if (dados.vagas !== undefined) payload.vagas = Number(dados.vagas) || 1;
  if (dados.valorPorAluno !== undefined) payload.valor_por_aluno = Number(dados.valorPorAluno) || 0;
  if (dados.taxaPistaPorAluno !== undefined) payload.taxa_pista_por_aluno = Number(dados.taxaPistaPorAluno) || 0;
  if (dados.taxaPistaRepasse !== undefined) payload.taxa_pista_repasse = Boolean(dados.taxaPistaRepasse);
  if (dados.custosExtras !== undefined) payload.custos_extras = Number(dados.custosExtras) || 0;
  if (dados.descricaoCustos !== undefined) payload.descricao_custos = dados.descricaoCustos;
  if (dados.status !== undefined) payload.status = dados.status;
  if (dados.concluidoEm !== undefined) payload.concluido_em = dados.concluidoEm || null;
  if (dados.observacoes !== undefined) payload.observacoes = dados.observacoes;
  if (dados.alunos !== undefined) payload.alunos = dados.alunos;
  return payload;
};

export function CursosProvider({ children }: { children: React.ReactNode }) {
  const { usuario, estaAutenticado } = useAuth();
  const [cursos, setCursos] = useState<CursoTreinamento[]>([]);
  const [estaCarregando, setEstaCarregando] = useState(false);
  const [tabelaIndisponivel, setTabelaIndisponivel] = useState(false);

  const carregarCursos = useCallback(async () => {
    if (!estaAutenticado || !usuario?.empresaId) {
      setCursos([]);
      return;
    }
    // Carrega apenas para instrutores (ou master admin quando estiver testando)
    if (usuario.tipoConta !== 'instrutor' && usuario.email !== 'gui.gomesassis@gmail.com') {
      setCursos([]);
      return;
    }

    setEstaCarregando(true);
    try {
      const { data, error } = await supabase
        .from('cursos_treinamentos')
        .select('*')
        .eq('empresa_id', usuario.empresaId)
        .order('data', { ascending: false });

      if (error) {
        if (error.code === '42P01' || error.message?.includes('does not exist') || error.message?.includes('schema cache')) {
          setTabelaIndisponivel(true);
        } else {
          console.error('Erro ao carregar cursos_treinamentos:', error);
        }
        setCursos([]);
      } else {
        setTabelaIndisponivel(false);
        setCursos((data || []).map(mapFromDB));
      }
    } finally {
      setEstaCarregando(false);
    }
  }, [estaAutenticado, usuario?.empresaId, usuario?.tipoConta, usuario?.email]);

  useEffect(() => {
    carregarCursos();
  }, [carregarCursos]);

  const criarCurso = useCallback(
    async (
      dados: Omit<CursoTreinamento, 'id' | 'empresaId' | 'usuarioId' | 'criadoEm' | 'atualizadoEm'>
    ): Promise<string> => {
      if (!usuario?.empresaId) throw new Error('Usuário não autenticado');
      const payload = {
        ...mapToDB(dados),
        empresa_id: usuario.empresaId,
        usuario_id: usuario.id,
      };
      const { data, error } = await supabase
        .from('cursos_treinamentos')
        .insert([payload])
        .select()
        .single();
      if (error) throw error;
      await carregarCursos();
      return data.id;
    },
    [usuario, carregarCursos]
  );

  const atualizarCurso = useCallback(
    async (id: string, dados: Partial<CursoTreinamento>) => {
      const { error } = await supabase
        .from('cursos_treinamentos')
        .update(mapToDB(dados))
        .eq('id', id);
      if (error) throw error;
      await carregarCursos();
    },
    [carregarCursos]
  );

  const deletarCurso = useCallback(
    async (id: string) => {
      const { error } = await supabase
        .from('cursos_treinamentos')
        .delete()
        .eq('id', id);
      if (error) throw error;
      await carregarCursos();
    },
    [carregarCursos]
  );

  const salvarAlunosCurso = useCallback(
    async (cursoId: string, alunos: AlunoCurso[]) => {
      const { error } = await supabase
        .from('cursos_treinamentos')
        .update({
          alunos,
          atualizado_em: new Date().toISOString(),
        })
        .eq('id', cursoId);
      if (error) throw error;
      await carregarCursos();
    },
    [carregarCursos]
  );

  const concluirCurso = useCallback(
    async (cursoId: string, alunosAtualizados?: AlunoCurso[]) => {
      const payload: any = {
        status: 'concluido',
        concluido_em: new Date().toISOString(),
        atualizado_em: new Date().toISOString(),
      };
      if (alunosAtualizados) {
        payload.alunos = alunosAtualizados;
      }
      const { error } = await supabase
        .from('cursos_treinamentos')
        .update(payload)
        .eq('id', cursoId);
      if (error) throw error;
      await carregarCursos();
    },
    [carregarCursos]
  );

  const reabrirCurso = useCallback(
    async (cursoId: string) => {
      const { error } = await supabase
        .from('cursos_treinamentos')
        .update({
          status: 'agendado',
          concluido_em: null,
          atualizado_em: new Date().toISOString(),
        })
        .eq('id', cursoId);
      if (error) throw error;
      await carregarCursos();
    },
    [carregarCursos]
  );

  return (
    <CursosContext.Provider
      value={{
        cursos,
        estaCarregando,
        tabelaIndisponivel,
        carregarCursos,
        criarCurso,
        atualizarCurso,
        deletarCurso,
        salvarAlunosCurso,
        concluirCurso,
        reabrirCurso,
      }}
    >
      {children}
    </CursosContext.Provider>
  );
}

export function useCursos(): CursosContextType {
  const ctx = useContext(CursosContext);
  if (!ctx) throw new Error('useCursos deve ser usado dentro de CursosProvider');
  return ctx;
}
