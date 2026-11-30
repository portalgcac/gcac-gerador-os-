// src/services/knowledgeService.ts
import knowledgeData from '../data/knowledgeBase.json';

export interface ConhecimentoItem {
  categoria: string;
  topico: string;
  perguntasFrequentes: string[];
  respostaPadrao: string;
  documentosExigidos: string[];
  regrasNegocio: string[];
}

export interface KnowledgeBaseData {
  conhecimentos: ConhecimentoItem[];
}

const baseConhecimento: ConhecimentoItem[] = (knowledgeData as KnowledgeBaseData).conhecimentos || [];

export function listarTodosConhecimentos(): ConhecimentoItem[] {
  return baseConhecimento;
}

export function buscarConhecimentoRelevante(textoCliente: string, topK: number = 3): ConhecimentoItem[] {
  if (!textoCliente) return baseConhecimento.slice(0, topK);

  const textoLower = textoCliente.toLowerCase();

  // Mapeamento de termos-chave para pontuação semântica
  const scores = baseConhecimento.map(item => {
    let score = 0;

    // Termos de IBAMA e SIMAF
    if (textoLower.includes('ibama') || textoLower.includes('ctf') || textoLower.includes('regularidade')) {
      if (item.categoria.includes('ibama')) score += 10;
    }
    if (textoLower.includes('simaf') || textoLower.includes('javali') || textoLower.includes('manejo') || textoLower.includes('car') || textoLower.includes('fazenda')) {
      if (item.categoria.includes('simaf')) score += 10;
    }

    // Termos de CR e Renovação
    if (textoLower.includes('renovar') || textoLower.includes('renovação') || textoLower.includes('vencendo') || textoLower.includes('habitualidade')) {
      if (item.categoria.includes('renovacao')) score += 8;
    }
    if (textoLower.includes('tirar cr') || textoLower.includes('novo cr') || textoLower.includes('concessão') || textoLower.includes('primeiro cr')) {
      if (item.categoria.includes('concessao')) score += 8;
    }

    // Termos de Transferência e Armas
    if (textoLower.includes('transferir') || textoLower.includes('transferência') || textoLower.includes('comprar arma') || textoLower.includes('aquisição')) {
      if (item.categoria.includes('transferencia') || item.categoria.includes('aquisicao')) score += 8;
    }

    // Termos de Guia de Tráfego
    if (textoLower.includes('guia') || textoLower.includes('gte') || textoLower.includes('transporte') || textoLower.includes('levar arma')) {
      if (item.categoria.includes('guia_trafego')) score += 8;
    }

    // Termos de Pagamento e PIX
    if (textoLower.includes('pix') || textoLower.includes('pagar') || textoLower.includes('valor') || textoLower.includes('quanto custa') || textoLower.includes('honorário')) {
      if (item.categoria.includes('honorarios') || item.categoria.includes('pix')) score += 7;
    }

    // Termos de GOV.BR
    if (textoLower.includes('gov') || textoLower.includes('sms') || textoLower.includes('código') || textoLower.includes('codigo')) {
      if (item.categoria.includes('govbr')) score += 7;
    }

    // Termos de Erro de CEP / Sistema
    if (textoLower.includes('erro') || textoLower.includes('cep') || textoLower.includes('fora do ar') || textoLower.includes('travou') || textoLower.includes('sistema')) {
      if (item.categoria.includes('erros_sistema') || item.categoria.includes('cep')) score += 7;
    }

    // Checagem textual direta no tópico e perguntas frequentes
    for (const perg of item.perguntasFrequentes) {
      const pLower = perg.toLowerCase();
      const palavras = pLower.split(/\s+/).filter(w => w.length > 3);
      for (const w of palavras) {
        if (textoLower.includes(w)) score += 1;
      }
    }

    return { item, score };
  });

  // Ordena por maior pontuação
  scores.sort((a, b) => b.score - a.score);

  // Retorna os top K
  const selecionados = scores.filter(s => s.score > 0).slice(0, topK).map(s => s.item);

  // Se nenhum score deu positivo, retorna os primeiros 2 para dar base geral
  if (selecionados.length === 0) {
    return baseConhecimento.slice(0, 2);
  }

  return selecionados;
}

export function formatarConhecimentoParaPrompt(conhecimentos: ConhecimentoItem[]): string {
  if (!conhecimentos || conhecimentos.length === 0) return '';

  let output = '<base_conhecimento_gcac>\n';
  output += 'DIRETRIZES TÉCNICAS E REGRAS DE NEGÓCIO OFICIAIS DO ESCRITÓRIO G CAC:\n\n';

  conhecimentos.forEach((c, idx) => {
    output += `[TÓPICO ${idx + 1}: ${c.topico} (Categoria: ${c.categoria})]\n`;
    output += `Resposta Padrão Recomendada: "${c.respostaPadrao}"\n`;
    if (c.documentosExigidos?.length > 0) {
      output += `Documentos Exigidos: ${c.documentosExigidos.join('; ')}\n`;
    }
    if (c.regrasNegocio?.length > 0) {
      output += `Regras de Ouro: ${c.regrasNegocio.join('; ')}\n`;
    }
    output += '\n';
  });

  output += '</base_conhecimento_gcac>';
  return output;
}
