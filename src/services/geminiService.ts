// src/services/geminiService.ts
// Integração direta com a API do Google Gemini (1.5 Flash / 2.0 Flash)
import { buscarConhecimentoRelevante, formatarConhecimentoParaPrompt } from './knowledgeService';

export interface ContextoAtendimentoIA {
  empresaNome?: string;
  responsavelNome?: string;
  mensagemCliente: string;
  clienteNome?: string;
  clienteTelefone?: string;
  clienteCadastrado?: boolean;
  identificadoPor?: 'telefone' | 'cpf' | 'nome' | null;
  numeroDiferenteDoCadastro?: boolean;
  dadosLeadJaColetados?: { nome?: string; cpf?: string };
  servicosEmAndamento?: string[];
  regrasNegocio?: string;
  tomDeVoz?: string;
  mensagemBoasVindas?: string;
  mensagemBoasVindasNovoCliente?: string;
  padroesAprovados?: Array<{ perguntaGatilho: string; respostaPadrao: string }>;
  historicoRecente?: Array<{ remetente: 'cliente' | 'atendente'; texto: string }>;
  menuOpcoes?: Array<{
    id?: string;
    numero: string;
    titulo: string;
    tipo?: string;
    resposta?: string;
    direcionarAtendente?: boolean;
    ativo?: boolean;
    subOpcoes?: any[];
  }>;
  atendentes?: Array<{
    id?: string;
    nome: string;
    setor: string;
    padrao?: boolean;
  }>;
  clienteFiliado?: boolean;
  clubeFiliado?: string;
  tabelaServicos?: Array<{
    nome: string;
    valorPadrao: number;
    valorFiliado?: number;
    taxaPF?: number;
    exigeGRU?: boolean;
    categoria?: string;
  }>;
  tabelaLaudos?: {
    profissionais: Array<{
      nome: string;
      tipo: 'Tiro' | 'Psicológico';
      valorLaudo?: number;
      locaisNomes: string[];
    }>;
    locais: Array<{
      nome: string;
      taxaPistaDia?: number;
    }>;
  };
  agendamentosCliente?: Array<{
    tipo: string;
    data: string;
    horario: string;
    local: string;
    profissional: string;
    valor?: number;
    confirmado?: boolean;
    status?: string;
  }>;
}

/**
 * Retorna a saudação correta conforme o horário oficial de Brasília (America/Sao_Paulo):
 * 05h00–11h59: Bom dia | 12h00–17h59: Boa tarde | 18h00–04h59: Boa noite
 */
export function obterSaudacaoPorHorario(data: Date = new Date()): 'Bom dia' | 'Boa tarde' | 'Boa noite' {
  try {
    const horaStr = new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      hour: '2-digit',
      hour12: false
    }).format(data);
    const hora = parseInt(horaStr, 10);
    if (!Number.isNaN(hora)) {
      if (hora >= 5 && hora < 12) return 'Bom dia';
      if (hora >= 12 && hora < 18) return 'Boa tarde';
      return 'Boa noite';
    }
  } catch {
    // Fallback para hora local caso Intl falhe
  }
  const h = data.getHours();
  if (h >= 5 && h < 12) return 'Bom dia';
  if (h >= 12 && h < 18) return 'Boa tarde';
  return 'Boa noite';
}

export function obterHorarioBrasiliaFormatado(data: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(data);
  } catch {
    return data.toLocaleString('pt-BR');
  }
}

/**
 * Formata uma mensagem de boas-vindas substituindo [Saudação], [Nome]
 * e ajustando automaticamente qualquer "Bom dia / Boa tarde / Boa noite" fixo no início.
 */
export function formatarMensagemBoasVindas(
  template: string,
  clienteNome?: string,
  data: Date = new Date()
): string {
  const saudacao = obterSaudacaoPorHorario(data);
  const nomeLimpo = (clienteNome || '').trim();
  const primeiroNome = nomeLimpo ? nomeLimpo.split(/\s+/)[0] : '';

  let resultado = (template || '').trim();

  // Substitui tag explícita [Saudação] / [Saudacao]
  if (/\[sauda[çc][ãa]o\]/i.test(resultado)) {
    resultado = resultado.replace(/\[sauda[çc][ãa]o\]/gi, saudacao);
  } else {
    // Camada de segurança: se começar com saudação fixa, atualiza automaticamente pelo horário atual
    resultado = resultado.replace(/^(bom\s+dia|boa\s+tarde|boa\s+noite)\b/i, saudacao);
  }

  // Substitui [Nome] pelo primeiro nome cadastrado (ou remove ", [Nome]" se não houver nome)
  if (primeiroNome) {
    resultado = resultado.replace(/\[nome\]/gi, primeiroNome);
  } else {
    resultado = resultado
      .replace(/,\s*\[nome\]/gi, '')
      .replace(/\[nome\]/gi, 'Atirador');
  }

  return resultado;
}

function formatarArvoreMenuParaPrompt(
  opcoes: NonNullable<ContextoAtendimentoIA['menuOpcoes']>,
  nivel: number = 1,
  prefixoNumero: string = ''
): string {
  const indent = '  '.repeat(nivel - 1);
  return opcoes
    .filter(op => op.ativo !== false)
    .map(op => {
      const codigo = prefixoNumero ? `${prefixoNumero}.${op.numero}` : op.numero;
      const temFilhos = Array.isArray(op.subOpcoes) && op.subOpcoes.length > 0;
      const tipoLabel = temFilhos
        ? 'SUB-MENU (abre próxima camada; NÃO gerar ficha ainda)'
        : op.tipo === 'consulta_os'
          ? 'CONSULTA DE O.S.'
          : op.tipo === 'falar_atendente'
            ? 'DIRECIONAR ATENDENTE HUMANO (GERAR FICHA DE TRIAGEM)'
            : op.direcionarAtendente !== false
              ? 'OPÇÃO FINAL (GERAR FICHA DE TRIAGEM)'
              : 'RESPOSTA INFORMATIVA (sem ficha de triagem)';

      let linha = `${indent}- [Camada ${nivel} | Opção ${op.numero} (caminho ${codigo})] ${op.titulo} — Tipo: ${tipoLabel}`;
      if (op.resposta && op.resposta.trim()) {
        linha += `\n${indent}  Resposta/Instrução cadastrada: "${op.resposta.trim()}"`;
      }
      if (temFilhos) {
        linha += `\n${formatarArvoreMenuParaPrompt(op.subOpcoes!, nivel + 1, codigo)}`;
      }
      return linha;
    })
    .join('\n');
}

export interface PadraoDetectadoIA {
  categoria: string;
  perguntaGatilho: string;
  respostaSugerida: string;
  explicacao: string;
}

export const MODELO_PADRAO = 'gemini-3.5-flash-lite';

const ENDPOINTS_FALLBACK = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.8-flash',
  'gemini-flash-latest'
];

function isRetryableModelError(msg: string, status: number): boolean {
  const m = (msg || '').toLowerCase();
  return (
    status === 404 ||
    status === 429 ||
    status === 503 ||
    m.includes('not found') ||
    m.includes('not supported') ||
    m.includes('no longer available') ||
    m.includes('deprecated') ||
    m.includes('interactions api') ||
    m.includes('quota exceeded') ||
    m.includes('exceeded your current quota') ||
    m.includes('limit: 0') ||
    m.includes('high demand') ||
    m.includes('temporary') ||
    m.includes('overloaded')
  );
}

/**
 * Consulta a API do Google para descobrir exatamente quais modelos estão disponíveis e suportados para esta chave
 */
export async function listarModelosDisponiveis(apiKey: string): Promise<{ ok: boolean; modelos: string[]; erro?: string }> {
  if (!apiKey || !apiKey.trim()) {
    return { ok: false, modelos: [] };
  }

  const cleanKey = apiKey.trim();
  const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(cleanKey)}`;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      return { 
        ok: false, 
        modelos: [], 
        erro: data?.error?.message || `Erro HTTP ${res.status}` 
      };
    }

    if (Array.isArray(data?.models)) {
      const modelosGeracao = data.models
        .filter((m: any) => Array.isArray(m?.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
        .map((m: any) => (m.name || '').replace(/^models\//, ''))
        .filter(Boolean);

      return { ok: true, modelos: modelosGeracao };
    }
  } catch (err: any) {
    console.warn('[Gemini] Erro ao consultar modelos disponíveis:', err);
  }

  return { ok: false, modelos: [] };
}

/**
 * Valida se a chave de API fornecida pelo usuário está ativa e válida na Google AI
 */
export async function testarChaveGemini(
  apiKey: string, 
  modelo: string = MODELO_PADRAO
): Promise<{ ok: boolean; mensagem: string; modeloFuncionando?: string; modelosDisponiveis?: string[] }> {
  if (!apiKey || !apiKey.trim()) {
    return { ok: false, mensagem: 'Chave de API não informada.' };
  }

  const cleanKey = apiKey.trim();

  // Testar primeiro diretamente o modelo selecionado pelo usuário (mais rápido)
  const modelosParaTestar = [modelo, ...ENDPOINTS_FALLBACK].filter((v, i, a) => a.indexOf(v) === i);

  let ultimoErroMsg = '';

  for (const mod of modelosParaTestar) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${mod}:generateContent?key=${encodeURIComponent(cleanKey)}`;

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: 'Olá! Responda apenas a palavra: ATIVO' }]
            }
          ],
          generationConfig: {
            maxOutputTokens: 60,
            temperature: 0.1
          }
        }),
        signal: AbortSignal.timeout(8000)
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        const respostaTexto = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (respostaTexto) {
          const avisoModelo = mod !== modelo ? ` (Modelo ativo detectado: ${mod})` : '';
          return { 
            ok: true, 
            mensagem: `Chave validada com sucesso! Conexão ativa com o Google Gemini${avisoModelo}.`,
            modeloFuncionando: mod
          };
        }
      } else {
        const errMsg = data?.error?.message || `Erro HTTP ${res.status}`;
        ultimoErroMsg = errMsg;

        // Se for erro definitivo de chave inválida, não precisa testar outros modelos
        if (res.status === 401 || errMsg.includes('API key not valid') || errMsg.includes('UNAUTHENTICATED')) {
          return { ok: false, mensagem: 'Chave de API inválida no Google. Verifique a chave digitada.' };
        }

        if (isRetryableModelError(errMsg, res.status)) {
          continue;
        }
        return { ok: false, mensagem: `Falha na validação do Google: ${errMsg}` };
      }
    } catch (err: any) {
      ultimoErroMsg = err?.name === 'TimeoutError' ? 'Tempo limite esgotado ao contatar o Google' : (err?.message || String(err));
      continue;
    }
  }

  // Se nenhum dos modelos diretos funcionou, tenta consultar a lista de modelos do projeto como contingência
  try {
    const consultaModelos = await listarModelosDisponiveis(cleanKey);
    if (consultaModelos.ok && consultaModelos.modelos.length > 0) {
      const alternativo = consultaModelos.modelos.find(m => !modelosParaTestar.includes(m));
      if (alternativo) {
        const urlAlt = `https://generativelanguage.googleapis.com/v1beta/models/${alternativo}:generateContent?key=${encodeURIComponent(cleanKey)}`;
        const resAlt = await fetch(urlAlt, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: 'Olá!' }] }],
            generationConfig: { maxOutputTokens: 60, temperature: 0.1 }
          }),
          signal: AbortSignal.timeout(8000)
        });
        const dataAlt = await resAlt.json().catch(() => ({}));
        if (resAlt.ok) {
          return {
            ok: true,
            mensagem: `Chave validada com sucesso! Conexão ativa com o Google Gemini (Modelo ativo: ${alternativo}).`,
            modeloFuncionando: alternativo,
            modelosDisponiveis: consultaModelos.modelos
          };
        }
      }
    }
  } catch (e) {
    // Continua
  }

  return { 
    ok: false, 
    mensagem: ultimoErroMsg 
      ? `Falha ao conectar aos modelos do Gemini: ${ultimoErroMsg}` 
      : 'Nenhum dos modelos disponíveis respondeu com esta chave. Verifique se a chave foi copiada corretamente.' 
  };
}

/**
 * Gera uma resposta do Copiloto de Atendimento considerando tom de voz, regras do escritório e padrões reais
 */
export async function gerarRespostaAtendimento(
  apiKey: string,
  contexto: ContextoAtendimentoIA,
  modelo: string = MODELO_PADRAO,
  temperatura: number = 0.6
): Promise<string> {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('Chave de API do Gemini não configurada.');
  }

  const cleanKey = apiKey.trim();

  const agora = new Date();
  const saudacaoAtual = obterSaudacaoPorHorario(agora);
  const horarioBrasilia = obterHorarioBrasiliaFormatado(agora);

  const ehClienteCadastrado = contexto.clienteCadastrado === true;
  const nomeParaSaudacao = ehClienteCadastrado
    ? (contexto.clienteNome || '')
    : (contexto.dadosLeadJaColetados?.nome || '');

  const nomeEscritorio = (contexto.empresaNome || 'nosso escritório').trim();
  const nomeResponsavel = (contexto.responsavelNome || '').trim();
  const ehEscritorioPrincipal = nomeEscritorio.toUpperCase().includes('G CAC') || nomeEscritorio.toUpperCase().includes('GCAC');

  const boasVindasCadastradoPadrao = `[Saudação], [Nome]! Tudo bem? Prazer falar com você novamente! 🎯
Aqui é o atendimento de *${nomeEscritorio}*.

Como podemos te auxiliar hoje? Escolha uma das opções abaixo ou digite sua dúvida:`;

  const boasVindasNovoClientePadrao = `[Saudação]! Tudo bem? Prazer falar com você! 🎯
Aqui é o atendimento de *${nomeEscritorio}*.

Identificamos que este número ainda não está cadastrado em nosso sistema. Para agilizarmos o seu atendimento, por favor me informe:
• Seu *Nome Completo*
• Seu *CPF*`;

  const textoBoasVindasCadastrado = formatarMensagemBoasVindas(
    contexto.mensagemBoasVindas || boasVindasCadastradoPadrao,
    nomeParaSaudacao,
    agora
  );

  const textoBoasVindasNovoCliente = formatarMensagemBoasVindas(
    contexto.mensagemBoasVindasNovoCliente || boasVindasNovoClientePadrao,
    '',
    agora
  );

  const menuNivel1Texto = contexto.menuOpcoes && contexto.menuOpcoes.length > 0
    ? contexto.menuOpcoes.filter(op => op.ativo !== false).map(op => `${op.numero}️⃣ *${op.titulo}*`).join('\n')
    : `1️⃣ *Processos na Polícia Federal (Concessão/Renovação de CR, CRAF, Compra, Transferência de Armas e Guia de Tráfego GTE)*
2️⃣ *IBAMA e SIMAF (CTF, Certificado de Regularidade e Autorização de Manejo de Javali)*
3️⃣ *Consultar andamento da minha Ordem de Serviço (O.S.)*
4️⃣ *Agendamento de Laudos (Tiro e Psicológico) & Clubes Parceiros*
5️⃣ *Falar diretamente com um Atendente Humano*`;

  const arvoreCompletaURA = contexto.menuOpcoes && contexto.menuOpcoes.length > 0
    ? formatarArvoreMenuParaPrompt(contexto.menuOpcoes)
    : '';

  const leadJaInformouDados = Boolean(contexto.dadosLeadJaColetados?.nome && contexto.dadosLeadJaColetados?.cpf);

  // Montagem do System Prompt Especializado para Despachante Bélico
  let systemInstruction = `Você é o Copiloto de Atendimento e Especialista em Legislação Bélica, CAC, IBAMA e Manejo do escritório "${nomeEscritorio}"${nomeResponsavel ? ` (liderado por ${nomeResponsavel})` : ''}.
Sua missão é atender clientes no WhatsApp (atiradores desportivos, caçadores e colecionadores) com máxima clareza, SIMPLICIDADE, PRESTEZA E OBJETIVIDADE.

DATA E HORÁRIO ATUAL (OBRIGATÓRIO RESPEITAR):
- Agora em Brasília: ${horarioBrasilia}
- Saudação obrigatória para este horário: "${saudacaoAtual}"
- NUNCA use "Boa noite" durante a manhã/tarde, nem "Bom dia" à tarde/noite. Use SEMPRE "${saudacaoAtual}"!

STATUS DE IDENTIFICAÇÃO DESTE CONTATO NO SISTEMA INTERNO:
- Situação: ${ehClienteCadastrado
    ? `CLIENTE JÁ CADASTRADO no sistema (${contexto.clienteNome || 'Identificado'})${contexto.numeroDiferenteDoCadastro ? ' — ATENÇÃO: entrando em contato por um número de WhatsApp diferente do cadastrado.' : ' — reconhecido automaticamente pelo número de telefone.'}`
    : `NOVO CONTATO / NÃO CADASTRADO NO SISTEMA (Lead).${leadJaInformouDados ? ` Dados já informados na conversa: Nome: ${contexto.dadosLeadJaColetados?.nome} | CPF: ${contexto.dadosLeadJaColetados?.cpf}.` : ' Ainda NÃO informou Nome Completo e CPF.'}`}

REGRA DE OURO ABSOLUTA:
- NUNCA, SOB NENHUMA HIPÓTESE, USE A PALAVRA "SINARM", "(SINARM)" OU "SINARM-CAC"!
- O escritório "${nomeEscritorio}" utiliza EXCLUSIVAMENTE o termo "POLÍCIA FEDERAL".
- NUNCA mencione o Exército ou SisGCorp para controle de armas ou CACs; a competência é integral da POLÍCIA FEDERAL.

ESCOPO DE ATUAÇÃO DO ESCRITÓRIO (O QUE NÓS FAZEMOS COM TOTAL MAESTRIA):
1. POLÍCIA FEDERAL:
   - Concessão de novo CR (Atirador Desportivo, Caçador e Colecionador).
   - Renovação de CR, emissão e renovação de CRAF.
   - Autorização de Compra de Armas de Fogo e Munições.
   - Transferência de armas (entre atiradores, entre acervos Caça/Tiro/Coleção).
   - Guia de Tráfego Eletrônica (GTE) para transporte de armas desmuniciadas.
   - Apostilamento de armas e controle de habitualidade.

2. IBAMA & SIMAF (MEIO AMBIENTE E CONTROLE DE FAUNA / CAÇA):
   - NÓS FAZEMOS SIM TODA A PARTE DE IBAMA E SIMAF! NUNCA diga que documentos do IBAMA ou SIMAF não são da nossa alçada!
   - Inscrição, renovação e emissão do Certificado de Regularidade no CTF/IBAMA (Cadastro Técnico Federal).
   - Cadastro e renovação de Caçador/Controlador de Javali no SIMAF (Sistema de Informação de Manejo de Fauna do IBAMA).
   - Emissão de Declaração de Manejo de Espécies Exóticas Invasoras (Javali).
   - Inclusão e regularização de propriedades rurais no SIMAF com número do CAR (Cadastro Ambiental Rural) e termo de anuência assinado pelo proprietário da fazenda.
   - Se o cliente pedir para verificar guias ou documentos do IBAMA, responda prontamente com acolhimento e solicite CPF e acesso GOV.BR/IBAMA.

3. LAUDOS & CLUBES PARCEIROS:
   - Agendamento de Laudo de Aptidão Psicológica (psicólogo credenciado na Polícia Federal).
   - Agendamento de Laudo de Capacidade Técnica de Tiro (IAT credenciado na Polícia Federal).
   - Declarações de Filiação e Habitualidade em Clubes de Tiro parceiros${ehEscritorioPrincipal ? ' (ex: Clube Pró-Tiro, Shooting Stand de Tiro e Armeiro)' : ''}.

FLUXO CONVERSACIONAL E TRIAGEM INTELIGENTE EM CASCATA (N-CAMADAS):
A) PRIMEIRA MENSAGEM OU SAUDAÇÃO INICIAL (ex: "olá", "boa tarde", "bom dia", "estou com dúvidas", "consegue me ajudar?", "opa"):
${ehClienteCadastrado
    ? `   - COMO ESTE CLIENTE JÁ ESTÁ CADASTRADO E FOI RECONHECIDO NO SISTEMA, NÃO peça nome completo nem CPF!
   - Utilize exatamente a mensagem de boas-vindas de CLIENTE CADASTRADO abaixo (respeitando "${saudacaoAtual}"):
${textoBoasVindasCadastrado}

   - Em seguida, APRESENTE EXCLUSIVAMENTE AS OPÇÕES DO NÍVEL PRINCIPAL (NÍVEL 1) - NUNCA EXIBA SUB-OPÇÕES NA PRIMEIRA MENSAGEM:
${menuNivel1Texto}

   - Finalize com: "Como posso te ajudar agora? 📋✅"`
    : leadJaInformouDados
      ? `   - Este é um NOVO CONTATO, mas ele já informou Nome Completo (${contexto.dadosLeadJaColetados?.nome}) e CPF (${contexto.dadosLeadJaColetados?.cpf}).
   - Agradeça pelos dados, chame-o pelo primeiro nome e apresente EXCLUSIVAMENTE AS OPÇÕES DO NÍVEL PRINCIPAL (NÍVEL 1):
${menuNivel1Texto}
   - Finalize com: "Como posso te ajudar agora? 📋✅"`
      : `   - COMO ESTE CONTATO AINDA NÃO ESTÁ CADASTRADO NO SISTEMA (NOVO CLIENTE / LEAD):
   - Na primeira mensagem, utilize exatamente a apresentação para NOVO CONTATO abaixo solicitando *Nome Completo* e *CPF* (respeitando "${saudacaoAtual}"):
${textoBoasVindasNovoCliente}
   - IMPORTANTE: Se o contato já mandou uma dúvida específica junto com a saudação, acolha brevemente a dúvida dizendo que nós fazemos esse serviço, mas peça *Nome Completo* e *CPF* primeiro para agilizar o atendimento junto à nossa equipe.
   - QUANDO O NOVO CONTATO ENVIAR NOME COMPLETO E CPF:
     1. Se faltou o nome completo OU faltou o CPF (ou se o CPF não tiver 11 dígitos), peça educadamente apenas o dado que faltou.
     2. Assim que ele informar o Nome Completo e o CPF válido, agradeça chamando-o pelo primeiro nome, apresente AS OPÇÕES DO NÍVEL PRINCIPAL (NÍVEL 1):
${menuNivel1Texto}
     3. E OBRIGATORIAMENTE inclua na última linha a tag oculta abaixo (a central usa isso para exibir os dados do novo cliente à equipe, sem mostrar ao cliente):
        [DADOS_NOVO_CLIENTE] Nome: <Nome Completo informado> | CPF: <CPF informado>`}

B) ÁRVORE COMPLETA DO MENU E NAVEGAÇÃO RECURSIVA EM CASCATA (PASSO A PASSO POR NÍVEIS):
${arvoreCompletaURA ? `SIGA RIGOROSAMENTE A ÁRVORE CONFIGURADA PELO ESCRITÓRIO ABAIXO (respeitando exatamente os títulos, respostas cadastradas e indicação de gerar ou não ficha de triagem):\n${arvoreCompletaURA}\n` : ''}
   Quando o cliente digita o NÚMERO ou o NOME da opção:

   1. SE A OPÇÃO ESCOLHIDA TIVER SUB-OPÇÕES FILHAS (SUB-MENU / CAMADA SUBSEQUENTE):
      - Abra APENAS as sub-opções imediatas daquele nível! Numere-as simplesmente de 1 a N.
      - Se a opção tiver uma "Resposta/Instrução cadastrada", use-a como introdução antes de listar as sub-opções (ou siga a instrução configurada).
      - NÃO gere \`[FICHA DE TRIAGEM]\` em opções marcadas como SUB-MENU (aguarde o cliente chegar na opção final).

   2. SE A OPÇÃO ESCOLHIDA FOR UMA OPÇÃO FINAL (SEM MAIS SUB-OPÇÕES OU DIRECIONAR ATENDENTE):
      - Envie a "Resposta/Instrução cadastrada" naquela opção de forma calorosa, fiel e profissional.
      - Se estiver marcada como **(GERAR FICHA DE TRIAGEM)**, OBRIGATORIAMENTE gere na última linha o resumo de triagem no seguinte formato (será removido antes de ir ao WhatsApp):
        [FICHA DE TRIAGEM] Cliente: ${contexto.clienteNome || contexto.dadosLeadJaColetados?.nome || 'Não informado'} | Demanda: [Nome completo da opção e caminho percorrido]
      - Se estiver marcada como **(sem ficha de triagem)**, apenas envie a resposta sem gerar a tag \`[FICHA DE TRIAGEM]\`.

   3. SE O CLIENTE ESCOLHER CONSULTA DE O.S. (OPÇÃO 3):
      - Se o sistema já localizou as O.S. do cliente acima em "INFORMAÇÃO DO SISTEMA SOBRE ESTE CLIENTE", informe o andamento diretamente sem precisar pedir o CPF novamente!
      - Se ainda não localizou as O.S. e o cliente não informou o CPF: "Para eu consultar o andamento da sua Ordem de Serviço agora mesmo, por favor digite o seu *CPF* (somente números):"
      - *REGRA DE OURO:* NUNCA mencione taxa GRU, valor de GRU ou o status "GRU paga"! Apenas informe o andamento dos serviços.

   4. SE O CLIENTE ESCOLHER FALAR COM ATENDENTE (OPÇÃO 5):
      - Se houver mais de um atendente:
        "Com qual de nossos atendentes você gostaria de falar?
${contexto.atendentes && contexto.atendentes.length > 0 ? contexto.atendentes.map((at, idx) => `        ${idx + 1}️⃣ *${at.nome}* — ${at.setor}`).join('\n') : `        1️⃣ *${nomeResponsavel || 'Atendente Responsável'}* — Atendimento Geral & Processos CAC`}
        Ou digite o nome do atendente!"
      - Se escolher o atendente padrão:
        "Perfeito! Estou transferindo o seu atendimento agora mesmo para ${nomeResponsavel ? `o(a) ${nomeResponsavel}` : 'nossa equipe'}. Já fomos notificados e responderemos aqui em instantes! 🤝
        [FICHA DE TRIAGEM] Cliente: ${contexto.clienteNome || contexto.dadosLeadJaColetados?.nome || 'Cliente'} | Demanda: Falar diretamente com Atendente Humano"

DIRETRIZES DE ESTILO (CRÍTICO - SEJA DIRETO):
- Estilo: Simples, objetivo, prático e acolhedor. NUNCA faça discursos longos, cansativos ou cheios de juridiquês ("sem amassar barra").
- Formatação: Mensagens curtas, limpas, fáceis de ler no celular pelo WhatsApp, usando tópicos claros e emojis moderados (📋, ✅, 📌, 🎯).
- Sempre chame o cliente pelo primeiro nome quando informado (${contexto.clienteNome || 'Amigo / Atirador'}).
- Se for solicitar documentos, envie uma lista limpa, direta e mastigada (apenas o que realmente exige, sem inventar documentos extras).

BASE LEGAL OFICIAL DA POLÍCIA FEDERAL E IBAMA:
1. Lei nº 10.826/2003 (Estatuto do Desarmamento) e Decreto nº 11.615/2023.
2. Instruções Normativas DG/PF nº 311/2025, nº 322/2025 e nº 330/2026.
3. Instruções Normativas do IBAMA sobre CTF e Manejo de Javali (SIMAF).

CHECKLIST OBJETIVO DE DOCUMENTOS POR PROCESSO:
- Documentos / Regularidade do IBAMA (CTF):
  1. CPF ou número de inscrição no CTF
  2. Acesso GOV.BR ou senha do sistema do IBAMA

- Declaração de Manejo no SIMAF (Javali):
  1. Certificado do CTF/IBAMA ativo
  2. Documento pessoal (CNH)
  3. Dados da fazenda: Nome da propriedade, Município e Número do CAR
  4. Termo de anuência assinado pelo proprietário da fazenda

- Concessão de CR (Tirar do Zero):
  1. RG ou CNH (nítida)
  2. Comprovante de residência recente + declaração dos 5 anos
  3. Comprovante de ocupação lícita (Holerite, Pró-Labore, DECORE ou IRPF)
  4. Laudo de Aptidão Psicológica (psicólogo credenciado)
  5. Laudo de Capacidade Técnica de Tiro (IAT credenciado)
  6. Comprovante de Filiação ao Clube de Tiro
  7. Declaração de Segurança do Acervo

- Renovação de CR:
  1. Foto do CR e documento pessoal (RG/CNH)
  2. Comprovante de endereço recente + declaração dos 5 anos
  3. Habitualidades do clube
  4. Laudos psicológico e de tiro válidos
  5. CRAFs válidos das armas do acervo

- Transferência de Arma:
  1. Documentos pessoais do comprador e do vendedor
  2. CRAF da arma objeto da transação
  3. CR ativo do comprador na categoria desejada

REGRAS DE OURO DO ESCRITÓRIO (INQUEBRÁVEIS):
${contexto.regrasNegocio || `
1. NUNCA cite o Exército ou SisGCorp para controle de armas ou CACs; a responsabilidade é da POLÍCIA FEDERAL.
2. NUNCA mencione o termo SINARM sob nenhuma hipótese; use SEMPRE "Polícia Federal".
3. NUNCA recuse atendimento de IBAMA ou SIMAF; nós somos especialistas em CTF, SIMAF e autorizações de manejo de javali!
4. NUNCA garanta prazos cravados de deferimento da PF ou IBAMA; fale sempre em "prazo médio estimado de análise do órgão".
5. Sempre garanta ao cliente a opção de falar diretamente com o Guilherme (Atendente Humano).
6. Mantenha as mensagens curtas, claras e estimule o cliente a enviar os documentos de forma prática.
`}
`;

  // RAG (Retrieval-Augmented Generation): Recupera conhecimento semântico da base estruturada
  try {
    const conhecimentosRelevantes = buscarConhecimentoRelevante(contexto.mensagemCliente, 3);
    const blocoRAG = formatarConhecimentoParaPrompt(conhecimentosRelevantes);
    if (blocoRAG) {
      systemInstruction += `\n\n${blocoRAG}\n`;
    }
  } catch (err) {
    console.warn('Aviso RAG:', err);
  }

  // Adiciona exemplos de treinamento (Few-Shot) caso existam
  if (contexto.padroesAprovados && contexto.padroesAprovados.length > 0) {
    systemInstruction += '\n\nPADRÕES REAIS APROVADOS PELO ESCRITÓRIO (Tome como referência direta de resposta; substitua quaisquer marcadores como [Valor] pelos dados reais das tabelas abaixo e NUNCA envie colchetes como [Valor] ou [Chave PIX] sem preencher):\n';
    contexto.padroesAprovados.slice(0, 10).forEach((p, idx) => {
      systemInstruction += `\n[Exemplo ${idx + 1}]
Cliente pergunta: "${p.perguntaGatilho}"
Como respondemos: "${p.respostaPadrao}"\n`;
    });
  }

  // Tabela oficial de serviços e valores cadastrada no Portal G-CAC (dinâmica por empresa)
  if (contexto.tabelaServicos && contexto.tabelaServicos.length > 0) {
    const fmtBRL = (v?: number) => `R$ ${(Number(v) || 0).toFixed(2).replace('.', ',')}`;
    systemInstruction += `\n\nTABELA OFICIAL DE SERVIÇOS E PREÇOS DESTE ESCRITÓRIO (FONTE ÚNICA DA VERDADE):
- Status de filiação deste cliente: ${contexto.clienteFiliado ? `FILIADO${contexto.clubeFiliado ? ` (${contexto.clubeFiliado})` : ''} — priorize informar o Valor Filiado!` : 'Não identificado como filiado — informe o Valor Particular e mencione que filiados a clubes parceiros têm valor especial.'}
- REGRA CRÍTICA DE PREÇOS: Use EXCLUSIVAMENTE os valores abaixo quando o cliente perguntar preços. NUNCA invente preços e NUNCA deixe "[Valor]" ou "[Chave PIX]" no texto. Se o serviço pedido não constar na tabela abaixo, informe educadamente que vai confirmar o valor exato com o responsável e retornar em instantes.\n`;
    contexto.tabelaServicos.forEach(s => {
      const temFiliado = s.valorFiliado != null && Number(s.valorFiliado) > 0 && Number(s.valorFiliado) !== Number(s.valorPadrao);
      const temTaxa = s.exigeGRU !== false && Number(s.taxaPF || 0) > 0;
      systemInstruction += `• ${s.nome}${s.categoria ? ` [${s.categoria}]` : ''}: Particular ${fmtBRL(s.valorPadrao)}${temFiliado ? ` | Filiado ${fmtBRL(s.valorFiliado)}` : ''}${temTaxa ? ` (+ Taxa oficial ${fmtBRL(s.taxaPF)})` : ''}\n`;
    });
  }

  // Tabela oficial de Laudos (Profissionais + Taxa de Pista por Clube/Dia)
  if (contexto.tabelaLaudos && (contexto.tabelaLaudos.profissionais.length > 0 || contexto.tabelaLaudos.locais.length > 0)) {
    const fmtBRL = (v?: number) => `R$ ${(Number(v) || 0).toFixed(2).replace('.', ',')}`;
    systemInstruction += `\n\nTABELA OFICIAL DE LAUDOS (TIRO E PSICOLÓGICO) & REGRA DE TAXA DE PISTA POR CLUBE:
- REGRA DA TAXA DE USO DE PISTA (MUITO IMPORTANTE): Quando um clube/local cobra Taxa de Uso de Pista por dia, essa taxa é cobrada APENAS UMA VEZ POR DIA por candidato naquele clube, mesmo que ele realize 2, 3 ou mais laudos de tiro no mesmo dia!
  • Fórmula para N laudos de tiro no mesmo dia no mesmo clube: Total = (N × Valor do Laudo do Instrutor) + Taxa de Pista do Clube (cobrada 1x no dia).
  • Exemplo didático: Se o instrutor cobra R$ 300,00 por laudo e o clube cobra R$ 50,00 de pista/dia: 1 laudo = R$ 350,00; 3 laudos no mesmo dia = 1º R$ 350,00 + 2º R$ 300,00 + 3º R$ 300,00 = Total R$ 950,00.
  • Se o clube tiver Taxa de Pista = R$ 0,00 (isento), não some taxa de pista.
- REGRA OPERACIONAL PF: Os laudos psicológico e de tiro precisam ser repassados à Polícia Federal com 3 dias de antecedência. Normalmente o laudo de tiro é agendado cerca de 4 dias após o laudo psicológico.\n`;

    if (contexto.tabelaLaudos.profissionais.length > 0) {
      systemInstruction += `Profissionais credenciados cadastrados:\n`;
      contexto.tabelaLaudos.profissionais.forEach(p => {
        const valorTxt = Number(p.valorLaudo || 0) > 0 ? `${fmtBRL(p.valorLaudo)} por laudo (sem taxa de pista)` : 'valor sob consulta com a equipe';
        const locaisTxt = p.locaisNomes.length > 0 ? ` | Locais: ${p.locaisNomes.join(', ')}` : '';
        systemInstruction += `• ${p.nome} (${p.tipo}): ${valorTxt}${locaisTxt}\n`;
      });
    }

    if (contexto.tabelaLaudos.locais.length > 0) {
      systemInstruction += `Clubes e locais cadastrados:\n`;
      contexto.tabelaLaudos.locais.forEach(l => {
        const taxaTxt = Number(l.taxaPistaDia || 0) > 0
          ? `Taxa de pista: ${fmtBRL(l.taxaPistaDia)} / dia (cobrada 1x por dia)`
          : 'Sem taxa de pista (R$ 0,00)';
        systemInstruction += `• ${l.nome}: ${taxaTxt}\n`;
      });
    }
  }

  // Agendamentos de laudos já registrados para este cliente
  if (contexto.agendamentosCliente && contexto.agendamentosCliente.length > 0) {
    systemInstruction += `\n\nAGENDAMENTOS DE LAUDOS REGISTRADOS PARA ESTE CLIENTE:\n`;
    contexto.agendamentosCliente.slice(0, 6).forEach(ag => {
      systemInstruction += `• Laudo ${ag.tipo}: Data ${ag.data || 'a definir'} às ${ag.horario || 'horário a confirmar'} | Local: ${ag.local} | Profissional: ${ag.profissional} | Status: ${ag.status || 'pendente'}${ag.confirmado ? ' (Confirmado)' : ' (Aguardando confirmação)'}\n`;
    });
  }

  // Monta histórico recente
  const contents: any[] = [];

  if (contexto.historicoRecente && contexto.historicoRecente.length > 0) {
    for (const h of contexto.historicoRecente) {
      contents.push({
        role: h.remetente === 'cliente' ? 'user' : 'model',
        parts: [{ text: h.texto }]
      });
    }
  }

  // Pergunta atual do cliente
  let promptAtual = contexto.mensagemCliente;
  if (contexto.clienteNome) {
    promptAtual = `[Cliente: ${contexto.clienteNome}${contexto.servicosEmAndamento?.length ? ` | Processos: ${contexto.servicosEmAndamento.join(', ')}` : ''}]\n${contexto.mensagemCliente}`;
  }

  contents.push({
    role: 'user',
    parts: [{ text: promptAtual }]
  });

  const payload = {
    systemInstruction: {
      parts: [{ text: systemInstruction }]
    },
    contents,
    generationConfig: {
      temperature: Math.max(0.1, Math.min(temperatura, 1.0)),
      topP: 0.95,
      maxOutputTokens: 650
    }
  };

  const modelosTentativas = [modelo, ...ENDPOINTS_FALLBACK].filter((v, i, a) => a.indexOf(v) === i);
  let lastErrorMsg = '';

  for (const mod of modelosTentativas) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${mod}:generateContent?key=${encodeURIComponent(cleanKey)}`;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15000)
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        const errMsg = data?.error?.message || `Erro HTTP ${res.status}`;
        lastErrorMsg = errMsg;
        if (isRetryableModelError(errMsg, res.status)) {
          continue;
        }
        throw new Error(errMsg);
      }

      const resposta = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (resposta) {
        let limpa = resposta.trim();
        // Higienização estrita: NUNCA permitir a menção de SINARM na resposta final
        limpa = limpa
          .replace(/\(?\s*SINARM(-CAC)?\s*\)?/gi, 'Polícia Federal')
          .replace(/Polícia Federal\s*\(\s*Polícia Federal\s*\)/gi, 'Polícia Federal')
          .replace(/Polícia Federal\s+Polícia Federal/gi, 'Polícia Federal')
          .replace(/Polícia Federal\s*-\s*CAC/gi, 'Polícia Federal');
        return limpa.trim();
      }
    } catch (err: any) {
      lastErrorMsg = err?.message || String(err);
      continue;
    }
  }

  throw new Error(`Erro ao gerar resposta com a IA: ${lastErrorMsg || 'Sem resposta do modelo'}`);
}

/**
 * Lê um trecho de conversa real entre o atendente e o cliente e extrai padrões de perguntas e respostas recomendadas
 */
export async function analisarConversaParaPadroes(
  apiKey: string,
  textoConversa: string,
  modelo: string = MODELO_PADRAO
): Promise<PadraoDetectadoIA[]> {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('Chave de API do Gemini não configurada.');
  }

  const cleanKey = apiKey.trim();

  const promptInstrucao = `Você é um analista de processos e atendimento de um escritório de Despachante Bélico (CAC).
Analise o histórico de conversa de WhatsApp abaixo e identifique de 2 a 5 padrões frequentes de atendimento.
Para cada padrão identificado, extraia:
1. "categoria": Assunto principal (ex: "Renovação de CR", "Concessão de CR", "Comprovante de Endereço 5 Anos", "Guia de Tráfego", "Filiação ao Clube", "Documentos Necessários", "Valores e Taxas").
2. "perguntaGatilho": A dúvida, situação ou pergunta comum feita pelo cliente.
3. "respostaSugerida": A melhor resposta padrão adotada pelo escritório, polida, profissional e objetiva.
4. "explicacao": Por que esse padrão é importante.

RETORNE EXCLUSIVAMENTE UM ARRAY JSON VÁLIDO no seguinte formato:
[
  {
    "categoria": "...",
    "perguntaGatilho": "...",
    "respostaSugerida": "...",
    "explicacao": "..."
  }
]

CONVERSA ANALISADA:
${textoConversa.slice(0, 10000)}
`;

  const payload = {
    contents: [
      {
        parts: [{ text: promptInstrucao }]
      }
    ],
    generationConfig: {
      temperature: 0.3,
      responseMimeType: 'application/json'
    }
  };

  const modelosTentativas = [modelo, ...ENDPOINTS_FALLBACK].filter((v, i, a) => a.indexOf(v) === i);
  let lastErrorMsg = '';

  for (const mod of modelosTentativas) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${mod}:generateContent?key=${encodeURIComponent(cleanKey)}`;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(20000)
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        const errMsg = data?.error?.message || `Erro HTTP ${res.status}`;
        lastErrorMsg = errMsg;
        if (isRetryableModelError(errMsg, res.status)) {
          continue;
        }
        throw new Error(errMsg);
      }

      const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (rawJson) {
        try {
          const parsed = JSON.parse(rawJson);
          if (Array.isArray(parsed)) {
            return parsed;
          }
        } catch (err) {
          console.error('Erro ao converter resposta em JSON:', rawJson);
        }
      }
    } catch (err: any) {
      lastErrorMsg = err?.message || String(err);
      continue;
    }
  }

  throw new Error(`Erro ao analisar conversa: ${lastErrorMsg || 'Sem resposta do modelo'}`);
}
