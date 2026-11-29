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

export const MODELO_PADRAO = 'gemini-2.5-flash';

const ENDPOINTS_FALLBACK = [
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-1.5-flash',
  'gemini-3.8-flash'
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

  // 1. Consulta dinâmica: descobre quais modelos a chave realmente tem acesso
  const consultaModelos = await listarModelosDisponiveis(cleanKey);

  // Se o Google rejeitou a chave de cara com erro de autenticação (401/403)
  if (!consultaModelos.ok && consultaModelos.erro) {
    if (consultaModelos.erro.includes('API key not valid') || consultaModelos.erro.includes('UNAUTHENTICATED')) {
      return { 
        ok: false, 
        mensagem: 'Chave de API inválida no Google. Verifique se copiou a chave completa sem espaços.' 
      };
    }
  }

  let modelosParaTestar: string[] = [];

  if (consultaModelos.ok && consultaModelos.modelos.length > 0) {
    const reais = consultaModelos.modelos;
    // Se o modelo selecionado pelo usuário existe na lista real, prioriza ele
    if (reais.includes(modelo)) {
      modelosParaTestar.push(modelo);
    }
    // Ordena priorizando modelos Flash (mais rápidos e gratuitos)
    const ordenados = [...reais].sort((a, b) => {
      const aFlash = a.toLowerCase().includes('flash');
      const bFlash = b.toLowerCase().includes('flash');
      if (aFlash && !bFlash) return -1;
      if (!aFlash && bFlash) return 1;
      return b.localeCompare(a);
    });
    modelosParaTestar = [...modelosParaTestar, ...ordenados];
  } else {
    modelosParaTestar = [modelo, ...ENDPOINTS_FALLBACK];
  }

  modelosParaTestar = Array.from(new Set(modelosParaTestar));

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
            maxOutputTokens: 100,
            temperature: 0.1
          }
        }),
        signal: AbortSignal.timeout(8000)
      });

      let data = await res.json().catch(() => ({}));

      // Se o Google reportar alta demanda temporária (503 / high demand), aguarda 1.5s e faz 1 tentativa automática
      if (!res.ok && (res.status === 503 || (data?.error?.message || '').toLowerCase().includes('high demand'))) {
        await new Promise(r => setTimeout(r, 1500));
        const retryRes = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: 'Olá! Responda apenas a palavra: ATIVO' }] }],
            generationConfig: { maxOutputTokens: 100, temperature: 0.1 }
          }),
          signal: AbortSignal.timeout(8000)
        });
        if (retryRes.ok) {
          const retryData = await retryRes.json().catch(() => ({}));
          const txt = retryData?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          if (txt) {
            const avisoModelo = mod !== modelo ? ` (Modelo ativo: ${mod})` : '';
            return { 
              ok: true, 
              mensagem: `Chave validada com sucesso! Conexão ativa com o Google Gemini${avisoModelo}.`,
              modeloFuncionando: mod,
              modelosDisponiveis: consultaModelos.modelos
            };
          }
        }
      }

      if (res.ok) {
        const respostaTexto = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (respostaTexto) {
          const avisoModelo = mod !== modelo ? ` (Modelo ativo detectado: ${mod})` : '';
          return { 
            ok: true, 
            mensagem: `Chave validada com sucesso! Conexão ativa com o Google Gemini${avisoModelo}.`,
            modeloFuncionando: mod,
            modelosDisponiveis: consultaModelos.modelos
          };
        }
      } else {
        const errMsg = data?.error?.message || `Erro HTTP ${res.status}`;
        ultimoErroMsg = errMsg;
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

REGRAS DE OURO DO ESCRITÓRIO (OBRIGATÓRIO SEGUIR):
${contexto.regrasNegocio || `
1. NUNCA prometa prazos de deferimento de processos junto ao Exército (SisGCorp) ou Polícia Federal (Sinarm); utilize sempre o termo "prazo médio estimado de análise do órgão".
2. NUNCA dê certezas absolutas de deferimento de processos que envolvam certidões criminais positivas ou inquéritos sem consulta prévia ao despachante.
3. Para processos de renovação de CR, sempre lembre o cliente sobre comprovante de endereço dos últimos 5 anos e declarações de habitualidade.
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
