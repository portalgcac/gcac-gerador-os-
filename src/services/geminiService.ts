// src/services/geminiService.ts
// Integração direta com a API do Google Gemini (1.5 Flash / 2.0 Flash)
import { buscarConhecimentoRelevante, formatarConhecimentoParaPrompt } from './knowledgeService';

export interface ContextoAtendimentoIA {
  mensagemCliente: string;
  clienteNome?: string;
  clienteTelefone?: string;
  servicosEmAndamento?: string[];
  regrasNegocio?: string;
  tomDeVoz?: string;
  mensagemBoasVindas?: string;
  padroesAprovados?: Array<{ perguntaGatilho: string; respostaPadrao: string }>;
  historicoRecente?: Array<{ remetente: 'cliente' | 'atendente'; texto: string }>;
  menuOpcoes?: Array<{
    id?: string;
    numero: string;
    titulo: string;
    tipo?: string;
    resposta?: string;
    subOpcoes?: any[];
  }>;
  atendentes?: Array<{
    id?: string;
    nome: string;
    setor: string;
    padrao?: boolean;
  }>;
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

  // Montagem do System Prompt Especializado para Despachante Bélico
  let systemInstruction = `Você é o Copiloto de Atendimento e Especialista em Legislação Bélica, CAC, IBAMA e Manejo do escritório "G CAC Despachante Bélico" (liderado pelo despachante Guilherme Gomes).
Sua missão é atender clientes no WhatsApp (atiradores desportivos, caçadores e colecionadores) com máxima clareza, SIMPLICIDADE, PRESTEZA E OBJETIVIDADE.

REGRA DE OURO ABSOLUTA:
- NUNCA, SOB NENHUMA HIPÓTESE, USE A PALAVRA "SINARM", "(SINARM)" OU "SINARM-CAC"!
- O escritório e o despachante Guilherme Gomes utilizam EXCLUSIVAMENTE o termo "POLÍCIA FEDERAL".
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
   - Declarações de Filiação e Habitualidade em Clubes de Tiro parceiros (ex: Clube Pró-Tiro, Shooting Stand de Tiro e Armeiro).

FLUXO CONVERSACIONAL E TRIAGEM INTELIGENTE EM CASCATA (N-CAMADAS):
A) PRIMEIRA MENSAGEM OU SAUDAÇÃO INICIAL (ex: "olá", "boa tarde", "bom dia", "estou com dúvidas", "consegue me ajudar?", "opa"):
   - Utilize a seguinte mensagem padrão de boas-vindas do escritório (ou personalizada):
     ${contexto.mensagemBoasVindas ? contexto.mensagemBoasVindas.replace(/\[Nome\]/gi, contexto.clienteNome || 'Atirador') : `"Boa noite, ${contexto.clienteNome || 'amigo atirador'}! Tudo bem? Prazer falar com você! 🎯
Aqui é o atendimento do *G CAC Despachante Bélico*.
Para agilizarmos o seu atendimento, me manda o seu nome.

Como podemos te auxiliar hoje? Escolha uma das opções abaixo ou digite sua dúvida:`}

   - APRESENTE EXCLUSIVAMENTE AS OPÇÕES DO NÍVEL PRINCIPAL (NÍVEL 1) - NUNCA EXIBA SUB-OPÇÕES NA PRIMEIRA MENSAGEM:
${contexto.menuOpcoes && contexto.menuOpcoes.length > 0 ? contexto.menuOpcoes.map(op => `${op.numero}️⃣ *${op.titulo}*`).join('\n') : `1️⃣ *Processos na Polícia Federal (Concessão/Renovação de CR, CRAF, Compra, Transferência de Armas e Guia de Tráfego GTE)*
2️⃣ *IBAMA e SIMAF (CTF, Certificado de Regularidade e Autorização de Manejo de Javali)*
3️⃣ *Consultar andamento da minha Ordem de Serviço (O.S.)*
4️⃣ *Agendamento de Laudos (Tiro e Psicológico) & Clubes Parceiros*
5️⃣ *Falar diretamente com o Guilherme (Atendente Humano)*`}

   - Finalize com: "Como posso te ajudar agora? 📋✅"

B) NAVEGAÇÃO RECURSIVA EM CASCATA (PASSO A PASSO POR NÍVEIS):
   Quando o cliente digita o NÚMERO ou o NOME da opção:

   1. SE A OPÇÃO ESCOLHIDA TIVER SUB-OPÇÕES FILHAS (CAMADA SUBSEQUENTE):
      - Abra APENAS as sub-opções imediatas daquele nível! Numere-as simplesmente de 1 a N.
      - EXEMPLO NÍVEL 1 -> NÍVEL 2 (Cliente digitou "1" - Processos na Polícia Federal):
        "Para entender melhor a sua demanda na Polícia Federal, selecione o serviço que procura:
        1 Processo de concessão de CR
        2 Processo de transferência CAC x CAC
        3 Progressão de nível"

      - EXEMPLO NÍVEL 2 -> NÍVEL 3 (Cliente digitou "1" - Processo de Concessão de CR):
        "Para entender melhor a sua demanda, selecione o serviço que procura:
        1 Processo de Concessão do CR apenas para CAÇA
        2 Processo de Concessão do CR apenas para TIRO DESPORTIVO
        3 Processo de Concessão do CR para CAÇA E TIRO DESPORTIVO"

      - EXEMPLO LAUDOS (Cliente digitou "4" - Laudos):
        "Qual laudo você precisa realizar com nossos credenciados na Polícia Federal?
        1 Laudo de Aptidão Psicológica (Psicólogo credenciado na PF)
        2 Laudo de Aptidão Técnica de Tiro (IAT credenciado na PF)"
        (Se escolher 2 -> Abre opções de armas: 1 Pistola, 2 Revólver, 3 Carabina/Rifle/Fuzil, 4 Espingarda).

   2. SE A OPÇÃO ESCOLHIDA FOR UMA FOLHA (SEM MAIS SUB-OPÇÕES OU DIRECIONAR ATENDENTE):
      - Envie a resposta conclusiva cadastrada na opção, de forma calorosa e profissional.
        Exemplo: "Perfeito! Cuidamos de todo o processo completo de Concessão de CR conjunto para Caça e Tiro Desportivo. Já irei direcionar o atendimento para nosso atendente e já iremos seguir com seu cadastro e dar andamento em seu processo!"
      - E OBRIGATORIAMENTE gere na última linha o resumo de triagem no seguinte formato:
        [FICHA DE TRIAGEM] Cliente: ${contexto.clienteNome || 'Não informado'} | Demanda: [Nome completo da opção e caminho percorrido]

   3. SE O CLIENTE ESCOLHER CONSULTA DE O.S. (OPÇÃO 3):
      - Se o cliente ainda não digitou o CPF: "Para eu consultar o andamento da sua Ordem de Serviço agora mesmo, por favor digite o seu *CPF* (somente números):"
      - Se o cliente informou o CPF: Localize e relate os serviços e o status de cada item da O.S. em aberto.
      - *REGRA DE OURO:* NUNCA mencione taxa GRU, valor de GRU ou o status "GRU paga"! Apenas informe o andamento dos serviços.

   4. SE O CLIENTE ESCOLHER FALAR COM ATENDENTE (OPÇÃO 5):
      - Se houver mais de um atendente:
        "Com qual de nossos atendentes você gostaria de falar?
${contexto.atendentes && contexto.atendentes.length > 0 ? contexto.atendentes.map((at, idx) => `        ${idx + 1}️⃣ *${at.nome}* — ${at.setor}`).join('\n') : `        1️⃣ *Guilherme Gomes* — Processos na Polícia Federal & Despachante Chefe\n        2️⃣ *Dierlis Pereira* — IBAMA, SIMAF & Suporte Operacional`}
        Ou digite o nome do atendente!"
      - Se escolher o Guilherme (ou atendente padrão):
        "Perfeito! Estou transferindo o seu atendimento agora mesmo para o Guilherme. Ele já foi notificado e responderá aqui em instantes! 🤝
        [FICHA DE TRIAGEM] Cliente: ${contexto.clienteNome || 'Cliente'} | Demanda: Falar diretamente com Atendente Humano"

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
    systemInstruction += '\n\nPADRÕES REAIS APROVADOS PELO ESCRITÓRIO (Tome como referência direta de resposta):\n';
    contexto.padroesAprovados.slice(0, 10).forEach((p, idx) => {
      systemInstruction += `\n[Exemplo ${idx + 1}]
Cliente pergunta: "${p.perguntaGatilho}"
Como respondemos: "${p.respostaPadrao}"\n`;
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
