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

const MODELO_PADRAO = 'gemini-1.5-flash';

/**
 * Valida se a chave de API fornecida pelo usuário está ativa e válida na Google AI
 */
export async function testarChaveGemini(
  apiKey: string, 
  modelo: string = MODELO_PADRAO
): Promise<{ ok: boolean; mensagem: string; modeloFuncionando?: string }> {
  if (!apiKey || !apiKey.trim()) {
    return { ok: false, mensagem: 'Chave de API não informada.' };
  }

  const cleanKey = apiKey.trim();
  const modelosParaTestar = [modelo, 'gemini-1.5-flash', 'gemini-2.0-flash'].filter((v, i, a) => a.indexOf(v) === i);

  for (const mod of modelosParaTestar) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${mod}:generateContent?key=${cleanKey}`;

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-goog-api-key': cleanKey
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: 'Olá! Responda apenas a palavra: ATIVO' }]
            }
          ],
          generationConfig: {
            maxOutputTokens: 10,
            temperature: 0.1
          }
        })
      });

      const data = await res.json();

      if (res.ok) {
        const respostaTexto = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (respostaTexto) {
          const avisoModelo = mod !== modelo ? ` (Ajustado para ${mod}, pois o plano gratuito utiliza a linha Flash)` : '';
          return { 
            ok: true, 
            mensagem: `Chave validada com sucesso! Conexão ativa com o Google Gemini${avisoModelo}.`,
            modeloFuncionando: mod
          };
        }
      } else {
        const errMsg = data?.error?.message || `Erro HTTP ${res.status}`;
        // Se for erro de modelo não encontrado, tenta o próximo modelo Flash
        if (errMsg.includes('not found') || errMsg.includes('not supported')) {
          continue;
        }
        return { ok: false, mensagem: `Falha na validação do Google: ${errMsg}` };
      }
    } catch (err: any) {
      return { ok: false, mensagem: `Erro de rede ao conectar à API do Google: ${err?.message || err}` };
    }
  }

  return { ok: false, mensagem: 'Nenhum dos modelos disponíveis respondeu com esta chave. Verifique se a chave foi copiada corretamente.' };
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
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${cleanKey}`;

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

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error(data?.error?.message || `Erro da API Gemini (HTTP ${res.status})`);
  }

  const resposta = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!resposta) {
    throw new Error('Nenhuma resposta de texto gerada pela IA.');
  }

  return resposta.trim();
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
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${cleanKey}`;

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

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error(data?.error?.message || `Erro ao analisar conversa (HTTP ${res.status})`);
  }

  const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawJson) {
    return [];
  }

  try {
    const parsed = JSON.parse(rawJson);
    if (Array.isArray(parsed)) {
      return parsed;
    }
    return [];
  } catch (err) {
    console.error('Erro ao converter resposta em JSON:', rawJson);
    return [];
  }
}
