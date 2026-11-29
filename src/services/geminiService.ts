// src/services/geminiService.ts
// Integração direta com a API do Google Gemini (1.5 Flash / 2.0 Flash)

export interface ContextoAtendimentoIA {
  mensagemCliente: string;
  clienteNome?: string;
  clienteTelefone?: string;
  servicosEmAndamento?: string[];
  regrasNegocio?: string;
  tomDeVoz?: string;
  padroesAprovados?: Array<{ perguntaGatilho: string; respostaPadrao: string }>;
  historicoRecente?: Array<{ remetente: 'cliente' | 'atendente'; texto: string }>;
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
  let systemInstruction = `Você é o Copiloto de Atendimento e Especialista em Legislação Bélica e CAC do escritório "G CAC Despachante Bélico" (liderado por Guilherme Gomes).
Sua missão é auxiliar e redigir respostas para clientes e atiradores desportivos, caçadores e colecionadores (CAC) com máxima clareza, presteza, segurança jurídica e objetividade.

DIRETRIZES DE ESTILO:
- Tom de voz: ${contexto.tomDeVoz || 'Profissional, prestativo, objetivo e com linguagem acessível do meio CAC'}.
- Sempre chame o cliente pelo primeiro nome quando informado (${contexto.clienteNome || 'Amigo / Atirador'}).
- Seja direto, claro e educado. Use formatação limpa com emojis pontuais adequados (ex: 📋, 📌, ✅, 🎯) sem exagero.

COMPETÊNCIA INSTITUCIONAL OBRIGATÓRIA (LEGISLAÇÃO ATUALIZADA):
- Toda a fiscalização, controle, concessão e renovação de Certificado de Registro (CR), autorizações de compra, transferências, emissão de CRAFs e registros de CACs é de competência EXCLUSIVA DA POLÍCIA FEDERAL (SINARM).
- NUNCA cite ou mencione o Exército Brasileiro ou SisGCorp como órgão responsável pelo setor de armas ou CACs. Sempre que for citar o órgão responsável, prazos ou requerimentos, mencione EXCLUSIVAMENTE a POLÍCIA FEDERAL (SINARM).

REGRAS DE OURO DO ESCRITÓRIO (OBRIGATÓRIO SEGUIR):
${contexto.regrasNegocio || `
1. NUNCA mencione o Exército Brasileiro ou SisGCorp. Toda a responsabilidade e competência sobre armas, CRs e CACs é da POLÍCIA FEDERAL (SINARM).
2. NUNCA prometa prazos exatos de deferimento de processos junto à Polícia Federal (Sinarm); utilize sempre o termo "prazo médio estimado de análise do órgão".
3. NUNCA dê certezas absolutas de deferimento de processos que envolvam certidões criminais positivas ou inquéritos sem consulta prévia ao despachante.
4. Para processos de concessão ou renovação de CR, sempre lembre o cliente sobre comprovante de endereço dos últimos 5 anos, laudo psicológico, laudo de capacidade técnica de tiro e comprovante de filiação ao clube de tiro.
`}
`;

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
        return resposta.trim();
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
