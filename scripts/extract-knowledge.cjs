// scripts/extract-knowledge.cjs
const fs = require('fs');
const path = require('path');

const EVOLUTION_URL = process.env.EVOLUTION_URL || 'https://evolution-api-production-5ee0fec4.up.railway.app';
const EVOLUTION_KEY = process.env.EVOLUTION_API_KEY || '';
const INSTANCIA = process.env.EVOLUTION_INSTANCE || 'gcac';
const GEMINI_KEY = process.env.GEMINI_API_KEY || '';

// Função de Mascaramento LGPD
function mascararDadosSensiveis(texto) {
  if (!texto) return '';
  let limpo = texto;

  // Mascara CPF (formatado ou puro)
  limpo = limpo.replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[CPF_MASCARADO]');
  // Mascara RG (formatado)
  limpo = limpo.replace(/\b\d{1,2}\.?\d{3}\.?\d{3}-?[\dX]\b/gi, '[RG_MASCARADO]');
  // Mascara Telefones (DDD + número)
  limpo = limpo.replace(/\b(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?9?\d{4}[-.\s]?\d{4}\b/g, '[TELEFONE_MASCARADO]');
  // Mascara CEP
  limpo = limpo.replace(/\b\d{5}-?\d{3}\b/g, '[CEP_MASCARADO]');
  // Mascara senhas óbvias ou tokens
  limpo = limpo.replace(/senha[:\s]+[^\s\n]+/gi, 'senha: [PROTEGIDO]');

  return limpo;
}

async function extrairEConstruirKnowledgeBase() {
  console.log('=== ETAPA 1: COLETANDO CONVERSAS DO WHATSAPP (RAILWAY) ===');
  let todasMsgs = [];
  
  // Buscar 20 páginas (2.000 mensagens)
  for (let page = 1; page <= 20; page++) {
    try {
      const res = await fetch(`${EVOLUTION_URL}/chat/findMessages/${INSTANCIA}`, {
        method: 'POST',
        headers: { 'apikey': EVOLUTION_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ page, limit: 100 })
      });
      const data = await res.json();
      const records = data?.messages?.records || [];
      if (records.length === 0) break;
      todasMsgs.push(...records);
      process.stdout.write(`\rPágina ${page}/20 coletada (${todasMsgs.length} mensagens)...`);
    } catch (e) {
      console.error(`Erro na página ${page}:`, e.message);
    }
  }

  console.log(`\nTotal coletado: ${todasMsgs.length} mensagens.`);

  // Filtrar e mascarar com LGPD
  const msgsFiltradas = todasMsgs.filter(m => {
    const jid = m.key?.remoteJid || '';
    if (jid.includes('@g.us') || jid === 'status@broadcast') return false;
    const txt = m.message?.conversation || m.message?.extendedTextMessage?.text || '';
    return txt && txt.length >= 4 && !txt.startsWith('https://');
  });

  const conversasPorContato = {};
  for (const m of msgsFiltradas) {
    const jid = m.key?.remoteJid;
    if (!conversasPorContato[jid]) conversasPorContato[jid] = [];
    const fromMe = m.key?.fromMe;
    const rawTxt = m.message?.conversation || m.message?.extendedTextMessage?.text || '';
    const txtLimpo = mascararDadosSensiveis(rawTxt);
    conversasPorContato[jid].push({
      autor: fromMe ? 'Guilherme (Despachante GCAC)' : 'Cliente',
      texto: txtLimpo
    });
  }

  let textoDialogos = '';
  let count = 0;
  for (const msgs of Object.values(conversasPorContato)) {
    if (msgs.length >= 2) {
      count++;
      textoDialogos += `\n--- CASO #${count} ---\n`;
      msgs.reverse();
      for (const m of msgs.slice(-8)) {
        textoDialogos += `${m.autor}: ${m.texto}\n`;
      }
    }
  }

  console.log(`=== ETAPA 2: PROCESSANDO COM GEMINI PARA CRIAR A KNOWLEDGE BASE ===`);
  console.log(`Enviando ${textoDialogos.length} caracteres para destilação pelo Gemini...`);

  const prompt = `Você é o Arquiteto Chefe de Conhecimento do escritório "G CAC Despachante Bélico" (liderado por Guilherme Gomes).
Abaixo estão diálogos reais de atendimento do WhatsApp do escritório (já anonimizados por LGPD).

SUA MISSÃO:
Construa uma BASE DE CONHECIMENTO ESTRUTURADA E EXAUSTIVA (Knowledge Base) para alimentar a IA do escritório.
O escritório atua em 2 GRANDES PILARES:
PILAR 1: POLÍCIA FEDERAL (SINARM-CAC) - Concessão e renovação de CR, CRAF, Compra e Transferência de Armas, GTE (Guia de Tráfego), Apostilamento, habitualidades.
PILAR 2: IBAMA & SIMAF - Inscrição, renovação e Certificado de Regularidade do CTF/IBAMA, Cadastro e Declaração de Manejo de Javali no SIMAF, inclusão de propriedades rurais no SIMAF com número de CAR e termo de anuência dos proprietários.

Categorias obrigatórias a cobrir:
1. "ibama_ctf_regularidade" (Tudo sobre CTF, Certificado de Regularidade, como consultar e regularizar).
2. "simaf_manejo_javali" (Cadastro de controlador de javali, inclusão de fazendas com CAR e anuência do dono).
3. "concessao_cr_pf" (Documentos do zero para Atirador e Caçador).
4. "renovacao_cr_habitualidade" (Regras de 8 a 20 habitualidades, declaração de endereço 5 anos).
5. "transferencia_aquisicao_armas" (Comprar arma nova ou transferir entre pessoas/acervos).
6. "guia_trafego_transporte" (Porte de trânsito desmuniciada, validade, itinerário).
7. "laudos_psicologico_tiro" (Agendamentos com profissionais credenciados na PF).
8. "erros_sistema_sinarm_cep" (Orientação ao cliente sobre instabilidades de CEP e servidor da PF).
9. "procedimento_govbr_2fatores" (Envio de código SMS do GOV.BR).
10. "honorarios_cobranca_pix" (PIX CNPJ 63820168000163 - Guilherme Gomes Banco do Brasil).

REGRAS:
- NUNCA diga que o escritório não faz IBAMA ou SIMAF. Nós fazemos com maestria!
- NUNCA mencione o Exército ou SisGCorp para controle de armas ou CAC.
- Formato de saída: JSON ESTRITO com o seguinte schema:
{
  "conhecimentos": [
    {
      "categoria": "...",
      "topico": "...",
      "perguntasFrequentes": ["...", "..."],
      "respostaPadrao": "...",
      "documentosExigidos": ["...", "..."],
      "regrasNegocio": ["...", "..."]
    }
  ]
}

DIÁLOGOS REAIS DO ESCRITÓRIO:
${textoDialogos.slice(0, 45000)}
`;

  const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${GEMINI_KEY}`;

  const resGemini = await fetch(geminiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.2
      }
    })
  });

  if (!resGemini.ok) {
    const errText = await resGemini.text();
    throw new Error(`Erro no Gemini: ${resGemini.status} - ${errText}`);
  }

  const geminiData = await resGemini.json();
  const rawJson = geminiData.candidates?.[0]?.content?.parts?.[0]?.text;

  // Garantir diretório src/data
  const dirData = path.join(process.cwd(), 'src', 'data');
  if (!fs.existsSync(dirData)) {
    fs.mkdirSync(dirData, { recursive: true });
  }

  const destFile = path.join(dirData, 'knowledgeBase.json');
  fs.writeFileSync(destFile, rawJson, 'utf8');

  console.log(`\n=== SUCESSO! Base de Conhecimento Estruturada salva em: src/data/knowledgeBase.json ===`);
  const parsed = JSON.parse(rawJson);
  console.log(`Total de tópicos consolidados: ${parsed.conhecimentos?.length || 0}`);
}

extrairEConstruirKnowledgeBase().catch(console.error);
