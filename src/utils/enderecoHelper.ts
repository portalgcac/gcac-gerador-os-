export interface EnderecoViaCep {
  cep: string;
  logradouro: string;
  complemento: string;
  bairro: string;
  localidade: string; // cidade
  uf: string;         // sigla do estado
  ibge?: string;
  gia?: string;
  ddd?: string;
  siafi?: string;
  erro?: boolean;
}

export interface DadosEndereco {
  cep?: string;
  logradouro?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  cidade?: string;
  estado?: string;
}

export interface JurisdicaoJudicial {
  uf: string;
  estadoNome: string;
  trf: {
    regiao: string;
    nome: string;
    secaoJudiciaria: string;
    termoBusca: string;
    url: string;
  };
  tj: {
    sigla: string;
    nome: string;
    url: string;
  };
  pc: {
    sigla: string;
    nome: string;
    url: string;
  };
}

export const ESTADOS_BRASIL: Array<{ sigla: string; nome: string }> = [
  { sigla: 'AC', nome: 'Acre' },
  { sigla: 'AL', nome: 'Alagoas' },
  { sigla: 'AP', nome: 'Amapá' },
  { sigla: 'AM', nome: 'Amazonas' },
  { sigla: 'BA', nome: 'Bahia' },
  { sigla: 'CE', nome: 'Ceará' },
  { sigla: 'DF', nome: 'Distrito Federal' },
  { sigla: 'ES', nome: 'Espírito Santo' },
  { sigla: 'GO', nome: 'Goiás' },
  { sigla: 'MA', nome: 'Maranhão' },
  { sigla: 'MT', nome: 'Mato Grosso' },
  { sigla: 'MS', nome: 'Mato Grosso do Sul' },
  { sigla: 'MG', nome: 'Minas Gerais' },
  { sigla: 'PA', nome: 'Pará' },
  { sigla: 'PB', nome: 'Paraíba' },
  { sigla: 'PR', nome: 'Paraná' },
  { sigla: 'PE', nome: 'Pernambuco' },
  { sigla: 'PI', nome: 'Piauí' },
  { sigla: 'RJ', nome: 'Rio de Janeiro' },
  { sigla: 'RN', nome: 'Rio Grande do Norte' },
  { sigla: 'RS', nome: 'Rio Grande do Sul' },
  { sigla: 'RO', nome: 'Rondônia' },
  { sigla: 'RR', nome: 'Roraima' },
  { sigla: 'SC', nome: 'Santa Catarina' },
  { sigla: 'SP', nome: 'São Paulo' },
  { sigla: 'SE', nome: 'Sergipe' },
  { sigla: 'TO', nome: 'Tocantins' },
];

/**
 * Consulta CEP na API pública ViaCEP
 */
export async function buscarEnderecoPorCep(cep: string): Promise<EnderecoViaCep | null> {
  const clean = (cep || '').replace(/\D/g, '');
  if (clean.length !== 8) return null;

  try {
    const res = await fetch(`https://viacep.com.br/ws/${clean}/json/`);
    if (!res.ok) return null;
    const data: EnderecoViaCep = await res.json();
    if (data.erro) return null;
    return data;
  } catch (err) {
    console.warn('Erro ao consultar ViaCEP:', err);
    return null;
  }
}

/**
 * Monta a string completa de endereço formatada de modo padronizado
 */
export function formatarEnderecoCompleto(dados: DadosEndereco): string {
  const partes: string[] = [];

  const logradouro = (dados.logradouro || '').trim();
  const numero = (dados.numero || '').trim();
  const complemento = (dados.complemento || '').trim();
  const bairro = (dados.bairro || '').trim();
  const cidade = (dados.cidade || '').trim();
  const estado = (dados.estado || '').trim().toUpperCase();
  const cep = (dados.cep || '').trim();

  let ruaNumero = logradouro;
  if (numero) {
    ruaNumero += `, Nº ${numero}`;
  }
  if (complemento) {
    ruaNumero += `, ${complemento}`;
  }

  if (ruaNumero) partes.push(ruaNumero);
  if (bairro) partes.push(bairro);

  if (cidade && estado) {
    partes.push(`${cidade}-${estado}`);
  } else if (cidade) {
    partes.push(cidade);
  } else if (estado) {
    partes.push(estado);
  }

  if (cep) {
    const cepFmt = cep.replace(/\D/g, '').replace(/(\d{5})(\d{3})/, '$1-$2');
    partes.push(`CEP: ${cepFmt}`);
  }

  return partes.join(' - ').toUpperCase();
}

/**
 * Analisa e extrai componentes de endereço a partir de uma string única
 */
export function extrairCamposEndereco(enderecoStr: string): DadosEndereco {
  if (!enderecoStr) {
    return {
      cep: '',
      logradouro: '',
      numero: '',
      complemento: '',
      bairro: '',
      cidade: '',
      estado: 'GO'
    };
  }

  const clean = enderecoStr.trim();
  let cep = '';
  let estado = 'GO';
  let cidade = '';
  let bairro = '';
  let logradouro = '';
  let numero = '';
  let complemento = '';

  // 1. Extrair CEP
  const matchCep = clean.match(/\b\d{5}-?\d{3}\b/);
  if (matchCep) {
    const rawCep = matchCep[0].replace(/\D/g, '');
    cep = rawCep.replace(/(\d{5})(\d{3})/, '$1-$2');
  }

  // 2. Extrair Estado (UF)
  for (const est of ESTADOS_BRASIL) {
    const sigla = est.sigla;
    const re = new RegExp(`[\\s\\-_/,]${sigla}(?:[\\s\\-_/,-]|$)`, 'i');
    if (re.test(clean) || clean.toUpperCase().endsWith(` ${sigla}`) || clean.toUpperCase().endsWith(`-${sigla}`)) {
      estado = sigla;
      break;
    }
  }

  // 3. Tenta quebrar por ' - ' ou ','
  const blocos = clean.split(/\s*[-–—]\s*/);
  if (blocos.length >= 2) {
    // Primeiro bloco normalmente é Rua + Número + Complemento
    const primeiroBloco = blocos[0];
    const matchNum = primeiroBloco.match(/(?:n[º°.]*|num|n)\s*(\d+[a-zA-Z]?|\d+)/i) || primeiroBloco.match(/,\s*(\d+[a-zA-Z]?)/);
    if (matchNum) {
      numero = matchNum[1];
      const idxNum = primeiroBloco.indexOf(matchNum[0]);
      logradouro = primeiroBloco.substring(0, idxNum).replace(/,\s*$/, '').trim();
      complemento = primeiroBloco.substring(idxNum + matchNum[0].length).replace(/^[\s,]+/, '').trim();
    } else {
      logradouro = primeiroBloco.trim();
    }

    // Se tiver mais blocos, busca bairro e cidade-uf
    for (let i = 1; i < blocos.length; i++) {
      const b = blocos[i].trim();
      if (/cep/i.test(b) || /^\d{5}-?\d{3}$/.test(b)) continue;

      if (b.includes(estado) || /^[A-Z\s]+-[A-Z]{2}$/i.test(b)) {
        cidade = b.replace(new RegExp(`[-–—/\\s]*${estado}`, 'i'), '').trim();
      } else if (!bairro && i === 1) {
        bairro = b;
      } else if (!cidade) {
        cidade = b;
      }
    }
  } else {
    // String sem separadores claros
    logradouro = clean.replace(/cep:?\s*\d{5}-?\d{3}/i, '').trim();
  }

  return {
    cep,
    logradouro: logradouro.toUpperCase(),
    numero: numero.toUpperCase(),
    complemento: complemento.toUpperCase(),
    bairro: bairro.toUpperCase(),
    cidade: cidade.toUpperCase(),
    estado: estado.toUpperCase()
  };
}

/**
 * Retorna as informações do Tribunal Federal (TRF1 a TRF6), TJ Estadual e Polícia Civil conforme a UF
 */
export function obterJurisdicaoPorUf(uf: string): JurisdicaoJudicial {
  const u = (uf || 'GO').toUpperCase().trim();
  const estInfo = ESTADOS_BRASIL.find(e => e.sigla === u) || { sigla: 'GO', nome: 'Goiás' };

  // Mapeamento TRF1
  // TRF1 cobre: AC, AM, AP, BA, DF, GO, MA, MT, PA, PI, RO, RR, TO
  const estadosTrf1: Record<string, { secao: string; busca: string }> = {
    'GO': { secao: 'SEÇÃO JUDICIÁRIA DO ESTADO DE GOIÁS', busca: 'GOIÁS' },
    'DF': { secao: 'SEÇÃO JUDICIÁRIA DO DISTRITO FEDERAL', busca: 'DISTRITO FEDERAL' },
    'BA': { secao: 'SEÇÃO JUDICIÁRIA DO ESTADO DA BAHIA', busca: 'BAHIA' },
    'MT': { secao: 'SEÇÃO JUDICIÁRIA DO ESTADO DE MATO GROSSO', busca: 'MATO GROSSO' },
    'TO': { secao: 'SEÇÃO JUDICIÁRIA DO ESTADO DO TOCANTINS', busca: 'TOCANTINS' },
    'MA': { secao: 'SEÇÃO JUDICIÁRIA DO ESTADO DO MARANHÃO', busca: 'MARANHÃO' },
    'PA': { secao: 'SEÇÃO JUDICIÁRIA DO ESTADO DO PARÁ', busca: 'PARÁ' },
    'PI': { secao: 'SEÇÃO JUDICIÁRIA DO ESTADO DO PIAUÍ', busca: 'PIAUÍ' },
    'AM': { secao: 'SEÇÃO JUDICIÁRIA DO ESTADO DO AMAZONAS', busca: 'AMAZONAS' },
    'RO': { secao: 'SEÇÃO JUDICIÁRIA DO ESTADO DE RONDÔNIA', busca: 'RONDÔNIA' },
    'AC': { secao: 'SEÇÃO JUDICIÁRIA DO ESTADO DO ACRE', busca: 'ACRE' },
    'AP': { secao: 'SEÇÃO JUDICIÁRIA DO ESTADO DO AMAPÁ', busca: 'AMAPÁ' },
    'RR': { secao: 'SEÇÃO JUDICIÁRIA DO ESTADO DE RORAIMA', busca: 'RORAIMA' },
  };

  let trfConfig: JurisdicaoJudicial['trf'];

  if (estadosTrf1[u]) {
    trfConfig = {
      regiao: 'TRF1',
      nome: 'Tribunal Regional Federal da 1ª Região',
      secaoJudiciaria: estadosTrf1[u].secao,
      termoBusca: estadosTrf1[u].busca,
      url: 'https://sistemas.trf1.jus.br/certidao/#/solicitacao'
    };
  } else if (['RJ', 'ES'].includes(u)) {
    trfConfig = {
      regiao: 'TRF2',
      nome: 'Tribunal Regional Federal da 2ª Região (RJ/ES)',
      secaoJudiciaria: u === 'RJ' ? 'Seção Judiciária do Rio de Janeiro' : 'Seção Judiciária do Espírito Santo',
      termoBusca: u === 'RJ' ? 'RIO DE JANEIRO' : 'ESPÍRITO SANTO',
      url: 'https://certidoes.trf2.jus.br/'
    };
  } else if (['SP', 'MS'].includes(u)) {
    trfConfig = {
      regiao: 'TRF3',
      nome: 'Tribunal Regional Federal da 3ª Região (SP/MS)',
      secaoJudiciaria: u === 'SP' ? 'Seção Judiciária de São Paulo' : 'Seção Judiciária de Mato Grosso do Sul',
      termoBusca: u === 'SP' ? 'SÃO PAULO' : 'MATO GROSSO DO SUL',
      url: 'https://web.trf3.jus.br/certidao-regional/Certidao/Solicitar'
    };
  } else if (['PR', 'RS', 'SC'].includes(u)) {
    trfConfig = {
      regiao: 'TRF4',
      nome: 'Tribunal Regional Federal da 4ª Região (Sul)',
      secaoJudiciaria: u === 'PR' ? 'Seção Judiciária do Paraná' : (u === 'RS' ? 'Seção Judiciária do Rio Grande do Sul' : 'Seção Judiciária de Santa Catarina'),
      termoBusca: u,
      url: 'https://certidoes.trf4.jus.br/trf4/processos/certidao/index.php'
    };
  } else if (['AL', 'CE', 'PB', 'PE', 'RN', 'SE'].includes(u)) {
    trfConfig = {
      regiao: 'TRF5',
      nome: 'Tribunal Regional Federal da 5ª Região (Nordeste)',
      secaoJudiciaria: `Seção Judiciária do Estado (${u})`,
      termoBusca: u,
      url: 'https://certidoes.trf5.jus.br/certidoes/'
    };
  } else if (u === 'MG') {
    trfConfig = {
      regiao: 'TRF6',
      nome: 'Tribunal Regional Federal da 6ª Região (Minas Gerais)',
      secaoJudiciaria: 'Seção Judiciária de Minas Gerais',
      termoBusca: 'MINAS GERAIS',
      url: 'https://portal.trf6.jus.br/servicos-judiciais/certidao-judicial/'
    };
  } else {
    trfConfig = {
      regiao: 'TRF1',
      nome: 'Tribunal Regional Federal da 1ª Região',
      secaoJudiciaria: 'SEÇÃO JUDICIÁRIA DO ESTADO DE GOIÁS',
      termoBusca: 'GOIÁS',
      url: 'https://sistemas.trf1.jus.br/certidao/#/solicitacao'
    };
  }

  // TJ Estadual
  const tjUrls: Record<string, string> = {
    'GO': 'https://projudi.tjgo.jus.br/CertidaoNegativaPositivaPublica?PaginaAtual=1&TipoArea=2&InteressePessoal=S',
    'DF': 'https://cnc.tjdft.jus.br/',
    'MG': 'https://rupe.tjmg.jus.br/rupe/justica/publico/certidoes/guiaAcompanhamentoCertidao.rupe',
    'SP': 'https://esaj.tjsp.jus.br/sco/abrirCadastro.do',
    'RJ': 'https://www.tjrj.jus.br/servicos/certidoes',
    'BA': 'https://www.tjba.jus.br/portal/certidao-judicial/',
    'MT': 'https://cidadao.tjmt.jus.br/certidaonegativa/',
    'MS': 'https://esaj.tjms.jus.br/sco/abrirCadastro.do',
    'PR': 'https://www.tjpr.jus.br/certidoes',
    'SC': 'https://certeproc1g.tjsc.jus.br/',
    'RS': 'https://www.tjrs.jus.br/novo/processos-e-servicos/servicos-processuais/emissao-de-certidoes/',
    'TO': 'https://certidoes.tjto.jus.br/',
    'PA': 'https://www.tjpa.jus.br/PortalExterno/servicos/certidoes.xhtml',
    'MA': 'https://jurisconsult.tjma.jus.br/#/certidao-solicitacao',
    'PI': 'https://www.tjpi.jus.br/certidoes/',
    'CE': 'https://sirece.tjce.jus.br/sirece-web/',
    'PE': 'https://www.tjpe.jus.br/antecedentes-criminais/',
    'PB': 'https://app.tjpb.jus.br/certidao/paginas/solicitarCertidao.jsf',
    'RN': 'https://certidoes.tjrn.jus.br/',
    'AL': 'https://www.tjal.jus.br/servicos/certidoes',
    'SE': 'https://www.tjse.jus.br/portal/consultas/certidoes',
    'RO': 'https://certidao.tjro.jus.br/',
    'AC': 'https://esaj.tjac.jus.br/sco/abrirCadastro.do',
    'AM': 'https://consultasaj.tjam.jus.br/sco/abrirCadastro.do',
    'AP': 'https://www.tjap.jus.br/portal/servicos/certidao-negativa.html',
    'RR': 'https://www.tjrr.jus.br/index.php/certidoes',
    'ES': 'https://sistemas.tjes.jus.br/certidaonegativa/',
  };

  // Polícia Civil
  const pcUrls: Record<string, string> = {
    'GO': 'https://www.go.gov.br/servicos-digitais/dgpc/obter-atestado-de-antecedentes-criminais/app-obter-antecedente-criminal;brasileiro=S',
    'DF': 'https://www.pcdf.df.gov.br/servicos/antecedentes-criminais',
    'MG': 'https://www.policiacivil.mg.gov.br/site/servico/antecedente-criminal',
    'SP': 'https://www.institutodeidentificacao.sp.gov.br/',
    'RJ': 'https://atestado.detran.rj.gov.br/',
    'PR': 'https://www.policiacivil.pr.gov.br/Servicos/Seguranca-Publica/Solicitar-Atestado-de-Antecedentes-Criminais-8V5g4zvr',
    'SC': 'https://sistemas.pc.sc.gov.br/atestado/',
    'RS': 'https://www.pc.rs.gov.br/emitir-certidao-de-antecedentes-policiais',
    'BA': 'https://www.ba.gov.br/servico/103/emitir-atestado-de-antecedentes-criminais',
  };

  return {
    uf: u,
    estadoNome: estInfo.nome,
    trf: trfConfig,
    tj: {
      sigla: `TJ${u}`,
      nome: `Tribunal de Justiça do Estado de ${estInfo.nome}`,
      url: tjUrls[u] || 'https://projudi.tjgo.jus.br/CertidaoNegativaPositivaPublica?PaginaAtual=1&TipoArea=2&InteressePessoal=S'
    },
    pc: {
      sigla: `PC${u}`,
      nome: `Polícia Civil / SSP - ${estInfo.nome}`,
      url: pcUrls[u] || 'https://www.go.gov.br/servicos-digitais/dgpc/obter-atestado-de-antecedentes-criminais/app-obter-antecedente-criminal;brasileiro=S'
    }
  };
}
