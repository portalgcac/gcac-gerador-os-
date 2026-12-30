import { extrairCamposEndereco } from '../utils/enderecoHelper';
import React, { createContext, useContext, useCallback, useState, useEffect } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { Cliente, Arma, GuiaTrafego, AutorizacaoManejo, CreditoCliente, ModeloDeclaracao, OpcaoArma, ItemCatalogoArma } from '../types';
import { supabase } from '../db/supabase';
import { uploadBase64File, uploadPrivateBase64File, removerArquivoStorage } from '../utils/fileUtils';
import { normalizarCalibre, normalizarModelo, normalizarFabricante, fabricantesEquivalentes, removerAcentos } from '../utils/formatters';
import {
  CATALOGO_BASE_ARMAS,
  inferirTipoArmaPorModelo,
  normalizarTipoArma,
  obterCalibresCompativeis,
  obterDadosPorModelo,
} from '../data/catalogoArmas';

import { useAuth } from './AuthContext';

// Padrões de Armas para Importação / Inicialização
export const CALIBRES_BASE = [
  '.22 LR', '.22 WMR', '.223 REM / 5.56 NATO', '.30-06 SPRG', '.308 WIN / 7.62 NATO', 
  '.357 MAG', '.38 SPL', '.38 TPC', '.380 ACP', '9mm LUGER', '.40 S&W', '.44 MAG', 
  '.45 ACP', '.454 CASULL', '12 GA', '20 GA', '28 GA', '36 GA'
];
export const FABRICANTES_BASE = [
  'AMADEO ROSSI', 'BENELLI', 'BERETTA', 'BOITO', 'BROWNING', 'CANIK', 'CBC', 'COLT', 'CZ', 
  'GLOCK', 'IMBEL', 'REMINGTON', 'ROSSI', 'RUGER', 'SIG SAUER', 
  'SMITH & WESSON', 'SPRINGFIELD ARMORY', 'STOEGER', 'TANFOGLIO', 
  'TAURUS', 'WALTHER', 'WINCHESTER'
];
export const MODELOS_BASE = [
  // Taurus
  'G2C', 'G3', 'G3C', 'G3 TORO', 'GX4', 'TH9', 'TH380', 'TH40', 'TS9', 'TX22', 'TX38TPC',
  'PT 92', 'PT 100', 'PT 838', 'PT 1911', 'RT 85', 'RT 88', 'RT 856', 'RT 608', 'RT 817', 'T4', 'CTT40',
  // Glock
  'G17', 'G19', 'G19X', 'G20', 'G21', 'G22', 'G25', 'G43', 'G43X', 'G44', 'G45',
  // Outros Nacionais
  'MD1', 'MD2', 'MD6', 'MD7', 'M1911 A1', 'PUMP MILITARY 3.0', '7022', '8122', 'PUMP', 'ERA 2001', 'MIURA I', 'MIURA II', 'PUMA', 'RT 718',
  // Internacionais Populares
  'APX', '92FS', 'M9', 'P-10 C', 'P-10 F', 'CZ 75', 'SHADOW 2', 'TS 2', 'SCORPION',
  'P320', 'P365', 'M17', 'M18', 'P226', 'M&P 9', 'M&P 15', 'SHIELD', 'MODEL 686',
  'TP9', 'TP9SF', 'TP9 ELITE', 'RIVAL', '1911', 'M4', 'PYTHON', 'HELLCAT', 'XD', 'M1A',
  'PPQ', 'PDP', 'P22', '10/22', 'MARK IV', 'LCP', 'SECURITY-9', '870', '700', 'STR-9', 'M3000',
  'SUPERNOVA', 'STOCK II', 'STOCK III', 'DEFORCE', 'HI-POWER', 'BUCK MARK', 'SXP', 'MODEL 70'
];


interface ClientesContextType {
  clientes: Cliente[];
  carregado: boolean;
  carregarClientes: () => Promise<void>;
  garantirClienteCac: () => Promise<Cliente | null>;
  criarCliente: (dados: Omit<Cliente, 'id' | 'criadoEm' | 'atualizadoEm'>) => Promise<string>;
  atualizarCliente: (id: string, dados: Partial<Cliente>, overrideEmpresaId?: string) => Promise<void>;
  deletarCliente: (id: string) => Promise<void>;
  buscarCliente: (id: string) => Promise<Cliente | undefined>;
  buscarClientePorNomeExato: (nome: string) => Promise<Cliente | undefined>;
  clubesRegistrados: string[];
  
  // Metadados de Armas (Listas Dinâmicas)
  modelosRegistrados: string[];
  calibresRegistrados: string[];
  fabricantesRegistrados: string[];

  // Inteligência de Armas e Seleção em Cascata (Self-Learning)
  catalogoArmas: ItemCatalogoArma[];
  obterTiposDeArma: () => string[];
  obterFabricantesPorTipo: (tipo?: string) => string[];
  obterModelosPorTipoEFabricante: (tipo?: string, fabricante?: string) => string[];
  obterCalibreSugerido: (tipo?: string, fabricante?: string, modelo?: string) => string | undefined;
  obterCalibresCompativeis: (tipo?: string, modelo?: string) => string[];
  obterDadosPorModelo: (modelo: string) => { tipo?: string; fabricante?: string; calibrePadrao?: string } | null;
  aprenderItemArma: (tipo: string, fabricante: string, modelo: string, calibre?: string) => Promise<void>;
  
  // Opções Cadastradas (Modo Trancado)
  opcoesArmas: OpcaoArma[];
  carregandoOpcoes: boolean;
  inicializarOpcoesArmasPadrao: () => Promise<void>;
  criarOpcaoArma: (tipo: 'modelo' | 'calibre' | 'fabricante' | 'clube', nome: string, tipoArma?: string) => Promise<void>;
  atualizarOpcaoArma: (id: string, novoNome: string, tipoArma?: string) => Promise<void>;
  classificarModelosAutomaticamente: () => Promise<{ identificados: number; totalSemTipo: number }>;
  deletarOpcaoArma: (id: string) => Promise<void>;
  
  // Gestão de Armas
  buscarArmas: (clienteId: string, overrideEmpresaId?: string) => Promise<Arma[]>;
  salvarArma: (arma: Partial<Arma> & { clienteId: string }, overrideEmpresaId?: string) => Promise<void>;
  deletarArma: (id: string, overrideEmpresaId?: string) => Promise<void>;
  
  // Gestão de GTs
  buscarGts: (armaId: string, overrideEmpresaId?: string) => Promise<GuiaTrafego[]>;
  salvarGt: (gt: Partial<GuiaTrafego> & { armaId: string }, overrideEmpresaId?: string) => Promise<void>;
  deletarGt: (id: string, overrideEmpresaId?: string) => Promise<void>;
  
  // Gestão de Manejo
  buscarManejos: (clienteId: string, overrideEmpresaId?: string) => Promise<AutorizacaoManejo[]>;
  salvarManejo: (manejo: Partial<AutorizacaoManejo> & { clienteId: string }, overrideEmpresaId?: string) => Promise<void>;
  deletarManejo: (id: string, overrideEmpresaId?: string) => Promise<void>;
  
  // Gestão de Créditos
  buscarCreditos: (clienteId: string) => Promise<CreditoCliente[]>;
  adicionarCredito: (credito: Omit<CreditoCliente, 'id' | 'criadoEm'>) => Promise<void>;
  atualizarCredito: (id: string, dados: Partial<Pick<CreditoCliente, 'tipo' | 'valor' | 'descricao'>>) => Promise<void>;
  deletarCredito: (id: string) => Promise<void>;

  // Gestão de Modelos de Declaração
  buscarModelosDeclaracao: () => Promise<ModeloDeclaracao[]>;
  salvarModeloDeclaracao: (modelo: Partial<ModeloDeclaracao>) => Promise<void>;
  deletarModeloDeclaracao: (id: string) => Promise<void>;
}

const lerMapaTiposModelo = (empresaId?: string): Record<string, string> => {
  if (!empresaId) return {};
  try {
    const raw = localStorage.getItem(`gcac_opcoes_armas_tipos_${empresaId}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

const salvarMapaTiposModelo = (empresaId: string, mapa: Record<string, string>) => {
  try {
    localStorage.setItem(`gcac_opcoes_armas_tipos_${empresaId}`, JSON.stringify(mapa));
  } catch {
    // fallback silencioso
  }
};

const ehErroColunaTipoArma = (error: any): boolean => {
  if (!error) return false;
  const msg = String(error.message || error.details || '').toLowerCase();
  return error.code === '42703' || error.code === 'PGRST204' || msg.includes('tipo_arma');
};

const ehErroColunaDocumentoPessoal = (error: any): boolean => {
  if (!error) return false;
  const msg = String(error.message || error.details || '').toLowerCase();
  return (error.code === '42703' || error.code === 'PGRST204') && msg.includes('documento_pessoal_url');
};

const ClientesContext = createContext<ClientesContextType | null>(null);

const mapFromDB = (row: any): Cliente => {
  const endExt = extrairCamposEndereco(row.endereco || '');
  return {
  id: row.id,
  nome: row.nome,
  cpf: row.cpf,
  contato: row.contato,
  email: row.email || '',
  senhaGov: row.senha_gov || '',
  filiadoProTiro: row.filiado_pro_tiro,
  clubeFiliado: row.clube_filiado || '',
  observacoes: row.observacoes || '',
  acordoComercial: row.acordo_comercial || '',
  endereco: row.endereco || '',
  cep: row.cep || endExt.cep || '',
  logradouro: row.logradouro || endExt.logradouro || '',
  numero: row.numero || endExt.numero || '',
  complemento: row.complemento || endExt.complemento || '',
  bairro: row.bairro || endExt.bairro || '',
  cidade: row.cidade || endExt.cidade || '',
  estado: row.estado || endExt.estado || 'GO',
  numeroCr: row.numero_cr || '',
  vencimentoCr: row.vencimento_cr || '',
  numeroCrIbama: row.numero_cr_ibama || '',
  vencimentoCrIbama: row.vencimento_cr_ibama || '',
  crEmRenovacao: !!row.cr_em_renovacao,
  crIbamaEmRenovacao: !!row.cr_ibama_em_renovacao,
  fotoUrl: row.foto_url || '',
  crUrl: row.cr_url || '',
  crIbamaUrl: row.cr_ibama_url || '',
  documentoPessoalUrl: row.documento_pessoal_url || '',
  rg: row.rg || '',
  dataNascimento: row.data_nascimento || '',
  nomePai: row.nome_pai || '',
  nomeMae: row.nome_mae || '',
  crTiroDesportivo: !!row.cr_tiro_desportivo,
  crCaca: !!row.cr_caca,
  crColecionamento: !!row.cr_colecionamento,
  atiradorNivel: row.atirador_nivel,
  responsavelId: row.responsavel_id || '',
  despachanteIndicador: row.despachante_indicador || '',
  ignorarMensagensAlertas: !!row.ignorar_mensagens_alertas,
  criadoEm: row.criado_em,
  atualizadoEm: row.atualizado_em,
  empresaId: row.empresa_id || undefined,
  };
};

const mapToDB = (dados: any) => {
  const payload: any = {};
  if (dados.nome !== undefined) payload.nome = String(dados.nome).toUpperCase();
  if (dados.cpf !== undefined) payload.cpf = dados.cpf;
  if (dados.contato !== undefined) payload.contato = dados.contato;
  if (dados.email !== undefined) payload.email = dados.email;
  if (dados.senhaGov !== undefined) payload.senha_gov = dados.senhaGov;
  if (dados.filiadoProTiro !== undefined) payload.filiado_pro_tiro = dados.filiadoProTiro;
  if (dados.clubeFiliado !== undefined) payload.clube_filiado = dados.clubeFiliado;
  if (dados.observacoes !== undefined) payload.observacoes = dados.observacoes;
  if (dados.acordoComercial !== undefined) payload.acordo_comercial = dados.acordoComercial;
  if (dados.endereco !== undefined) payload.endereco = dados.endereco;
  if (dados.numeroCr !== undefined) payload.numero_cr = dados.numeroCr;
  if (dados.vencimentoCr !== undefined) payload.vencimento_cr = dados.vencimentoCr || null;
  if (dados.numeroCrIbama !== undefined) payload.numero_cr_ibama = dados.numeroCrIbama;
  if (dados.vencimentoCrIbama !== undefined) payload.vencimento_cr_ibama = dados.vencimentoCrIbama || null;
  if (dados.crEmRenovacao !== undefined) payload.cr_em_renovacao = dados.crEmRenovacao;
  if (dados.crIbamaEmRenovacao !== undefined) payload.cr_ibama_em_renovacao = dados.crIbamaEmRenovacao;
  if (dados.fotoUrl !== undefined) payload.foto_url = dados.fotoUrl || null;
  if (dados.crUrl !== undefined) payload.cr_url = dados.crUrl || null;
  if (dados.crIbamaUrl !== undefined) payload.cr_ibama_url = dados.crIbamaUrl || null;
  if (dados.documentoPessoalUrl !== undefined) payload.documento_pessoal_url = dados.documentoPessoalUrl || null;
  if (dados.rg !== undefined) payload.rg = dados.rg;
  if (dados.dataNascimento !== undefined) payload.data_nascimento = dados.dataNascimento || null;
  if (dados.nomePai !== undefined) payload.nome_pai = dados.nomePai;
  if (dados.nomeMae !== undefined) payload.nome_mae = dados.nomeMae;
  if (dados.crTiroDesportivo !== undefined) payload.cr_tiro_desportivo = dados.crTiroDesportivo;
  if (dados.crCaca !== undefined) payload.cr_caca = dados.crCaca;
  if (dados.crColecionamento !== undefined) payload.cr_colecionamento = dados.crColecionamento;
  if (dados.atiradorNivel !== undefined) payload.atirador_nivel = dados.atiradorNivel;
  if (dados.responsavelId !== undefined) payload.responsavel_id = dados.responsavelId || null;
  if (dados.despachanteIndicador !== undefined) payload.despachante_indicador = dados.despachanteIndicador;
  if (dados.ignorarMensagensAlertas !== undefined) payload.ignorar_mensagens_alertas = dados.ignorarMensagensAlertas;
  return payload;
};

export function ClientesProvider({ children }: { children: React.ReactNode }) {
  const { usuario, estaAutenticado } = useAuth();
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [carregado, setCarregado] = useState(false);
  const clientesRef = React.useRef<Cliente[]>(clientes);

  useEffect(() => {
    clientesRef.current = clientes;
  }, [clientes]);

  const carregarClientes = useCallback(async (tentativa = 1) => {
    if (!usuario?.empresaId || !estaAutenticado) {
      setClientes([]);
      setCarregado(false);
      return;
    }
    try {
      const { data, error } = await supabase
        .from('clientes')
        .select('*')
        .eq('empresa_id', usuario.empresaId)
        .order('nome', { ascending: true });
      
      if (error) {
        const isRetryable =
          error.code === '57014' ||
          error.message?.includes('statement timeout') ||
          error.message?.includes('Failed to fetch') ||
          error.message?.includes('NetworkError');
        if (isRetryable && tentativa <= 2) {
          console.warn(`[DEBUG Clientes] Timeout/oscilação ao carregar clientes (tentativa ${tentativa}). Retentando em 1.5s...`, error);
          setTimeout(() => carregarClientes(tentativa + 1), 1500);
          return;
        }
        console.error('Erro ao buscar clientes no supabase:', error);
        setCarregado(true);
        return;
      }
      
      setClientes(data.map(mapFromDB));
      setCarregado(true);
    } catch (err) {
      console.error('Erro inesperado em carregarClientes:', err);
      setCarregado(true);
    }
  }, [usuario?.empresaId, estaAutenticado]);

  const [modelosRegistrados, setModelosRegistrados] = useState<string[]>([]);
  const [calibresRegistrados, setCalibresRegistrados] = useState<string[]>([]);
  const [fabricantesRegistrados, setFabricantesRegistrados] = useState<string[]>([]);
  const [catalogoArmas, setCatalogoArmas] = useState<ItemCatalogoArma[]>(CATALOGO_BASE_ARMAS);
  const [opcoesArmas, setOpcoesArmas] = useState<OpcaoArma[]>([]);
  const [carregandoOpcoes, setCarregandoOpcoes] = useState(false);

  const carregarMetadadosArmas = useCallback(async () => {
    if (!usuario?.empresaId) return;
    const { data, error } = await supabase
      .from('armas')
      .select('tipo, modelo, calibre, fabricante')
      .eq('empresa_id', usuario.empresaId);

    if (error) {
      console.error('Erro ao buscar metadados de armas:', error);
      return;
    }

    const mapaCatalogo = new Map<string, ItemCatalogoArma>();
    // 1. Carregar catálogo mestre de fábrica
    CATALOGO_BASE_ARMAS.forEach(item => {
      const chave = `${normalizarTipoArma(item.tipo)}||${normalizarFabricante(item.fabricante)}||${normalizarModelo(item.modelo)}`;
      mapaCatalogo.set(chave, {
        tipo: normalizarTipoArma(item.tipo),
        fabricante: normalizarFabricante(item.fabricante),
        modelo: normalizarModelo(item.modelo),
        calibrePadrao: item.calibrePadrao ? normalizarCalibre(item.calibrePadrao) : undefined
      });
    });

    if (data) {
      const modelos = new Set<string>();
      const calibres = new Set<string>();
      const fabricantes = new Set<string>();

      data.forEach(arma => {
        const mod = normalizarModelo(arma.modelo);
        const cal = normalizarCalibre(arma.calibre);
        const fab = normalizarFabricante(arma.fabricante);
        const tip = normalizarTipoArma(arma.tipo) || 'PISTOLA';

        if (mod) modelos.add(mod);
        if (cal) calibres.add(cal);
        if (fab) fabricantes.add(fab);

        // 2. Aprender cada combinação já registrada no acervo de clientes
        if (mod && fab) {
          const chave = `${tip}||${fab}||${mod}`;
          if (!mapaCatalogo.has(chave)) {
            mapaCatalogo.set(chave, {
              tipo: tip,
              fabricante: fab,
              modelo: mod,
              calibrePadrao: cal || undefined
            });
          }
        }
      });

      setModelosRegistrados(Array.from(modelos).sort());
      setCalibresRegistrados(Array.from(calibres).sort());
      setFabricantesRegistrados(Array.from(fabricantes).sort());
    }

    setCatalogoArmas(Array.from(mapaCatalogo.values()));
  }, [usuario]);

  const obterTiposDeArma = useCallback((): string[] => {
    const tipos = new Set<string>(['PISTOLA', 'REVÓLVER', 'CARABINA / FUZIL', 'ESPINGARDA']);
    catalogoArmas.forEach(item => {
      if (item.tipo) tipos.add(normalizarTipoArma(item.tipo));
    });
    return Array.from(tipos).filter(Boolean).sort();
  }, [catalogoArmas]);

  const calibresTotais = React.useMemo(() => {
    const opcoes = opcoesArmas.filter(o => o.tipo === 'calibre').map(o => normalizarCalibre(o.nome));
    return Array.from(new Set([...calibresRegistrados, ...opcoes])).filter(Boolean).sort();
  }, [calibresRegistrados, opcoesArmas]);

  const modelosTotais = React.useMemo(() => {
    const opcoes = opcoesArmas.filter(o => o.tipo === 'modelo').map(o => normalizarModelo(o.nome));
    return Array.from(new Set([...modelosRegistrados, ...opcoes])).filter(Boolean).sort();
  }, [modelosRegistrados, opcoesArmas]);

  const fabricantesTotais = React.useMemo(() => {
    const opcoes = opcoesArmas.filter(o => o.tipo === 'fabricante').map(o => normalizarFabricante(o.nome));
    return Array.from(new Set([...fabricantesRegistrados, ...opcoes])).filter(Boolean).sort();
  }, [fabricantesRegistrados, opcoesArmas]);

  const obterFabricantesPorTipo = useCallback((tipo?: string): string[] => {
    const fabricantes = new Set<string>();
    const tipoNorm = normalizarTipoArma(tipo);

    // Filtra os fabricantes estritamente associados ao tipo de arma selecionado
    catalogoArmas.forEach(item => {
      if (!tipoNorm || normalizarTipoArma(item.tipo) === tipoNorm) {
        if (item.fabricante) fabricantes.add(normalizarFabricante(item.fabricante));
      }
    });

    FABRICANTES_BASE.forEach(f => fabricantes.add(normalizarFabricante(f)));
    fabricantesTotais.forEach(f => fabricantes.add(normalizarFabricante(f)));

    return Array.from(fabricantes).filter(Boolean).sort();
  }, [catalogoArmas, fabricantesTotais]);

  const obterModelosPorTipoEFabricante = useCallback((tipo?: string, fabricante?: string): string[] => {
    const modelos = new Set<string>();
    const tipoNorm = normalizarTipoArma(tipo);
    const fabNorm = normalizarFabricante(fabricante);

    // 1. Modelos do catálogo (base oficial + armas já cadastradas nos clientes) filtrados por tipo e fabricante
    catalogoArmas.forEach(item => {
      const matchTipo = !tipoNorm || normalizarTipoArma(item.tipo) === tipoNorm;
      const matchFab =
        !fabNorm ||
        normalizarFabricante(item.fabricante) === fabNorm ||
        fabricantesEquivalentes(item.fabricante, fabNorm);

      if (matchTipo && matchFab && item.modelo) {
        modelos.add(normalizarModelo(item.modelo));
      }
    });

    // 2. Modelos cadastrados em Configurações (opcoes_armas) respeitando ESTRITAMENTE o Tipo de Arma selecionado
    const modelosOpcoes = opcoesArmas.filter(o => o.tipo === 'modelo');
    modelosOpcoes.forEach(op => {
      const modNorm = normalizarModelo(op.nome);
      if (!modNorm) return;

      const tipoModelo = op.tipoArma
        ? normalizarTipoArma(op.tipoArma)
        : inferirTipoArmaPorModelo(modNorm, catalogoArmas);

      // Se um tipo de arma foi selecionado, NUNCA inclui modelos de outro tipo (nem sem tipo)
      if (tipoNorm && tipoModelo !== tipoNorm) return;

      if (fabNorm) {
        // Verifica se este modelo já está vinculado a fabricante(s) conhecidos no catálogo para este tipo
        const entradasCatalogo = catalogoArmas.filter(item => {
          const mesmoModelo =
            normalizarModelo(item.modelo).toUpperCase() === modNorm.toUpperCase() ||
            normalizarModelo(item.modelo).replace(/[^A-Z0-9]/gi, '').toUpperCase() ===
              modNorm.replace(/[^A-Z0-9]/gi, '').toUpperCase();
          const mesmoTipo = !tipoNorm || normalizarTipoArma(item.tipo) === tipoNorm;
          return mesmoModelo && mesmoTipo && !!item.fabricante;
        });

        if (entradasCatalogo.length > 0) {
          const pertenceAoFabricante = entradasCatalogo.some(
            item =>
              normalizarFabricante(item.fabricante) === fabNorm ||
              fabricantesEquivalentes(item.fabricante, fabNorm)
          );
          if (!pertenceAoFabricante) return;
        }
        // Se não tem fabricante conhecido no catálogo (modelo novo cadastrado só com Nome + Tipo),
        // aparece normalmente para o tipo selecionado!
      }

      modelos.add(modNorm);
    });

    // 3. Fallback caso o fabricante selecionado ainda não possua modelos vinculados no catálogo:
    // mostra todos os modelos cadastrados estritamente para o mesmo Tipo de Arma (nunca de outros tipos)
    if (modelos.size === 0 && tipoNorm) {
      modelosOpcoes.forEach(op => {
        const modNorm = normalizarModelo(op.nome);
        const tipoModelo = op.tipoArma
          ? normalizarTipoArma(op.tipoArma)
          : inferirTipoArmaPorModelo(modNorm, catalogoArmas);
        if (modNorm && tipoModelo === tipoNorm) {
          modelos.add(modNorm);
        }
      });

      if (modelos.size === 0) {
        catalogoArmas.forEach(item => {
          if (normalizarTipoArma(item.tipo) === tipoNorm && item.modelo) {
            modelos.add(normalizarModelo(item.modelo));
          }
        });
      }
    }

    // 4. Se nenhum tipo nem fabricante foi selecionado, exibe todos os modelos conhecidos
    if (!tipoNorm && !fabNorm && modelos.size === 0) {
      modelosTotais.forEach(m => modelos.add(m));
    }

    return Array.from(modelos).filter(Boolean).sort();
  }, [catalogoArmas, opcoesArmas, modelosTotais]);

  const obterCalibreSugerido = useCallback((tipo?: string, fabricante?: string, modelo?: string): string | undefined => {
    if (!modelo) return undefined;
    const modNorm = normalizarModelo(modelo);
    const fabNorm = normalizarFabricante(fabricante);
    const tipoNorm = normalizarTipoArma(tipo);

    const exato = catalogoArmas.find(item => 
      normalizarModelo(item.modelo) === modNorm &&
      (!fabNorm || normalizarFabricante(item.fabricante) === fabNorm || fabricantesEquivalentes(item.fabricante, fabNorm)) &&
      (!tipoNorm || normalizarTipoArma(item.tipo) === tipoNorm) &&
      item.calibrePadrao
    );
    if (exato?.calibrePadrao) return normalizarCalibre(exato.calibrePadrao);

    const porModelo = catalogoArmas.find(item => normalizarModelo(item.modelo) === modNorm && item.calibrePadrao);
    if (porModelo?.calibrePadrao) return normalizarCalibre(porModelo.calibrePadrao);

    return undefined;
  }, [catalogoArmas]);

  const obterCalibresCompativeisContext = useCallback((tipo?: string, modelo?: string): string[] => {
    return obterCalibresCompativeis(tipo, modelo, catalogoArmas, calibresTotais);
  }, [catalogoArmas, calibresTotais]);

  const obterDadosPorModeloContext = useCallback((modelo: string) => {
    return obterDadosPorModelo(modelo, catalogoArmas);
  }, [catalogoArmas]);

  const aprenderItemArma = useCallback(async (tipo: string, fabricante: string, modelo: string, calibre?: string) => {
    if (!modelo || !fabricante) return;
    const tipNorm = normalizarTipoArma(tipo) || 'PISTOLA';
    const fabNorm = normalizarFabricante(fabricante);
    const modNorm = normalizarModelo(modelo);
    const calNorm = calibre ? normalizarCalibre(calibre) : undefined;

    // Atualiza catálogo em memória imediatamente
    setCatalogoArmas(prev => {
      const existe = prev.some(i => 
        normalizarTipoArma(i.tipo) === tipNorm &&
        normalizarFabricante(i.fabricante) === fabNorm &&
        normalizarModelo(i.modelo) === modNorm
      );
      if (existe) return prev;
      return [...prev, {
        tipo: tipNorm,
        fabricante: fabNorm,
        modelo: modNorm,
        calibrePadrao: calNorm
      }];
    });

    // Se a empresa estiver conectada, registra também nas opções da empresa
    if (usuario?.empresaId) {
      const mapaLocal = lerMapaTiposModelo(usuario.empresaId);
      if (tipNorm && !mapaLocal[modNorm.toUpperCase()]) {
        mapaLocal[modNorm.toUpperCase()] = tipNorm;
        salvarMapaTiposModelo(usuario.empresaId, mapaLocal);
      }

      try {
        let { error: insModErr } = await supabase.from('opcoes_armas').insert([{
          empresa_id: usuario.empresaId,
          tipo: 'modelo',
          nome: modNorm,
          tipo_arma: tipNorm || null
        }]);
        if (insModErr && ehErroColunaTipoArma(insModErr)) {
          const retry = await supabase.from('opcoes_armas').insert([{
            empresa_id: usuario.empresaId,
            tipo: 'modelo',
            nome: modNorm
          }]);
          insModErr = retry.error;
        }
        if (insModErr && insModErr.code !== '23505') console.warn('Erro aprendendo modelo:', insModErr.message);

        const { error: insFabErr } = await supabase.from('opcoes_armas').insert([{
          empresa_id: usuario.empresaId,
          tipo: 'fabricante',
          nome: fabNorm
        }]);
        if (insFabErr && insFabErr.code !== '23505') console.warn('Erro aprendendo fabricante:', insFabErr.message);

        if (calNorm) {
          const { error: insCalErr } = await supabase.from('opcoes_armas').insert([{
            empresa_id: usuario.empresaId,
            tipo: 'calibre',
            nome: calNorm
          }]);
          if (insCalErr && insCalErr.code !== '23505') console.warn('Erro aprendendo calibre:', insCalErr.message);
        }
      } catch (e) {
        console.error('Aprendizado silencioso opcoes_armas:', e);
      }
    }
  }, [usuario]);

  const carregarOpcoesArmas = useCallback(async () => {
    if (!usuario?.empresaId) return;
    setCarregandoOpcoes(true);
    try {
      const { data, error } = await supabase
        .from('opcoes_armas')
        .select('*')
        .eq('empresa_id', usuario.empresaId)
        .order('nome', { ascending: true });

      if (error) throw error;
      if (data) {
        const mapaLocal = lerMapaTiposModelo(usuario.empresaId);
        let mapaLocalAlterado = false;
        const pendentesBackfill: { id: string; tipoArma: string }[] = [];

        const opcoesMapeadas: OpcaoArma[] = data.map(row => {
          if (row.tipo !== 'modelo') {
            return {
              id: row.id,
              empresaId: row.empresa_id,
              tipo: row.tipo,
              nome: row.nome,
              criadoEm: row.criado_em,
            };
          }

          const chaveMod = normalizarModelo(row.nome).toUpperCase();
          const tipoDoBanco = row.tipo_arma ? normalizarTipoArma(row.tipo_arma) : '';
          const tipoDoLocal = mapaLocal[chaveMod] ? normalizarTipoArma(mapaLocal[chaveMod]) : '';
          const tipoInferido = inferirTipoArmaPorModelo(row.nome, catalogoArmas);
          const tipoFinal = tipoDoBanco || tipoDoLocal || tipoInferido || '';

          if (tipoFinal && mapaLocal[chaveMod] !== tipoFinal) {
            mapaLocal[chaveMod] = tipoFinal;
            mapaLocalAlterado = true;
          }
          if (!tipoDoBanco && tipoFinal) {
            pendentesBackfill.push({ id: row.id, tipoArma: tipoFinal });
          }

          return {
            id: row.id,
            empresaId: row.empresa_id,
            tipo: row.tipo,
            nome: row.nome,
            tipoArma: tipoFinal || undefined,
            criadoEm: row.criado_em,
          };
        });

        if (mapaLocalAlterado) {
          salvarMapaTiposModelo(usuario.empresaId, mapaLocal);
        }

        setOpcoesArmas(opcoesMapeadas);

        // Backfill silencioso no Supabase caso a coluna tipo_arma já exista na tabela
        if (pendentesBackfill.length > 0) {
          (async () => {
            for (const item of pendentesBackfill) {
              const { error: updErr } = await supabase
                .from('opcoes_armas')
                .update({ tipo_arma: item.tipoArma })
                .eq('id', item.id);
              if (updErr) {
                if (ehErroColunaTipoArma(updErr)) break; // Coluna ainda não migrada no Supabase; usa mapa local + catálogo
              }
            }
          })();
        }
      }
    } catch (err) {
      console.error('Erro ao carregar opções de armas:', err);
    } finally {
      setCarregandoOpcoes(false);
    }
  }, [usuario, catalogoArmas]);

  const inicializarOpcoesArmasPadrao = useCallback(async () => {
    if (!usuario?.empresaId || !estaAutenticado) return;
    setCarregandoOpcoes(true);
    try {
      // 1. Verificar o que já existe cadastrado no banco
      const { data: opcoesExistentes, error: findErr } = await supabase
        .from('opcoes_armas')
        .select('tipo')
        .eq('empresa_id', usuario.empresaId);

      if (findErr) throw findErr;

      const hasWeapons = opcoesExistentes && opcoesExistentes.some(row => row.tipo !== 'clube');
      const hasClubs = opcoesExistentes && opcoesExistentes.some(row => row.tipo === 'clube');

      const rowsToInsert: any[] = [];

      // 2. Se não tem opções de armas (modelo, calibre, fabricante), faz a carga delas
      if (!hasWeapons) {
        const modelos = new Set<string>(MODELOS_BASE.map(normalizarModelo));
        const calibres = new Set<string>(CALIBRES_BASE.map(normalizarCalibre));
        const fabricantes = new Set<string>(FABRICANTES_BASE.map(normalizarFabricante));

        const mapaTipoPorArmaExistente = new Map<string, string>();
        const { data: armasExistentes } = await supabase
          .from('armas')
          .select('tipo, modelo, calibre, fabricante')
          .eq('empresa_id', usuario.empresaId);

        if (armasExistentes) {
          armasExistentes.forEach(a => {
            if (a.modelo) {
              const m = normalizarModelo(a.modelo);
              if (m) {
                modelos.add(m);
                if (a.tipo) {
                  mapaTipoPorArmaExistente.set(m.toUpperCase(), normalizarTipoArma(a.tipo));
                }
              }
            }
            if (a.calibre) {
              const c = normalizarCalibre(a.calibre);
              if (c) calibres.add(c);
            }
            if (a.fabricante) {
              const f = normalizarFabricante(a.fabricante);
              if (f) fabricantes.add(f);
            }
          });
        }

        modelos.forEach(m => {
          if (m) {
            const tipoInf =
              mapaTipoPorArmaExistente.get(m.toUpperCase()) ||
              inferirTipoArmaPorModelo(m) ||
              null;
            rowsToInsert.push({ empresa_id: usuario.empresaId, tipo: 'modelo', nome: m, tipo_arma: tipoInf });
          }
        });
        calibres.forEach(c => {
          if (c) rowsToInsert.push({ empresa_id: usuario.empresaId, tipo: 'calibre', nome: c });
        });
        fabricantes.forEach(f => {
          if (f) rowsToInsert.push({ empresa_id: usuario.empresaId, tipo: 'fabricante', nome: f });
        });
      }

      // 3. Se não tem opções de clubes de tiro, faz a carga deles
      if (!hasClubs) {
        const clubes = new Set<string>();

        // a) Clube Parceiro Padrão
        const clubeParceiro = usuario?.dadosEmpresa?.clubeParceiroPadrao;
        if (clubeParceiro && clubeParceiro.trim() !== '') {
          clubes.add(clubeParceiro.trim().toUpperCase());
        }

        // b) Clubes filiados de clientes existentes
        clientes.forEach(c => {
          if (c.clubeFiliado && c.clubeFiliado.trim() !== '' && c.clubeFiliado.toUpperCase() !== 'NÃO RELATADO' && c.clubeFiliado.toUpperCase() !== 'NÃO FILIADO') {
            clubes.add(c.clubeFiliado.trim().toUpperCase());
          }
        });

        // c) Destinos de GTs anteriores (que não sejam em formato Cidade-UF)
        const { data: gtsExistentes } = await supabase
          .from('guias_trafego')
          .select('destino')
          .eq('empresa_id', usuario.empresaId);

        if (gtsExistentes) {
          gtsExistentes.forEach(gt => {
            if (gt.destino && gt.destino.trim() !== '') {
              const normalizado = gt.destino.trim().toUpperCase();
              const isCityUf = /^[A-ZÀ-ÿ\s.-]+-[A-Z]{2}$/.test(normalizado);
              if (!isCityUf) {
                clubes.add(normalizado);
              }
            }
          });
        }

        clubes.forEach(clube => {
          if (clube) rowsToInsert.push({ empresa_id: usuario.empresaId, tipo: 'clube', nome: clube });
        });
      }

      if (rowsToInsert.length > 0) {
        let { error: insertErr } = await supabase
          .from('opcoes_armas')
          .insert(rowsToInsert);

        if (insertErr && ehErroColunaTipoArma(insertErr)) {
          const semColuna = rowsToInsert.map(({ tipo_arma: _ignorado, ...resto }) => resto);
          const retry = await supabase.from('opcoes_armas').insert(semColuna);
          insertErr = retry.error;
        }

        if (insertErr) throw insertErr;
      }

      await carregarOpcoesArmas();
    } catch (err) {
      console.error('Erro ao inicializar opções padrão:', err);
    } finally {
      setCarregandoOpcoes(false);
    }
  }, [usuario, carregarOpcoesArmas, clientes]);

  const criarOpcaoArma = async (tipo: 'modelo' | 'calibre' | 'fabricante' | 'clube', nome: string, tipoArma?: string) => {
    if (!usuario?.empresaId) throw new Error('Usuário não autenticado');
    const nomeFormatado = tipo === 'calibre' 
      ? normalizarCalibre(nome) 
      : tipo === 'modelo' 
        ? normalizarModelo(nome) 
        : tipo === 'fabricante' 
          ? normalizarFabricante(nome) 
          : nome.trim().toUpperCase();
    if (!nomeFormatado) throw new Error('Nome inválido');

    const tipoArmaNorm =
      tipo === 'modelo'
        ? normalizarTipoArma(tipoArma) || inferirTipoArmaPorModelo(nomeFormatado, catalogoArmas) || ''
        : '';

    // Evitar duplicidade local antes de tentar salvar
    const duplicado = opcoesArmas.some(o => o.tipo === tipo && o.nome.toUpperCase() === nomeFormatado.toUpperCase());
    if (duplicado) throw new Error('Este item já está cadastrado.');

    if (tipo === 'modelo' && tipoArmaNorm) {
      const mapaLocal = lerMapaTiposModelo(usuario.empresaId);
      mapaLocal[nomeFormatado.toUpperCase()] = tipoArmaNorm;
      salvarMapaTiposModelo(usuario.empresaId, mapaLocal);
    }

    const payload: Record<string, any> = {
      empresa_id: usuario.empresaId,
      tipo,
      nome: nomeFormatado
    };
    if (tipo === 'modelo' && tipoArmaNorm) {
      payload.tipo_arma = tipoArmaNorm;
    }

    let { error } = await supabase.from('opcoes_armas').insert([payload]);
    if (error && ehErroColunaTipoArma(error)) {
      delete payload.tipo_arma;
      const retry = await supabase.from('opcoes_armas').insert([payload]);
      error = retry.error;
    }

    if (error) throw error;
    await carregarOpcoesArmas();
  };

  const atualizarOpcaoArma = async (id: string, novoNome: string, tipoArma?: string) => {
    if (!usuario?.empresaId) throw new Error('Usuário não autenticado');

    const item = opcoesArmas.find(o => o.id === id);
    if (!item) throw new Error('Item não encontrado');

    const nomeFormatado = item.tipo === 'calibre' 
      ? normalizarCalibre(novoNome) 
      : item.tipo === 'modelo' 
        ? normalizarModelo(novoNome) 
        : item.tipo === 'fabricante' 
          ? normalizarFabricante(novoNome) 
          : novoNome.trim().toUpperCase();
    if (!nomeFormatado) throw new Error('Nome inválido');

    const duplicado = opcoesArmas.some(o => o.id !== id && o.tipo === item.tipo && o.nome.toUpperCase() === nomeFormatado.toUpperCase());
    if (duplicado) throw new Error('Outro item com este nome já está cadastrado.');

    const tipoArmaNorm =
      item.tipo === 'modelo'
        ? normalizarTipoArma(tipoArma !== undefined ? tipoArma : item.tipoArma) || ''
        : '';

    if (item.tipo === 'modelo') {
      const mapaLocal = lerMapaTiposModelo(usuario.empresaId);
      const chaveAntiga = normalizarModelo(item.nome).toUpperCase();
      if (chaveAntiga !== nomeFormatado.toUpperCase()) {
        delete mapaLocal[chaveAntiga];
      }
      if (tipoArmaNorm) {
        mapaLocal[nomeFormatado.toUpperCase()] = tipoArmaNorm;
      } else {
        delete mapaLocal[nomeFormatado.toUpperCase()];
      }
      salvarMapaTiposModelo(usuario.empresaId, mapaLocal);
    }

    const payload: Record<string, any> = { nome: nomeFormatado };
    if (item.tipo === 'modelo') {
      payload.tipo_arma = tipoArmaNorm || null;
    }

    let { error } = await supabase
      .from('opcoes_armas')
      .update(payload)
      .eq('id', id);

    if (error && ehErroColunaTipoArma(error)) {
      const retry = await supabase
        .from('opcoes_armas')
        .update({ nome: nomeFormatado })
        .eq('id', id);
      error = retry.error;
    }

    if (error) throw error;
    await carregarOpcoesArmas();
  };

  const classificarModelosAutomaticamente = async (): Promise<{ identificados: number; totalSemTipo: number }> => {
    if (!usuario?.empresaId) return { identificados: 0, totalSemTipo: 0 };
    const modelos = opcoesArmas.filter(o => o.tipo === 'modelo');
    const semTipo = modelos.filter(m => !m.tipoArma);
    const mapaLocal = lerMapaTiposModelo(usuario.empresaId);

    let identificados = 0;
    let colunaIndisponivel = false;

    for (const m of semTipo) {
      const inferido = inferirTipoArmaPorModelo(m.nome, catalogoArmas);
      if (!inferido) continue;
      identificados += 1;
      mapaLocal[normalizarModelo(m.nome).toUpperCase()] = inferido;

      if (!colunaIndisponivel) {
        const { error } = await supabase
          .from('opcoes_armas')
          .update({ tipo_arma: inferido })
          .eq('id', m.id);
        if (error && ehErroColunaTipoArma(error)) {
          colunaIndisponivel = true;
        }
      }
    }

    if (identificados > 0) {
      salvarMapaTiposModelo(usuario.empresaId, mapaLocal);
      await carregarOpcoesArmas();
    }
    return { identificados, totalSemTipo: semTipo.length };
  };

  const deletarOpcaoArma = async (id: string) => {
    if (!usuario?.empresaId) throw new Error('Usuário não autenticado');
    const { error } = await supabase
      .from('opcoes_armas')
      .delete()
      .eq('id', id);

    if (error) throw error;
    await carregarOpcoesArmas();
  };

  useEffect(() => {
    if (usuario?.empresaId && estaAutenticado) {
      carregarClientes();
      if (usuario.tipoConta !== 'psicologa' && usuario.tipoConta !== 'instrutor') {
        carregarMetadadosArmas();
        inicializarOpcoesArmasPadrao();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usuario?.empresaId, usuario?.tipoConta, estaAutenticado]);

  const criarCliente = useCallback(async (
    dados: Omit<Cliente, 'id' | 'criadoEm' | 'atualizadoEm'>
  ): Promise<string> => {
    if (!usuario?.empresaId) throw new Error('Usuário não autenticado');
    
    if (dados.cpf) {
      const cleanCpf = dados.cpf.replace(/\D/g, '');
      if (cleanCpf) {
        const existe = clientes.some(c => c.cpf && c.cpf.replace(/\D/g, '') === cleanCpf);
        if (existe) {
          throw new Error('Já existe um cliente cadastrado com este CPF.');
        }
      }
    }
    
    const clienteId = uuidv4();
    
    let crUrl = dados.crUrl;
    let crIbamaUrl = dados.crIbamaUrl;
    let documentoPessoalUrl = dados.documentoPessoalUrl;
    
    if (crUrl && crUrl.startsWith('data:')) {
      const ext = crUrl.split(';base64,')[0].split(':')[1].split('/')[1] || 'pdf';
      const path = `${usuario.empresaId}/clientes/${clienteId}/cr_${uuidv4()}.${ext}`;
      crUrl = await uploadBase64File(crUrl, 'documentos-clientes', path) || '';
    }
    
    if (crIbamaUrl && crIbamaUrl.startsWith('data:')) {
      const ext = crIbamaUrl.split(';base64,')[0].split(':')[1].split('/')[1] || 'pdf';
      const path = `${usuario.empresaId}/clientes/${clienteId}/cr_ibama_${uuidv4()}.${ext}`;
      crIbamaUrl = await uploadBase64File(crIbamaUrl, 'documentos-clientes', path) || '';
    }

    if (documentoPessoalUrl && documentoPessoalUrl.startsWith('data:')) {
      const rawExt = documentoPessoalUrl.split(';base64,')[0].split(':')[1]?.split('/')[1] || 'jpg';
      const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
      const path = `${usuario.empresaId}/clientes/${clienteId}/doc_pessoal_${uuidv4()}.${ext}`;
      documentoPessoalUrl = await uploadPrivateBase64File(documentoPessoalUrl, 'documentos-pessoais', path) || '';
    }

    // Responsabilidade e alertas são estritamente isolados por empresa (multi-tenant)
    const dadosComUrls = {
      ...dados,
      crUrl,
      crIbamaUrl,
      ...(documentoPessoalUrl !== undefined ? { documentoPessoalUrl } : {}),
    };

    let { data, error } = await supabase
      .from('clientes')
      .insert([{ id: clienteId, ...mapToDB(dadosComUrls), empresa_id: usuario.empresaId }])
      .select()
      .single();

    if (error && ehErroColunaDocumentoPessoal(error)) {
      console.warn('[criarCliente] Coluna documento_pessoal_url ausente no banco — salvando sem anexo pessoal. Rode a migração 20261228_documento_pessoal_clientes.sql.');
      const payloadSemDoc = mapToDB(dadosComUrls);
      delete payloadSemDoc.documento_pessoal_url;
      const retry = await supabase
        .from('clientes')
        .insert([{ id: clienteId, ...payloadSemDoc, empresa_id: usuario.empresaId }])
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) throw error;
    await carregarClientes();
    return data.id;
  }, [carregarClientes, usuario, clientes]);

  const atualizarCliente = useCallback(async (id: string, dados: Partial<Cliente>, overrideEmpresaId?: string) => {
    if (!usuario?.empresaId) throw new Error('Usuário não autenticado');
    const localEmpresaId = usuario.empresaId;
    const portalEmpresaId = overrideEmpresaId;
    
    if (dados.cpf !== undefined) {
      const cleanCpf = dados.cpf.replace(/\D/g, '');
      if (cleanCpf) {
        const existe = clientes.some(c => c.id !== id && c.cpf && c.cpf.replace(/\D/g, '') === cleanCpf);
        if (existe) {
          throw new Error('Já existe outro cliente cadastrado com este CPF.');
        }
      }
    }
    
    let crUrl = dados.crUrl;
    let crIbamaUrl = dados.crIbamaUrl;
    let documentoPessoalUrl = dados.documentoPessoalUrl;
    const clienteAnterior = clientesRef.current.find(c => c.id === id);
    const docPessoalAnterior = clienteAnterior?.documentoPessoalUrl || '';
    
    if (crUrl && crUrl.startsWith('data:')) {
      const ext = crUrl.split(';base64,')[0].split(':')[1].split('/')[1] || 'pdf';
      const path = `${localEmpresaId}/clientes/${id}/cr_${uuidv4()}.${ext}`;
      crUrl = await uploadBase64File(crUrl, 'documentos-clientes', path) || '';
    }
    
    if (crIbamaUrl && crIbamaUrl.startsWith('data:')) {
      const ext = crIbamaUrl.split(';base64,')[0].split(':')[1].split('/')[1] || 'pdf';
      const path = `${localEmpresaId}/clientes/${id}/cr_ibama_${uuidv4()}.${ext}`;
      crIbamaUrl = await uploadBase64File(crIbamaUrl, 'documentos-clientes', path) || '';
    }

    if (documentoPessoalUrl && documentoPessoalUrl.startsWith('data:')) {
      const rawExt = documentoPessoalUrl.split(';base64,')[0].split(':')[1]?.split('/')[1] || 'jpg';
      const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
      const path = `${localEmpresaId}/clientes/${id}/doc_pessoal_${uuidv4()}.${ext}`;
      documentoPessoalUrl = await uploadPrivateBase64File(documentoPessoalUrl, 'documentos-pessoais', path) || '';
    }
    
    const dadosComUrls = {
      ...dados
    };
    if (crUrl !== undefined) dadosComUrls.crUrl = crUrl;
    if (crIbamaUrl !== undefined) dadosComUrls.crIbamaUrl = crIbamaUrl;
    if (documentoPessoalUrl !== undefined) dadosComUrls.documentoPessoalUrl = documentoPessoalUrl;

    // Buscar CPF atual do cliente antes de atualizar
    const { data: clienteAtual } = await supabase
      .from('clientes')
      .select('cpf')
      .eq('id', id)
      .single();

    // 1. Atualizar na base local
    let { error } = await supabase
      .from('clientes')
      .update({ ...mapToDB(dadosComUrls), atualizado_em: new Date().toISOString() })
      .eq('id', id);

    if (error && ehErroColunaDocumentoPessoal(error)) {
      console.warn('[atualizarCliente] Coluna documento_pessoal_url ausente no banco — atualizando sem anexo pessoal.');
      const payloadSemDoc = mapToDB(dadosComUrls);
      delete payloadSemDoc.documento_pessoal_url;
      const retry = await supabase
        .from('clientes')
        .update({ ...payloadSemDoc, atualizado_em: new Date().toISOString() })
        .eq('id', id);
      error = retry.error;
    }

    if (error) throw error;

    // Se o documento pessoal anterior foi substituído ou removido, limpa o arquivo antigo do Storage privado
    if (
      documentoPessoalUrl !== undefined &&
      docPessoalAnterior &&
      docPessoalAnterior !== documentoPessoalUrl &&
      docPessoalAnterior.startsWith('storage://')
    ) {
      void removerArquivoStorage(docPessoalAnterior);
    }

    // 2. Atualizar na base do portal (se houver vínculo ativo)
    if (portalEmpresaId && portalEmpresaId !== localEmpresaId) {
      const { data: cData } = await supabase
        .from('clientes')
        .select('id')
        .eq('empresa_id', portalEmpresaId)
        .limit(1)
        .maybeSingle();

      if (cData) {
        await supabase
          .from('clientes')
          .update({ ...mapToDB(dadosComUrls), atualizado_em: new Date().toISOString() })
          .eq('id', cData.id);
      }
    }

    // Se encontramos o CPF, atualizar as ordens e orçamentos vinculados a este cliente (estritamente na empresa atual)
    if (clienteAtual?.cpf) {
      const payloadVinculados: any = {};
      if (dados.nome !== undefined) payloadVinculados.nome_cliente = String(dados.nome).toUpperCase();
      if (dados.contato !== undefined) payloadVinculados.contato = dados.contato;
      if (dados.cpf !== undefined) payloadVinculados.cpf = dados.cpf;
      if (dados.senhaGov !== undefined) payloadVinculados.senha_gov = dados.senhaGov;
      if (dados.endereco !== undefined) payloadVinculados.endereco = String(dados.endereco).toUpperCase();
      if (dados.filiadoProTiro !== undefined) payloadVinculados.filiado_pro_tiro = dados.filiadoProTiro;
      if (dados.clubeFiliado !== undefined) payloadVinculados.clube_filiado = dados.clubeFiliado;

      if (Object.keys(payloadVinculados).length > 0) {
        payloadVinculados.atualizado_em = new Date().toISOString();
        
        // Atualiza ordens
        await supabase
          .from('ordens')
          .update(payloadVinculados)
          .eq('cpf', clienteAtual.cpf)
          .eq('empresa_id', localEmpresaId);

        // Atualiza orçamentos
        await supabase
          .from('orcamentos')
          .update(payloadVinculados)
          .eq('cpf', clienteAtual.cpf)
          .eq('empresa_id', localEmpresaId);
      }
    }

    await carregarClientes();
  }, [carregarClientes, usuario, clientes]);

  const deletarCliente = useCallback(async (id: string) => {
    const { error } = await supabase
      .from('clientes')
      .delete()
      .eq('id', id);

    if (error) throw error;
    await carregarClientes();
  }, [carregarClientes]);

  const buscarCliente = useCallback(async (id: string) => {
    if (!usuario?.empresaId) return undefined;
    const { data, error } = await supabase
      .from('clientes')
      .select('*')
      .eq('id', id)
      .eq('empresa_id', usuario.empresaId)
      .single();

    if (error || !data) return undefined;
    return mapFromDB(data);
  }, [usuario]);

  const buscarClientePorNomeExato = useCallback(async (nome: string) => {
    if (!usuario?.empresaId) return undefined;
    const { data, error } = await supabase
      .from('clientes')
      .select('*')
      .ilike('nome', nome)
      .eq('empresa_id', usuario.empresaId)
      .limit(1)
      .single();

    if (error || !data) return undefined;
    return mapFromDB(data);
  }, [usuario]);

  const clubesRegistrados = React.useMemo(() => {
    const todosClubes = clientes
      .map(c => c.clubeFiliado)
      .filter(c => c && c.trim().length > 0 && c.toUpperCase() !== 'NÃO RELATADO');
    
    const clubesOpcoes = opcoesArmas
      .filter(o => o.tipo === 'clube')
      .map(o => o.nome);
    
    return Array.from(new Set([...todosClubes, ...clubesOpcoes].map(c => c.toUpperCase()))).sort();
  }, [clientes, opcoesArmas]);

  // --- Gestão de Armas ---
  const buscarArmas = useCallback(async (clienteId: string, overrideEmpresaId?: string) => {
    if (!usuario?.empresaId || !clienteId) return [];

    const clienteIds = new Set<string>([clienteId]);
    const cacEmpresaIds = new Set<string>();

    if (overrideEmpresaId && overrideEmpresaId !== usuario.empresaId) {
      cacEmpresaIds.add(overrideEmpresaId);
    }

    // 1. Identificar dados do cliente (CPF / Nome) para localizar possíveis vínculos ou cadastros correlatos
    const listaClientes = clientesRef.current;
    let clienteAlvo = listaClientes.find(c => c.id === clienteId);
    if (!clienteAlvo) {
      try {
        const { data: cliRow } = await supabase
          .from('clientes')
          .select('id, nome, cpf, empresa_id')
          .eq('id', clienteId)
          .maybeSingle();
        if (cliRow) {
          clienteAlvo = {
            id: cliRow.id,
            nome: cliRow.nome || '',
            cpf: cliRow.cpf || '',
            empresaId: cliRow.empresa_id || undefined
          } as Cliente;
        }
      } catch {
        // Ignorar erro silencioso na busca auxiliar
      }
    }

    if (clienteAlvo) {
      const cpfLimpo = (clienteAlvo.cpf || '').replace(/\D/g, '');
      const nomeNorm = removerAcentos((clienteAlvo.nome || '').trim().toUpperCase().replace(/\s+/g, ' '));

      // Incluir outros registros em memória do mesmo cliente (mesmo CPF ou mesmo nome normalizado)
      listaClientes.forEach(c => {
        const cCpf = (c.cpf || '').replace(/\D/g, '');
        const cNome = removerAcentos((c.nome || '').trim().toUpperCase().replace(/\s+/g, ' '));
        if ((cpfLimpo.length >= 11 && cCpf === cpfLimpo) || (nomeNorm.length > 0 && cNome === nomeNorm)) {
          clienteIds.add(c.id);
        }
      });

      if (cpfLimpo.length >= 11) {
        const cpfFormatado = cpfLimpo.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
        try {
          const [clientesMesmoCpfRes, vinculoRes] = await Promise.all([
            supabase
              .from('clientes')
              .select('id, empresa_id')
              .or(`cpf.eq.${cpfLimpo},cpf.eq.${cpfFormatado}`),
            supabase
              .from('vinculos_despachante_cac')
              .select('cac_empresa_id')
              .eq('despachante_empresa_id', usuario.empresaId)
              .eq('status', 'ativo')
              .or(`cac_cpf.eq.${cpfLimpo},cac_cpf.eq.${cpfFormatado}`)
              .maybeSingle()
          ]);

          if (clientesMesmoCpfRes.data) {
            clientesMesmoCpfRes.data.forEach(row => {
              if (row.id) clienteIds.add(row.id);
            });
          }
          if (vinculoRes.data?.cac_empresa_id) {
            cacEmpresaIds.add(vinculoRes.data.cac_empresa_id);
          }
        } catch {
          // Ignorar falha de rede/RLS nas consultas complementares
        }
      }
    }

    // 2. Buscar armas pelos cliente_ids (sem restringir empresa_id para não ocultar armas salvas sob empresa_id vinculado)
    const { data: armasPorCliente, error } = await supabase
      .from('armas')
      .select('*')
      .in('cliente_id', Array.from(clienteIds))
      .order('modelo', { ascending: true });

    if (error) throw error;

    let todasRows: any[] = [...(armasPorCliente || [])];

    // 3. Se houver workspace CAC vinculado, buscar também armas registradas diretamente no cac_empresa_id
    if (cacEmpresaIds.size > 0) {
      const { data: armasPorEmpresaCac } = await supabase
        .from('armas')
        .select('*')
        .in('empresa_id', Array.from(cacEmpresaIds))
        .order('modelo', { ascending: true });

      if (armasPorEmpresaCac && armasPorEmpresaCac.length > 0) {
        todasRows = [...todasRows, ...armasPorEmpresaCac];
      }
    }

    // 4. Ordenar priorizando o registro local do cliente e deduplicar por ID e por Número de Série
    todasRows.sort((a, b) => {
      const scoreA = (a.cliente_id === clienteId ? 2 : 0) + (a.empresa_id === usuario.empresaId ? 1 : 0);
      const scoreB = (b.cliente_id === clienteId ? 2 : 0) + (b.empresa_id === usuario.empresaId ? 1 : 0);
      return scoreB - scoreA;
    });

    const vistosId = new Set<string>();
    const mapaPorSerie = new Map<string, any>();
    const resultadoRows: any[] = [];

    for (const row of todasRows) {
      if (!row || vistosId.has(row.id)) continue;
      vistosId.add(row.id);

      const serieNorm = (row.numero_serie || '').trim().toUpperCase();
      const temSerieValida = serieNorm.length > 0 && serieNorm !== 'NÃO INFORMADO' && serieNorm !== 'NAO INFORMADO' && serieNorm !== 'N/I' && serieNorm !== '-';

      if (temSerieValida) {
        const existente = mapaPorSerie.get(serieNorm);
        if (existente) {
          // Mesclar campos complementares caso o registro secundário tenha informações mais completas
          if (!existente.tipo && row.tipo) existente.tipo = row.tipo;
          if (!existente.numero_sigma && row.numero_sigma) existente.numero_sigma = row.numero_sigma;
          if (!existente.vencimento_craf && row.vencimento_craf) existente.vencimento_craf = row.vencimento_craf;
          if (!existente.craf_url && row.craf_url) existente.craf_url = row.craf_url;
          if (!existente.craf_em_renovacao && row.craf_em_renovacao) existente.craf_em_renovacao = row.craf_em_renovacao;
          continue;
        }
        const copia = { ...row };
        mapaPorSerie.set(serieNorm, copia);
        resultadoRows.push(copia);
      } else {
        resultadoRows.push({ ...row });
      }
    }

    resultadoRows.sort((a, b) => (a.modelo || '').localeCompare(b.modelo || ''));

    return resultadoRows.map(row => ({
      id: row.id,
      clienteId: row.cliente_id,
      tipo: row.tipo || '',
      modelo: row.modelo,
      calibre: row.calibre,
      fabricante: row.fabricante,
      numeroSerie: row.numero_serie,
      numeroSigma: row.numero_sigma,
      acervo: row.acervo,
      vencimentoCraf: row.vencimento_craf,
      crafUrl: row.craf_url,
      crafEmRenovacao: !!row.craf_em_renovacao,
      criadoEm: row.criado_em
    }));
  }, [usuario?.empresaId]);

  const salvarArma = useCallback(async (dados: Partial<Arma> & { clienteId: string }, overrideEmpresaId?: string) => {
    if (!usuario?.empresaId) throw new Error('Usuário não autenticado');
    const isClienteLocal = clientes.some(c => c.id === dados.clienteId);
    const empresaIdPrincipal = isClienteLocal ? usuario.empresaId : (overrideEmpresaId || usuario.empresaId);
    const armaId = dados.id || uuidv4();

    let crafUrl = (dados as any).crafUrl;
    if (crafUrl && crafUrl.startsWith('data:')) {
      const ext = crafUrl.split(';base64,')[0].split(':')[1].split('/')[1] || 'pdf';
      const path = `${empresaIdPrincipal}/clientes/${dados.clienteId}/armas/${armaId}/craf_${uuidv4()}.${ext}`;
      crafUrl = await uploadBase64File(crafUrl, 'documentos-clientes', path) || '';
    }

    const payload = {
      cliente_id: dados.clienteId,
      tipo: dados.tipo || 'Pistola',
      modelo: dados.modelo ?? '',
      calibre: dados.calibre ?? '',
      fabricante: dados.fabricante ?? '',
      numero_serie: dados.numeroSerie ?? '',
      numero_sigma: dados.numeroSigma ?? '',
      acervo: dados.acervo || 'Tiro Desportivo',
      vencimento_craf: dados.vencimentoCraf || null,
      craf_url: crafUrl || null,
      craf_em_renovacao: dados.crafEmRenovacao !== undefined ? dados.crafEmRenovacao : false,
      empresa_id: empresaIdPrincipal
    };

    const { error } = await supabase
      .from('armas')
      .upsert({ id: armaId, ...payload });
    if (error) throw error;

    // Se houver vínculo ativo com CAC (overrideEmpresaId diferente da empresa local), espelhar no workspace do CAC com ID próprio
    if (isClienteLocal && overrideEmpresaId && overrideEmpresaId !== usuario.empresaId) {
      try {
        const { data: clienteCac } = await supabase
          .from('clientes')
          .select('id')
          .eq('empresa_id', overrideEmpresaId)
          .limit(1)
          .maybeSingle();

        if (clienteCac?.id && clienteCac.id !== dados.clienteId) {
          const serieNorm = (dados.numeroSerie || '').trim().toUpperCase();
          let portalArmaId: string | undefined;
          if (serieNorm) {
            const { data: existentePortal } = await supabase
              .from('armas')
              .select('id')
              .eq('empresa_id', overrideEmpresaId)
              .ilike('numero_serie', serieNorm)
              .limit(1)
              .maybeSingle();
            if (existentePortal?.id && existentePortal.id !== armaId) {
              portalArmaId = existentePortal.id;
            }
          }
          await supabase
            .from('armas')
            .upsert({
              id: portalArmaId || uuidv4(),
              ...payload,
              cliente_id: clienteCac.id,
              empresa_id: overrideEmpresaId
            });
        }
      } catch (syncErr) {
        console.warn('Aviso ao sincronizar arma com portal CAC:', syncErr);
      }
    }
    
    if (dados.modelo && dados.fabricante) {
      await aprenderItemArma(
        dados.tipo || '',
        dados.fabricante,
        dados.modelo,
        dados.calibre || undefined
      );
    }

    await carregarMetadadosArmas();
  }, [carregarMetadadosArmas, aprenderItemArma, usuario, clientes]);

  const deletarArma = useCallback(async (id: string, overrideEmpresaId?: string) => {
    const { error } = await supabase.from('armas').delete().eq('id', id);
    if (error) throw error;
    await carregarMetadadosArmas();
  }, [carregarMetadadosArmas]);

  // --- Gestão de GTs ---
  const buscarGts = useCallback(async (armaId: string, _overrideEmpresaId?: string) => {
    if (!usuario?.empresaId || !armaId) return [];
    const { data, error } = await supabase
      .from('guias_trafego')
      .select('*')
      .eq('arma_id', armaId)
      .order('vencimento', { ascending: true });
    
    if (error) throw error;
    return (data || []).map(row => ({
      id: row.id,
      armaId: row.arma_id,
      tipo: row.tipo,
      vencimento: row.vencimento,
      destino: row.destino,
      arquivoUrl: row.arquivo_url,
      gtEmRenovacao: !!row.gt_em_renovacao,
      criadoEm: row.criado_em
    }));
  }, [usuario]);

  const salvarGt = useCallback(async (dados: Partial<GuiaTrafego> & { armaId: string }, overrideEmpresaId?: string) => {
    if (!usuario?.empresaId) throw new Error('Usuário não autenticado');
    const empresaId = overrideEmpresaId || usuario.empresaId;
    const gtId = dados.id || uuidv4();

    let arquivoUrl = (dados as any).arquivoUrl;
    if (arquivoUrl && arquivoUrl.startsWith('data:')) {
      const ext = arquivoUrl.split(';base64,')[0].split(':')[1].split('/')[1] || 'pdf';
      const path = `${empresaId}/armas/${dados.armaId}/gts/${gtId}/gt_${uuidv4()}.${ext}`;
      arquivoUrl = await uploadBase64File(arquivoUrl, 'documentos-clientes', path) || '';
    }

    const payload = {
      arma_id: dados.armaId,
      tipo: dados.tipo || 'Treino',
      vencimento: dados.vencimento,
      destino: dados.destino ?? '',
      arquivo_url: arquivoUrl || null,
      gt_em_renovacao: dados.gtEmRenovacao !== undefined ? dados.gtEmRenovacao : false,
      empresa_id: empresaId
    };

    if (dados.id) {
      const { error } = await supabase
        .from('guias_trafego')
        .update(payload)
        .eq('id', dados.id);
      if (error) throw error;
    } else {
      const { error } = await supabase
        .from('guias_trafego')
        .insert([{ id: gtId, ...payload }]);
      if (error) throw error;
    }
  }, [usuario]);

  const deletarGt = useCallback(async (id: string, overrideEmpresaId?: string) => {
    const { error } = await supabase.from('guias_trafego').delete().eq('id', id);
    if (error) throw error;
  }, []);

  // --- Gestão de Manejo ---
  const buscarManejos = useCallback(async (clienteId: string, overrideEmpresaId?: string) => {
    if (!usuario?.empresaId || !clienteId) return [];

    const clienteIds = new Set<string>([clienteId]);
    const cacEmpresaIds = new Set<string>();

    if (overrideEmpresaId && overrideEmpresaId !== usuario.empresaId) {
      cacEmpresaIds.add(overrideEmpresaId);
    }

    const listaClientes = clientesRef.current;
    let clienteAlvo = listaClientes.find(c => c.id === clienteId);
    if (!clienteAlvo) {
      try {
        const { data: cliRow } = await supabase
          .from('clientes')
          .select('id, nome, cpf, empresa_id')
          .eq('id', clienteId)
          .maybeSingle();
        if (cliRow) {
          clienteAlvo = {
            id: cliRow.id,
            nome: cliRow.nome || '',
            cpf: cliRow.cpf || '',
            empresaId: cliRow.empresa_id || undefined
          } as Cliente;
        }
      } catch {
        // Ignorar erro silencioso na busca auxiliar
      }
    }

    if (clienteAlvo) {
      const cpfLimpo = (clienteAlvo.cpf || '').replace(/\D/g, '');
      const nomeNorm = removerAcentos((clienteAlvo.nome || '').trim().toUpperCase().replace(/\s+/g, ' '));

      listaClientes.forEach(c => {
        const cCpf = (c.cpf || '').replace(/\D/g, '');
        const cNome = removerAcentos((c.nome || '').trim().toUpperCase().replace(/\s+/g, ' '));
        if ((cpfLimpo.length >= 11 && cCpf === cpfLimpo) || (nomeNorm.length > 0 && cNome === nomeNorm)) {
          clienteIds.add(c.id);
        }
      });

      if (cpfLimpo.length >= 11) {
        const cpfFormatado = cpfLimpo.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
        try {
          const [clientesMesmoCpfRes, vinculoRes] = await Promise.all([
            supabase
              .from('clientes')
              .select('id, empresa_id')
              .or(`cpf.eq.${cpfLimpo},cpf.eq.${cpfFormatado}`),
            supabase
              .from('vinculos_despachante_cac')
              .select('cac_empresa_id')
              .eq('despachante_empresa_id', usuario.empresaId)
              .eq('status', 'ativo')
              .or(`cac_cpf.eq.${cpfLimpo},cac_cpf.eq.${cpfFormatado}`)
              .maybeSingle()
          ]);

          if (clientesMesmoCpfRes.data) {
            clientesMesmoCpfRes.data.forEach(row => {
              if (row.id) clienteIds.add(row.id);
            });
          }
          if (vinculoRes.data?.cac_empresa_id) {
            cacEmpresaIds.add(vinculoRes.data.cac_empresa_id);
          }
        } catch {
          // Ignorar falha de rede/RLS nas consultas complementares
        }
      }
    }

    const { data, error } = await supabase
      .from('autorizacoes_manejo')
      .select('*')
      .in('cliente_id', Array.from(clienteIds))
      .order('vencimento', { ascending: true });
    
    if (error) throw error;

    let todasRows: any[] = [...(data || [])];
    if (cacEmpresaIds.size > 0) {
      const { data: portalManejos } = await supabase
        .from('autorizacoes_manejo')
        .select('*')
        .in('empresa_id', Array.from(cacEmpresaIds))
        .order('vencimento', { ascending: true });
      if (portalManejos && portalManejos.length > 0) {
        todasRows = [...todasRows, ...portalManejos];
      }
    }

    todasRows.sort((a, b) => {
      const scoreA = (a.cliente_id === clienteId ? 2 : 0) + (a.empresa_id === usuario.empresaId ? 1 : 0);
      const scoreB = (b.cliente_id === clienteId ? 2 : 0) + (b.empresa_id === usuario.empresaId ? 1 : 0);
      return scoreB - scoreA;
    });

    const vistosId = new Set<string>();
    const vistosChave = new Set<string>();
    const filtrados: any[] = [];
    for (const row of todasRows) {
      if (!row || vistosId.has(row.id)) continue;
      vistosId.add(row.id);
      const chave = `${(row.nome_fazenda || '').trim().toUpperCase()}_${(row.numero_car || '').trim().toUpperCase()}`;
      if (chave !== '_' && vistosChave.has(chave)) continue;
      if (chave !== '_') vistosChave.add(chave);
      filtrados.push(row);
    }

    filtrados.sort((a, b) => (a.vencimento || '').localeCompare(b.vencimento || ''));

    return filtrados.map(row => ({
      id: row.id,
      clienteId: row.cliente_id,
      numeroCar: row.numero_car,
      nomeFazenda: row.nome_fazenda,
      nomeProprietario: row.nome_proprietario,
      cidade: row.cidade,
      vencimento: row.vencimento,
      arquivoUrl: row.arquivo_url,
      status: row.status || 'Ativo',
      manejoEmRenovacao: !!row.manejo_em_renovacao,
      criadoEm: row.criado_em
    }));
  }, [usuario?.empresaId]);

  const salvarManejo = useCallback(async (dados: Partial<AutorizacaoManejo> & { clienteId: string }, overrideEmpresaId?: string) => {
    if (!usuario?.empresaId) throw new Error('Usuário não autenticado');
    const isClienteLocal = clientes.some(c => c.id === dados.clienteId);
    const empresaIdPrincipal = isClienteLocal ? usuario.empresaId : (overrideEmpresaId || usuario.empresaId);
    const manejoId = dados.id || uuidv4();

    let arquivoUrl = (dados as any).arquivoUrl;
    if (arquivoUrl && arquivoUrl.startsWith('data:')) {
      const ext = arquivoUrl.split(';base64,')[0].split(':')[1].split('/')[1] || 'pdf';
      const path = `${empresaIdPrincipal}/clientes/${dados.clienteId}/manejos/${manejoId}/manejo_${uuidv4()}.${ext}`;
      arquivoUrl = await uploadBase64File(arquivoUrl, 'documentos-clientes', path) || '';
    }

    const payload = {
      cliente_id: dados.clienteId,
      numero_car: dados.numeroCar ?? '',
      nome_fazenda: dados.nomeFazenda ?? '',
      nome_proprietario: dados.nomeProprietario ?? '',
      cidade: dados.cidade ?? '',
      vencimento: dados.vencimento,
      status: dados.status || 'Ativo',
      arquivo_url: arquivoUrl || null,
      manejo_em_renovacao: dados.manejoEmRenovacao !== undefined ? dados.manejoEmRenovacao : false,
      empresa_id: empresaIdPrincipal
    };

    if (dados.id) {
      const { error } = await supabase
        .from('autorizacoes_manejo')
        .update(payload)
        .eq('id', dados.id);
      if (error) throw error;
    } else {
      const { error } = await supabase
        .from('autorizacoes_manejo')
        .insert([{ id: manejoId, ...payload }]);
      if (error) throw error;
    }

    if (isClienteLocal && overrideEmpresaId && overrideEmpresaId !== usuario.empresaId) {
      try {
        const { data: clienteCac } = await supabase
          .from('clientes')
          .select('id')
          .eq('empresa_id', overrideEmpresaId)
          .limit(1)
          .maybeSingle();

        if (clienteCac?.id && clienteCac.id !== dados.clienteId) {
          const fazNorm = (dados.nomeFazenda || '').trim().toUpperCase();
          let portalManejoId: string | undefined;
          if (fazNorm) {
            const { data: existentePortal } = await supabase
              .from('autorizacoes_manejo')
              .select('id')
              .eq('empresa_id', overrideEmpresaId)
              .ilike('nome_fazenda', fazNorm)
              .limit(1)
              .maybeSingle();
            if (existentePortal?.id && existentePortal.id !== manejoId) {
              portalManejoId = existentePortal.id;
            }
          }
          await supabase
            .from('autorizacoes_manejo')
            .upsert({
              id: portalManejoId || uuidv4(),
              ...payload,
              cliente_id: clienteCac.id,
              empresa_id: overrideEmpresaId
            });
        }
      } catch (syncErr) {
        console.warn('Aviso ao sincronizar manejo com portal CAC:', syncErr);
      }
    }
  }, [usuario, clientes]);

  const deletarManejo = useCallback(async (id: string, overrideEmpresaId?: string) => {
    const { error } = await supabase.from('autorizacoes_manejo').delete().eq('id', id);
    if (error) throw error;
  }, []);

  // --- Gestão de Créditos ---
  const buscarCreditos = useCallback(async (clienteId: string) => {
    if (!usuario?.empresaId) return [];
    const { data, error } = await supabase
      .from('creditos_cliente')
      .select('*')
      .eq('cliente_id', clienteId)
      .eq('empresa_id', usuario.empresaId)
      .order('criado_em', { ascending: false });
    
    if (error) throw error;
    return data.map(row => ({
      id: row.id,
      clienteId: row.cliente_id,
      tipo: row.tipo,
      valor: Number(row.valor),
      descricao: row.descricao,
      origemId: row.origem_id,
      criadoPorNome: row.criado_por_nome,
      criadoEm: row.criado_em
    }));
  }, [usuario]);

  const adicionarCredito = useCallback(async (dados: Omit<CreditoCliente, 'id' | 'criadoEm'>) => {
    if (!usuario?.empresaId) throw new Error('Usuário não autenticado');
    const { error } = await supabase
      .from('creditos_cliente')
      .insert([{
        cliente_id: dados.clienteId,
        tipo: dados.tipo,
        valor: dados.valor,
        descricao: dados.descricao,
        origem_id: dados.origemId || null,
        criado_por_nome: dados.criadoPorNome || null,
        empresa_id: usuario.empresaId
      }]);
    if (error) throw error;
  }, [usuario]);

  const atualizarCredito = useCallback(async (
    id: string,
    dados: Partial<Pick<CreditoCliente, 'tipo' | 'valor' | 'descricao'>>
  ) => {
    const payload: Record<string, any> = {};
    if (dados.tipo !== undefined) payload.tipo = dados.tipo;
    if (dados.valor !== undefined) payload.valor = dados.valor;
    if (dados.descricao !== undefined) payload.descricao = dados.descricao;
    const { error } = await supabase
      .from('creditos_cliente')
      .update(payload)
      .eq('id', id);
    if (error) throw error;
  }, []);

  const deletarCredito = useCallback(async (id: string) => {
    const { error } = await supabase.from('creditos_cliente').delete().eq('id', id);
    if (error) throw error;
  }, []);

  const buscarModelosDeclaracao = useCallback(async (): Promise<ModeloDeclaracao[]> => {
    if (!usuario?.empresaId) return [];
    const { data, error } = await supabase
      .from('modelos_declaracao')
      .select('*')
      .eq('empresa_id', usuario.empresaId)
      .order('titulo', { ascending: true });

    if (error) throw error;

    const modelosPadrao = [
      {
        titulo: 'AUTO DECLARAÇÃO DE ENDEREÇO 5 ANOS',
        texto: 'Eu, {{nome}}, portador(a) do CPF nº {{cpf}} declaro para devidos fins que também resido no imóvel localizado no endereço {{endereco}} nos anos de {{ano_1}}, {{ano_2}}, {{ano_3}}, {{ano_4}} e {{ano_5}} até a presente data.\n\n{{ano_1}}: {{endereco_ano_1}}\n{{ano_2}}: {{endereco_ano_2}}\n{{ano_3}}: {{endereco_ano_3}}\n{{ano_4}}: {{endereco_ano_4}}\n{{ano_5}}: {{endereco_ano_5}}\n\nDeclaro ainda, estar ciente de que a falsidade da presente declaração pode implicar na sanção penal prevista no art. 299 do Código Penal, conforme transcrição abaixo:\n\n“Art. 299: Omitir, em documento público ou particular, declaração que nele deveria constar, ou nele inserir ou fazer inserir declaração falsa ou diversa da que devia ser escrita, com o fim de prejudicar direito, criar obrigação ou alterar a verdade sobre fato juridicamente relevante: Pena - reclusão, de um a cinco anos, e multa, se o documento é público, e reclusão de um a três anos, e multa, de quinhentos réis a cinco mil réis, se o documento é particular.”',
        empresa_id: usuario.empresaId
      },
      {
        titulo: 'DECLARAÇÃO DE ENDEREÇO 5 ANOS (ASSINADA POR TERCEIROS)',
        texto: 'Eu, {{nome_terceiro}}, portador(a) do CPF nº {{cpf_terceiro}} declaro para devidos fins que {{nome}} portador do CPF nº {{cpf}} residiu no imóvel localizado no endereço {{endereco}} nos anos de {{ano_1}}, {{ano_2}}, {{ano_3}}, {{ano_4}} e {{ano_5}} e reside até a presente data.\n\n{{ano_1}}: {{endereco_ano_1}}\n{{ano_2}}: {{endereco_ano_2}}\n{{ano_3}}: {{endereco_ano_3}}\n{{ano_4}}: {{endereco_ano_4}}\n{{ano_5}}: {{endereco_ano_5}}\n\nDeclaro ainda, estar ciente de que a falsidade da presente declaração pode implicar na sanção penal prevista no art. 299 do Código Penal, conforme transcrição abaixo:\n\n“Art. 299: Omitir, em documento público ou particular, declaração que nele deveria constar, ou nele inserir ou fazer inserir declaração falsa ou diversa da que devia ser escrita, com o fim de prejudicar direito, criar obrigação ou alterar a verdade sobre fato juridicamente relevante: Pena - reclusão, de um a cinco anos, e multa, se o documento é público, e reclusão de um a três anos, e multa, de quinhentos réis a cinco mil réis, se o documento é particular.”',
        empresa_id: usuario.empresaId
      },
      {
        titulo: 'DECLARAÇÃO DE INEXISTÊNCIA DE ARMA DE FOGO VINCULADA À ATIVIDADE',
        texto: 'Eu, {{nome}}, portador(a) do RG nº {{rg}} e do CPF nº {{cpf}} nascido(a) na data de {{data_nascimento}}, residente no endereço {{endereco}}, filho(a) de {{nome_pai}} e {{nome_mae}}, venho através desta declarar que:\n\nDECLARO, sob as penas da lei, em especial o art. 299 do Código Penal Brasileiro (Falsidade Ideológica), para fins de instrução de processo de Exclusão da Atividade de Tiro Desportivo do meu Certificado de Registro junto a Polícia Federal do Brasil, que NÃO POSSUO nenhuma arma de fogo registrada, acervada ou de qualquer forma vinculada à atividade de Tiro Desportivo em meu nome.\n\nDeclaro ainda estar ciente de que a inveracidade das informações aqui prestadas poderá acarretar sanções penais, civis e administrativas cabíveis.\n\nPor ser expressão da verdade, assino a presente declaração.',
        empresa_id: usuario.empresaId
      },
      {
        titulo: 'DECLARAÇÃO DE COMPROMISSO DE PARTICIPAÇÃO EM TREINAMENTOS E COMPETIÇÕES',
        texto: 'DADOS DA ENTIDADE DE TIRO DECLARANTE\nNome: {{clube_nome}}\nCNPJ: {{clube_cnpj}}\nCertificado de Registro: {{clube_cr}} (Vencimento: {{clube_cr_validade}})\nEndereço: {{clube_endereco}}\n\nDADOS DO ATIRADOR DESPORTIVO\nNome: {{nome}}\nCPF: {{cpf}}\nCertificado de Registro: {{numero_cr}} (Vencimento: {{vencimento_cr}})\nEndereço: {{endereco}}\n\nFILIAÇÃO À ENTIDADE DE TIRO\nNúmero: {{clube_filiacao_num}}\nData: {{clube_filiacao_data}}\n\nCOMPROMISSO\nEu, {{nome}}, portador do CPF nº {{cpf}}, residente no endereço {{endereco}}, portador do RG nº {{rg}}, filiado à Entidade de Tiro acima nomeada, ME COMPROMETO a comprovar, no mínimo, a habitualidade e a participação em treinamentos e competições na forma prevista na legislação vigente (Art. 35 do Decreto nº 11.615/2023).\n\nPor ser expressão da verdade, firmo o presente compromisso.',
        empresa_id: usuario.empresaId
      },
      {
        titulo: 'DECLARAÇÃO DE IDONEIDADE',
        texto: 'Eu, {{nome}}, nascido(a) em {{data_nascimento}}, filho(a) de {{nome_pai}} e {{nome_mae}}, portador do CPF nº {{cpf}} e RG nº {{rg}}, residente no endereço {{endereco}}, declaro, sob as penas da lei, que não respondo a inquéritos policiais nem a processos criminais, e estou ciente de que, em caso de falsidade ideológica, ficarei sujeito às sanções prescritas no Código Penal (Art. 299) e às demais cominações legais aplicáveis.\n\nPor ser verdade, firmo a presente.',
        empresa_id: usuario.empresaId
      },
      {
        titulo: 'DECLARAÇÃO DE SEGURANÇA DO ACERVO (DSA)',
        texto: 'Eu, {{nome}}, nascido(a) em {{data_nascimento}}, residente no endereço {{endereco}}, portador do CPF nº {{cpf}} e RG nº {{rg}}, DECLARO, para fim de Concessão, Revalidação ou Apostilamento de Registro de Colecionador, Atirador Desportivo e Caçador (CAC) junto ao Comando do Exército e Polícia Federal, que o local de guarda do meu acervo de armas de fogo e munições possui cofre ou local seguro com trancas apropriadas para a devida custódia dos equipamentos, conforme as normas de segurança vigentes.\n\nPor ser a expressão da verdade, firmo a presente declaração.',
        empresa_id: usuario.empresaId
      },
      {
        titulo: 'DECLARAÇÃO DE RESIDÊNCIA E COMPROVAÇÃO DE ENDEREÇO',
        texto: 'Eu, {{nome}}, nascido(a) em {{data_nascimento}}, filho(a) de {{nome_pai}} e {{nome_mae}}, portador(a) do RG nº {{rg}} e inscrito(a) no CPF sob o nº {{cpf}}, DECLARO sob as penas da lei, em especial o Art. 299 do Código Penal, para fins de instrução e deferimento de processo perante os órgãos de fiscalização (Exército Brasileiro / Polícia Federal), que resido e sou domiciliado(a) no endereço:\n\n{{endereco}}\n\nDeclaro ainda que as informações aqui prestadas são a mais lídima expressão da verdade, anexando a este documento a cópia/foto do respectivo comprovante de residência atualizado para fins de auditoria e conferência.\n\nPor ser verdade, firmo a presente declaração.',
        empresa_id: usuario.empresaId
      },
      {
        titulo: 'ANEXO A - REQUERIMENTO PARA AUTORIZAÇÃO DE AQUISIÇÃO DE ARMA DE FOGO DE USO RESTRITO',
        texto: 'MODELO OFICIAL ESTRUTURADO — ANEXO A (Portaria Conjunta COLOG/C Ex e DPA/PF nº 01, de 29 de novembro de 2024). Este modelo gera o formulário oficial em tabela sem logotipo do escritório, preenchido automaticamente com os dados do cliente (Item 1 e Item 4) e os dados da(s) arma(s) informados manualmente no Item 2.',
        empresa_id: usuario.empresaId
      },
      {
        titulo: 'ANEXO M - REQUERIMENTO PARA TRANSFERÊNCIA SIGMA PARA SIGMA (CAC X CAC)',
        texto: 'MODELO OFICIAL ESTRUTURADO — ANEXO M (Requerimento para Transferência SIGMA para SIGMA — Colecionador, Atirador Desportivo, Caçador e Entidade de Tiro). Gera o formulário oficial em 2 páginas sem logotipo do escritório, puxando automaticamente os dados do Adquirente do perfil do cliente (com telefone e e-mail do despachante pré-preenchidos) e campos manuais para Alienante, Arma e Acervo de Destino.',
        empresa_id: usuario.empresaId
      },
      {
        titulo: 'PROCURAÇÃO',
        texto: 'Eu, {{nome}}, portador(a) do RG nº {{rg}} e do CPF nº {{cpf}}, nascido(a) na data de {{data_nascimento}}, residente no endereço {{endereco}}, filho(a) de {{nome_pai}} e {{nome_mae}}, E-mail {{email}}.\n\nVem através do presente instrumento particular, nomear e constituir como seu procurador o senhor {{procurador_nome}}, CPF {{procurador_cpf}}, RG {{procurador_rg}}, {{procurador_estado_civil}}, residente no endereço {{procurador_endereco}}, Profissão {{procurador_profissao}} (CNPJ/MEI: {{procurador_cnpj}}), e-mail {{procurador_email}}, contato {{procurador_contato}}, para representar-me junto ao EXÉRCITO BRASILEIRO – Diretoria de Fiscalização de Produtos Controlados – Comando da 11ª Região Militar SFPC e sua rede de fiscalização de Produtos Controlados, POLÍCIA FEDERAL, Polícia Civil, Fórum, Justiça Eleitoral e Órgãos públicos federais, estaduais e municipais em toda administração pública em geral em todo o Brasil, a fim de atender disposições legais contidas na legislação em vigor, conferindo ao dito procurador poderes especiais para, em nome do outorgante, requerer e encaminhar atestados de antecedentes criminais, certidões e documentos para obtenção ou revalidação de Certificado de Registro (CR), atualizações de atividades no Certificado de Registro, Progressão de nível, Certificado de Registro de Arma de Fogo (CRAF), autorizações, Certificado Internacional de Importação (CII), Desembaraço Alfandegário, Guias de Tráfego, Transferências de acervo, Mapas de Armas, atender ofícios, receber e atender intimações, acompanhar a fiscalização para vistoria técnica militar, requerer vistas de processo e assinar qualquer documento referente ao processo de material bélico, concessões, renovações nesse sentido em meu nome, e todos assuntos relacionados a produtos controlados, bem como retirar os mencionados documentos quando da expedição. Os procuradores não se responsabilizam pelo desfecho deste processo controlado neste ato, obrigando-se, contudo, a dar o melhor de seus esforços, no sentido de obter resultado favorável a este interessado.\n\nConforme qualificado acima descrito e comprovantes constatados no processo em anexo, representa a verdade.\nEm caso de configuração de delito pela mencionada confirmação, sujeito-me às penas previstas no Art. 299 do Código Penal (Falsidade Ideológica).',
        empresa_id: usuario.empresaId
      }
    ];

    if (data.length === 0) {
      const { data: insertedData, error: insertError } = await supabase
        .from('modelos_declaracao')
        .insert(modelosPadrao)
        .select('*');

      if (insertError) throw insertError;
      return (insertedData || []).map(row => ({
        id: row.id,
        titulo: row.titulo,
        texto: row.texto,
        empresaId: row.empresa_id,
        criadoEm: row.criado_em
      }));
    }

    // Se já existirem modelos, mas faltarem os modelos de endereço de 5 anos (Auto Declaração ou Terceiros), adiciona automaticamente
    const titulosExistentes = new Set(data.map(d => (d.titulo || '').trim().toUpperCase()));
    const modelosFaltando = modelosPadrao.filter(m => !titulosExistentes.has(m.titulo.trim().toUpperCase()));

    if (modelosFaltando.length > 0) {
      try {
        const { data: novosInseridos } = await supabase
          .from('modelos_declaracao')
          .insert(modelosFaltando)
          .select('*');

        if (novosInseridos && novosInseridos.length > 0) {
          data.push(...novosInseridos);
        }
      } catch (e) {
        console.warn('Aviso ao sincronizar modelos padrão complementares:', e);
      }
    }

    return data.map(row => ({
      id: row.id,
      titulo: row.titulo,
      texto: row.texto,
      empresaId: row.empresa_id,
      criadoEm: row.criado_em
    }));
  }, [usuario]);

  const salvarModeloDeclaracao = useCallback(async (dados: Partial<ModeloDeclaracao>) => {
    if (!usuario?.empresaId) throw new Error('Usuário não autenticado');
    
    const payload = {
      titulo: dados.titulo || '',
      texto: dados.texto || '',
      empresa_id: usuario.empresaId
    };

    if (dados.id) {
      const { error } = await supabase
        .from('modelos_declaracao')
        .update(payload)
        .eq('id', dados.id);
      if (error) throw error;
    } else {
      const { error } = await supabase
        .from('modelos_declaracao')
        .insert([payload]);
      if (error) throw error;
    }
  }, [usuario]);

  const deletarModeloDeclaracao = useCallback(async (id: string) => {
    const { error } = await supabase
      .from('modelos_declaracao')
      .delete()
      .eq('id', id);
    if (error) throw error;
  }, []);

  const garantirClienteCac = useCallback(async (): Promise<Cliente | null> => {
    if (!usuario?.empresaId || usuario?.tipoConta !== 'cac_individual') return null;

    try {
      // 1. Verifica se já existe cliente cadastrado no tenant do CAC
      const { data: existenteLocal, error: errLocal } = await supabase
        .from('clientes')
        .select('*')
        .eq('empresa_id', usuario.empresaId)
        .order('criado_em', { ascending: false })
        .limit(1);

      if (!errLocal && existenteLocal && existenteLocal.length > 0) {
        const clienteEncontrado = mapFromDB(existenteLocal[0]);
        setClientes([clienteEncontrado]);
        setCarregado(true);
        return clienteEncontrado;
      }

      // 2. Se não existe no tenant atual, buscar se já existe cadastro deste atirador
      // por CPF ou email em qualquer tabela (ex: cadastro prévio do Despachante ou Vínculo)
      let dadosOrigem: any = null;
      let clienteOrigemId: string | null = null;

      const { data: vinculo } = await supabase
        .from('vinculos_despachante_cac')
        .select('despachante_empresa_id, cac_cpf')
        .eq('cac_empresa_id', usuario.empresaId)
        .maybeSingle();

      const cpfLimpo = usuario.cpf ? usuario.cpf.replace(/\D/g, '') : (vinculo?.cac_cpf ? vinculo.cac_cpf.replace(/\D/g, '') : '');
      const cpfFormatado = cpfLimpo ? cpfLimpo.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : '';

      if (cpfLimpo) {
        const { data: clientePorCpf } = await supabase
          .from('clientes')
          .select('*')
          .or(`cpf.eq.${cpfLimpo},cpf.eq.${cpfFormatado}`)
          .order('atualizado_em', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (clientePorCpf) {
          dadosOrigem = clientePorCpf;
          clienteOrigemId = clientePorCpf.id;
        }
      }

      if (!dadosOrigem && usuario.email) {
        const { data: clientePorEmail } = await supabase
          .from('clientes')
          .select('*')
          .eq('email', usuario.email.trim().toLowerCase())
          .order('atualizado_em', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (clientePorEmail) {
          dadosOrigem = clientePorEmail;
          clienteOrigemId = clientePorEmail.id;
        }
      }

      // 3. Montar dados para inserção do perfil individual do CAC
      const novoClienteId = uuidv4();
      const nomeFinal = (
        dadosOrigem?.nome || 
        usuario.nome || 
        usuario.empresaNome?.replace(/^CAC\s*-\s*/i, '') || 
        usuario.email?.split('@')[0] || 
        'ATIRADOR CAC'
      ).toUpperCase();

      const dadosParaInserir = {
        id: novoClienteId,
        empresa_id: usuario.empresaId,
        nome: nomeFinal,
        cpf: dadosOrigem?.cpf || usuario.cpf || '',
        contato: dadosOrigem?.contato || usuario.contato || '',
        email: usuario.email || dadosOrigem?.email || '',
        senha_gov: dadosOrigem?.senha_gov || '',
        filiado_pro_tiro: !!dadosOrigem?.filiado_pro_tiro,
        clube_filiado: dadosOrigem?.clube_filiado || '',
        observacoes: dadosOrigem?.observacoes || 'PERFIL INDIVIDUAL CAC (Acervo Pessoal)',
        endereco: dadosOrigem?.endereco || '',
        numero_cr: dadosOrigem?.numero_cr || '',
        vencimento_cr: dadosOrigem?.vencimento_cr || null,
        numero_cr_ibama: dadosOrigem?.numero_cr_ibama || '',
        vencimento_cr_ibama: dadosOrigem?.vencimento_cr_ibama || null,
        cr_em_renovacao: !!dadosOrigem?.cr_em_renovacao,
        cr_ibama_em_renovacao: !!dadosOrigem?.cr_ibama_em_renovacao,
        foto_url: dadosOrigem?.foto_url || null,
        cr_url: dadosOrigem?.cr_url || null,
        cr_ibama_url: dadosOrigem?.cr_ibama_url || null,
        rg: dadosOrigem?.rg || '',
        data_nascimento: dadosOrigem?.data_nascimento || null,
        nome_pai: dadosOrigem?.nome_pai || '',
        nome_mae: dadosOrigem?.nome_mae || '',
        cr_tiro_desportivo: !!dadosOrigem?.cr_tiro_desportivo,
        cr_caca: !!dadosOrigem?.cr_caca,
        cr_colecionamento: !!dadosOrigem?.cr_colecionamento,
        atirador_nivel: dadosOrigem?.atirador_nivel || undefined,
        responsavel_id: dadosOrigem?.responsavel_id || null,
        ignorar_mensagens_alertas: !!dadosOrigem?.ignorar_mensagens_alertas,
      };

      const { data: inserido, error: insErr } = await supabase
        .from('clientes')
        .insert([dadosParaInserir])
        .select()
        .single();

      if (insErr) {
        console.error('Erro ao inserir cliente individual CAC:', insErr);
        throw insErr;
      }

      const clienteCriado = mapFromDB(inserido || dadosParaInserir);

      // 4. Se encontrou dados de origem em outro cliente (ex: despachante), clonar armas e GTs para a nova workspace
      if (clienteOrigemId) {
        try {
          const { data: armasOrigem } = await supabase
            .from('armas')
            .select('*')
            .eq('cliente_id', clienteOrigemId);

          if (armasOrigem && armasOrigem.length > 0) {
            for (const arma of armasOrigem) {
              const novaArmaId = uuidv4();
              const { error: erroArma } = await supabase
                .from('armas')
                .insert([{
                  id: novaArmaId,
                  cliente_id: novoClienteId,
                  tipo: arma.tipo || '',
                  modelo: arma.modelo,
                  calibre: arma.calibre,
                  fabricante: arma.fabricante,
                  numero_serie: arma.numero_serie,
                  numero_sigma: arma.numero_sigma,
                  acervo: arma.acervo,
                  vencimento_craf: arma.vencimento_craf || null,
                  craf_url: arma.craf_url || null,
                  craf_em_renovacao: !!arma.craf_em_renovacao,
                  empresa_id: usuario.empresaId,
                }]);

              if (!erroArma) {
                const { data: gtsOrigem } = await supabase
                  .from('guias_trafego')
                  .select('*')
                  .eq('arma_id', arma.id);

                if (gtsOrigem && gtsOrigem.length > 0) {
                  const gtsParaInserir = gtsOrigem.map(gt => ({
                    id: uuidv4(),
                    arma_id: novaArmaId,
                    tipo: gt.tipo,
                    vencimento: gt.vencimento,
                    destino: gt.destino,
                    arquivo_url: gt.arquivo_url || null,
                    empresa_id: usuario.empresaId,
                  }));
                  await supabase.from('guias_trafego').insert(gtsParaInserir);
                }
              }
            }
          }

          const { data: manejosOrigem } = await supabase
            .from('autorizacoes_manejo')
            .select('*')
            .eq('cliente_id', clienteOrigemId);

          if (manejosOrigem && manejosOrigem.length > 0) {
            const manejosParaInserir = manejosOrigem.map(m => ({
              id: uuidv4(),
              cliente_id: novoClienteId,
              numero_car: m.numero_car,
              nome_fazenda: m.nome_fazenda,
              nome_proprietario: m.nome_proprietario,
              cidade: m.cidade,
              vencimento: m.vencimento,
              status: m.status || 'Ativo',
              arquivo_url: m.arquivo_url || null,
              empresa_id: usuario.empresaId,
            }));
            await supabase.from('autorizacoes_manejo').insert(manejosParaInserir);
          }
        } catch (errClone) {
          console.warn('Aviso: Armas/documentos prévios não puderam ser clonados:', errClone);
        }
      }

      setClientes([clienteCriado]);
      setCarregado(true);
      return clienteCriado;
    } catch (e) {
      console.error('Erro em garantirClienteCac:', e);
      setCarregado(true);
      throw e;
    }
  }, [usuario]);

  useEffect(() => {
    if (usuario?.tipoConta === 'cac_individual' && usuario?.empresaId && carregado) {
      if (clientes.length === 0) {
        garantirClienteCac().catch(e => {
          console.error('Erro ao garantir cliente individual automático no efeito:', e);
        });
      }
    }
  }, [clientes.length, usuario?.tipoConta, usuario?.empresaId, carregado, garantirClienteCac]);

  return (
    <ClientesContext.Provider value={{
      clientes,
      carregado,
      carregarClientes,
      garantirClienteCac,
      criarCliente,
      atualizarCliente,
      deletarCliente,
      buscarCliente,
      buscarClientePorNomeExato,
      clubesRegistrados,
      modelosRegistrados: modelosTotais,
      calibresRegistrados: calibresTotais,
      fabricantesRegistrados: fabricantesTotais,
      catalogoArmas,
      obterTiposDeArma,
      obterFabricantesPorTipo,
      obterModelosPorTipoEFabricante,
      obterCalibreSugerido,
      obterCalibresCompativeis: obterCalibresCompativeisContext,
      obterDadosPorModelo: obterDadosPorModeloContext,
      aprenderItemArma,
      opcoesArmas,
      carregandoOpcoes,
      inicializarOpcoesArmasPadrao,
      criarOpcaoArma,
      atualizarOpcaoArma,
      classificarModelosAutomaticamente,
      deletarOpcaoArma,
      buscarArmas,
      salvarArma,
      deletarArma,
      buscarGts,
      salvarGt,
      deletarGt,
      buscarManejos,
      salvarManejo,
      deletarManejo,
      buscarCreditos,
      adicionarCredito,
      atualizarCredito,
      deletarCredito,
      buscarModelosDeclaracao,
      salvarModeloDeclaracao,
      deletarModeloDeclaracao
    }}>
      {children}
    </ClientesContext.Provider>
  );
}

export function useClientes(): ClientesContextType {
  const ctx = useContext(ClientesContext);
  if (!ctx) throw new Error('useClientes deve ser usado dentro de ClientesProvider');
  return ctx;
}
