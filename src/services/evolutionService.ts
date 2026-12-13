// src/services/evolutionService.ts
import { Cliente, OrdemDeServico } from '../types';

export interface WhatsAppChat {
  remoteJid: string;
  pushName?: string;
  profilePicUrl?: string;
  unreadCount?: number;
  updatedAt?: string;
  lastMessage?: {
    fromMe?: boolean;
    texto?: string;
    timestamp?: number;
    messageType?: string;
  };
}

export interface ContextoAtendimentoCliente {
  clienteEncontrado: Cliente | null;
  identificadoPor: 'telefone' | 'cpf' | 'nome' | null;
  numeroDiferenteDoCadastro: boolean;
  telefoneCadastrado?: string;
  cpfInformado?: string;
  ordensAtivas: OrdemDeServico[];
  resumoOS: string;
}

export async function verificarConexaoEvolution(
  apiUrl: string,
  apiKey: string,
  instancia: string
): Promise<{ conectado: boolean; state: string; error?: string }> {
  try {
    const cleanUrl = apiUrl.replace(/\/$/, '');
    const res = await fetch(`${cleanUrl}/instance/connectionState/${instancia}`, {
      method: 'GET',
      headers: {
        apikey: apiKey.trim(),
        'Content-Type': 'application/json'
      }
    });
    if (!res.ok) {
      return { conectado: false, state: 'error', error: `HTTP ${res.status}` };
    }
    const data = await res.json();
    const state = data?.instance?.state || data?.state || 'close';
    return { conectado: state === 'open', state };
  } catch (err: any) {
    return { conectado: false, state: 'error', error: err.message };
  }
}

export interface QrCodeEvolutionResult {
  ok: boolean;
  conectado?: boolean;
  base64?: string;
  pairingCode?: string;
  code?: string;
  error?: string;
}

export async function obterQrCodeEvolution(
  apiUrl: string,
  apiKey: string,
  instancia: string
): Promise<QrCodeEvolutionResult> {
  try {
    const cleanUrl = apiUrl.replace(/\/$/, '');
    const res = await fetch(`${cleanUrl}/instance/connect/${instancia}`, {
      method: 'GET',
      headers: {
        apikey: apiKey.trim(),
        'Content-Type': 'application/json'
      }
    });
    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      return {
        ok: false,
        error: errJson?.response?.message || errJson?.message || `Erro HTTP ${res.status}`
      };
    }
    const data = await res.json();
    const state = data?.instance?.state || data?.state;
    if (state === 'open') {
      return { ok: true, conectado: true };
    }

    const rawBase64: string | undefined = data?.base64 || data?.qrcode?.base64;
    const base64 = rawBase64
      ? rawBase64.startsWith('data:image')
        ? rawBase64
        : `data:image/png;base64,${rawBase64}`
      : undefined;

    if (!base64 && !data?.pairingCode && !data?.code) {
      return {
        ok: false,
        error: 'A instância não retornou QR Code. Tente novamente em alguns segundos ou abra o Gerenciador Web.'
      };
    }

    return {
      ok: true,
      conectado: false,
      base64,
      pairingCode: data?.pairingCode || undefined,
      code: data?.code || undefined
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Falha ao conectar com a Evolution API.' };
  }
}

export interface WebhookEvolutionStatus {
  ok: boolean;
  ativo: boolean;
  url?: string;
  events?: string[];
  error?: string;
}

export async function consultarWebhookEvolution(
  apiUrl: string,
  apiKey: string,
  instancia: string
): Promise<WebhookEvolutionStatus> {
  try {
    const cleanUrl = apiUrl.replace(/\/$/, '');
    const res = await fetch(`${cleanUrl}/webhook/find/${instancia}`, {
      method: 'GET',
      headers: {
        apikey: apiKey.trim(),
        'Content-Type': 'application/json'
      }
    });
    if (!res.ok) {
      return { ok: false, ativo: false, error: `HTTP ${res.status}` };
    }
    const data = await res.json().catch(() => ({}));
    const wh = data?.webhook || data || {};
    const url = wh?.url || '';
    const enabled = Boolean(wh?.enabled);
    const events: string[] = Array.isArray(wh?.events) ? wh.events : [];
    return {
      ok: true,
      ativo: enabled && Boolean(url),
      url,
      events
    };
  } catch (err: any) {
    return { ok: false, ativo: false, error: err?.message || 'Erro ao consultar webhook.' };
  }
}

export async function configurarWebhookEvolution(
  apiUrl: string,
  apiKey: string,
  instancia: string,
  webhookUrl: string,
  ativo: boolean = true
): Promise<{ ok: boolean; error?: string }> {
  try {
    const cleanUrl = apiUrl.replace(/\/$/, '');
    // Evolution API v2 aceita { webhook: { enabled, url, webhookByEvents, webhookBase64, events } }
    const payloadV2 = {
      webhook: {
        enabled: ativo,
        url: webhookUrl,
        webhookByEvents: false,
        webhookBase64: false,
        events: ['MESSAGES_UPSERT']
      }
    };

    let res = await fetch(`${cleanUrl}/webhook/set/${instancia}`, {
      method: 'POST',
      headers: {
        apikey: apiKey.trim(),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payloadV2)
    });

    // Fallback para versões da Evolution API que esperam campos na raiz
    if (!res.ok && res.status === 400) {
      res = await fetch(`${cleanUrl}/webhook/set/${instancia}`, {
        method: 'POST',
        headers: {
          apikey: apiKey.trim(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          enabled: ativo,
          url: webhookUrl,
          webhook_by_events: false,
          webhook_base64: false,
          events: ['MESSAGES_UPSERT']
        })
      });
    }

    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      return {
        ok: false,
        error: errJson?.response?.message || errJson?.message || `Erro HTTP ${res.status}`
      };
    }

    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Erro ao configurar webhook.' };
  }
}

export async function buscarConversasEvolution(
  apiUrl: string,
  apiKey: string,
  instancia: string
): Promise<WhatsAppChat[]> {
  try {
    const cleanUrl = apiUrl.replace(/\/$/, '');
    const headers = {
      apikey: apiKey.trim(),
      'Content-Type': 'application/json'
    };

    const [resChats, resContacts] = await Promise.all([
      fetch(`${cleanUrl}/chat/findChats/${instancia}`, {
        method: 'POST',
        headers,
        body: JSON.stringify({})
      }),
      fetch(`${cleanUrl}/chat/findContacts/${instancia}`, {
        method: 'POST',
        headers,
        body: JSON.stringify({})
      }).catch(() => null)
    ]);

    if (!resChats.ok) return [];
    const chatsRaw = await resChats.json();
    if (!Array.isArray(chatsRaw)) return [];

    // Mapa de nomes reais vindos da lista de contatos da Evolution API (resolve pushName vazio ou "Você")
    const mapaNomesContatos = new Map<string, string>();
    if (resContacts && resContacts.ok) {
      const contactsRaw = await resContacts.json().catch(() => []);
      if (Array.isArray(contactsRaw)) {
        for (const ct of contactsRaw) {
          const jid = ct?.remoteJid || ct?.id;
          const nome = (ct?.pushName || ct?.name || ct?.verifiedName || '').trim();
          if (jid && nome && nome.toLowerCase() !== 'você' && nome.toLowerCase() !== 'voce') {
            mapaNomesContatos.set(jid, nome);
          }
        }
      }
    }

    const chatsFormatados: WhatsAppChat[] = chatsRaw.map((c: any) => {
      const msgObj = c.lastMessage?.message;
      let texto = '';
      if (typeof msgObj?.conversation === 'string') {
        texto = msgObj.conversation;
      } else if (typeof msgObj?.extendedTextMessage?.text === 'string') {
        texto = msgObj.extendedTextMessage.text;
      } else if (msgObj?.imageMessage) {
        texto = '📷 Foto / Imagem';
      } else if (msgObj?.audioMessage) {
        texto = '🎤 Áudio';
      } else if (msgObj?.documentMessage) {
        texto = `📄 Documento: ${msgObj.documentMessage.fileName || 'Arquivo'}`;
      }

      const rawPush = (c.pushName || '').trim();
      const rawLastPush = !c.lastMessage?.key?.fromMe ? (c.lastMessage?.pushName || '').trim() : '';
      const nomeContato = mapaNomesContatos.get(c.remoteJid) || '';
      const pushValido =
        (rawPush && rawPush.toLowerCase() !== 'você' && rawPush.toLowerCase() !== 'voce' ? rawPush : '') ||
        nomeContato ||
        (rawLastPush && rawLastPush.toLowerCase() !== 'você' && rawLastPush.toLowerCase() !== 'voce' ? rawLastPush : '') ||
        rawPush;

      return {
        remoteJid: c.remoteJid,
        pushName: pushValido,
        profilePicUrl: c.profilePicUrl || '',
        unreadCount: c.unreadCount || 0,
        updatedAt: c.updatedAt,
        lastMessage: {
          fromMe: c.lastMessage?.key?.fromMe,
          texto,
          timestamp: c.lastMessage?.messageTimestamp,
          messageType: c.lastMessage?.messageType
        }
      };
    });

    // Ordenar sempre pelas conversas mais recentes primeiro
    chatsFormatados.sort((a, b) => {
      const tsA = Number(a.lastMessage?.timestamp || 0) || (a.updatedAt ? new Date(a.updatedAt).getTime() / 1000 : 0);
      const tsB = Number(b.lastMessage?.timestamp || 0) || (b.updatedAt ? new Date(b.updatedAt).getTime() / 1000 : 0);
      return tsB - tsA;
    });

    return chatsFormatados;
  } catch (err) {
    console.error('Erro ao buscar conversas da Evolution API:', err);
    return [];
  }
}

export async function buscarMensagensChatEvolution(
  apiUrl: string,
  apiKey: string,
  instancia: string,
  remoteJid: string,
  limit: number = 20
): Promise<Array<{ id: string; fromMe: boolean; texto: string; timestamp: number }>> {
  try {
    const cleanUrl = apiUrl.replace(/\/$/, '');
    const res = await fetch(`${cleanUrl}/chat/findMessages/${instancia}`, {
      method: 'POST',
      headers: {
        apikey: apiKey.trim(),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        where: {
          key: {
            remoteJid
          }
        },
        limit
      })
    });

    if (!res.ok) return [];
    const data = await res.json();
    const records = data?.messages?.records || (Array.isArray(data) ? data : []);

    return records.map((r: any) => {
      const msgObj = r.message;
      let texto = '';
      if (typeof msgObj?.conversation === 'string') {
        texto = msgObj.conversation;
      } else if (typeof msgObj?.extendedTextMessage?.text === 'string') {
        texto = msgObj.extendedTextMessage.text;
      } else if (msgObj?.imageMessage) {
        texto = '📷 Foto';
      } else if (msgObj?.audioMessage) {
        texto = '🎤 Áudio';
      } else if (msgObj?.documentMessage) {
        texto = `📄 Documento: ${msgObj.documentMessage.fileName || 'Arquivo'}`;
      }

      return {
        id: r.id || r.key?.id || String(Math.random()),
        fromMe: Boolean(r.key?.fromMe),
        texto,
        timestamp: r.messageTimestamp || Date.now() / 1000
      };
    }).reverse();
  } catch (err) {
    console.error('Erro ao buscar mensagens do chat:', err);
    return [];
  }
}

export async function enviarMensagemEvolution(
  apiUrl: string,
  apiKey: string,
  instancia: string,
  numeroOuJid: string,
  texto: string
): Promise<{ sucesso: boolean; error?: string }> {
  try {
    const cleanUrl = apiUrl.replace(/\/$/, '');
    const number = numeroOuJid.includes('@') ? numeroOuJid : numeroOuJid.replace(/\D/g, '');

    const res = await fetch(`${cleanUrl}/message/sendText/${instancia}`, {
      method: 'POST',
      headers: {
        apikey: apiKey.trim(),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        number,
        text: texto
      })
    });

    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      return { sucesso: false, error: errJson?.response?.message || `Erro HTTP ${res.status}` };
    }

    return { sucesso: true };
  } catch (err: any) {
    return { sucesso: false, error: err.message };
  }
}

export function validarCpf(cpfRaw: string): boolean {
  const cpf = (cpfRaw || '').replace(/\D/g, '');
  if (cpf.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(cpf)) return false;

  let soma = 0;
  for (let i = 0; i < 9; i++) {
    soma += parseInt(cpf.charAt(i), 10) * (10 - i);
  }
  let resto = (soma * 10) % 11;
  if (resto === 10 || resto === 11) resto = 0;
  if (resto !== parseInt(cpf.charAt(9), 10)) return false;

  soma = 0;
  for (let i = 0; i < 10; i++) {
    soma += parseInt(cpf.charAt(i), 10) * (11 - i);
  }
  resto = (soma * 10) % 11;
  if (resto === 10 || resto === 11) resto = 0;
  return resto === parseInt(cpf.charAt(10), 10);
}

export function formatarCpf(cpfRaw: string): string {
  const digits = (cpfRaw || '').replace(/\D/g, '');
  if (digits.length !== 11) return cpfRaw;
  return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
}

export function extrairCpfDeTexto(texto: string): string | null {
  if (!texto) return null;
  // Procura CPFs formatados (000.000.000-00) ou sequências de 11 dígitos isoladas
  const candidatos = texto.match(/(?:\d{3}\.?\d{3}\.?\d{3}-?\d{2})/g) || [];
  for (const cand of candidatos) {
    const limpo = cand.replace(/\D/g, '');
    if (validarCpf(limpo)) {
      return formatarCpf(limpo);
    }
  }
  return null;
}

function normalizarTextoComparacao(valor: string): string {
  return (valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function extrairPartesTelefoneBR(valor: string): { semDdi: string; ddd: string; ultimos8: string } {
  const digitos = (valor || '').replace(/@.*$/, '').replace(/\D/g, '');
  let semDdi = digitos;
  if (semDdi.startsWith('55') && semDdi.length >= 12) {
    semDdi = semDdi.slice(2);
  }
  const ddd = semDdi.length >= 10 ? semDdi.slice(0, 2) : '';
  const ultimos8 = semDdi.length >= 8 ? semDdi.slice(-8) : '';
  return { semDdi, ddd, ultimos8 };
}

export interface OpcoesIdentificacaoCliente {
  textosConversa?: string[];
  nomeInformado?: string;
  cpfInformado?: string;
}

export function identificarClienteEOS(
  remoteJidOuTelefone: string,
  clientes: Cliente[],
  ordens: OrdemDeServico[],
  opcoes?: OpcoesIdentificacaoCliente
): ContextoAtendimentoCliente {
  const isLid = remoteJidOuTelefone.includes('@lid');
  const digitos = isLid ? '' : remoteJidOuTelefone.replace(/@.*$/, '').replace(/\D/g, '');
  const telJid = extrairPartesTelefoneBR(digitos);

  let clienteEncontrado: Cliente | null = null;
  let identificadoPor: 'telefone' | 'cpf' | 'nome' | null = null;
  let numeroDiferenteDoCadastro = false;

  // 1. Tenta identificar pelo telefone do WhatsApp (com validação de DDD + 8 últimos dígitos para tolerar 9º dígito)
  if (digitos) {
    const matchTelefone = clientes.find(c => {
      if (!c.contato) return false;
      const contatoDigitos = c.contato.replace(/\D/g, '');
      if (!contatoDigitos) return false;

      if (contatoDigitos === digitos) return true;
      const telContato = extrairPartesTelefoneBR(contatoDigitos);
      if (telContato.semDdi && telJid.semDdi && telContato.semDdi === telJid.semDdi) return true;

      // Mesmo DDD + últimos 8 dígitos (resolve 9º dígito sem confundir DDDs diferentes)
      if (telContato.ddd && telJid.ddd && telContato.ddd === telJid.ddd && telContato.ultimos8 && telContato.ultimos8 === telJid.ultimos8) {
        return true;
      }
      // Caso o cadastro esteja salvo sem DDD (apenas 8 ou 9 dígitos)
      if (!telContato.ddd && telContato.ultimos8 && telJid.ultimos8 && telContato.ultimos8 === telJid.ultimos8) {
        return true;
      }
      return false;
    }) || null;

    if (matchTelefone) {
      clienteEncontrado = matchTelefone;
      identificadoPor = 'telefone';
      numeroDiferenteDoCadastro = false;
    }
  }

  // Extrai CPF válido informado explicitamente ou encontrado nas mensagens da conversa (mais recente primeiro)
  let cpfInformado: string | undefined;
  if (opcoes?.cpfInformado && validarCpf(opcoes.cpfInformado)) {
    cpfInformado = formatarCpf(opcoes.cpfInformado);
  } else if (opcoes?.textosConversa && opcoes.textosConversa.length > 0) {
    for (let i = opcoes.textosConversa.length - 1; i >= 0; i--) {
      const encontrado = extrairCpfDeTexto(opcoes.textosConversa[i]);
      if (encontrado) {
        cpfInformado = encontrado;
        break;
      }
    }
  }

  // 2. Se não encontrou pelo telefone, tenta identificar pelo CPF informado na conversa
  if (!clienteEncontrado && cpfInformado) {
    const cpfDigitos = cpfInformado.replace(/\D/g, '');
    const matchCpf = clientes.find(c => c.cpf && c.cpf.replace(/\D/g, '') === cpfDigitos) || null;
    if (matchCpf) {
      clienteEncontrado = matchCpf;
      identificadoPor = 'cpf';
      numeroDiferenteDoCadastro = true;
    }
  }

  // 3. Se ainda não encontrou, tenta identificar por Nome Completo informado (mín. 2 palavras, correspondência única)
  if (!clienteEncontrado) {
    const candidatosNome: string[] = [];
    if (opcoes?.nomeInformado) candidatosNome.push(opcoes.nomeInformado);
    if (opcoes?.textosConversa && opcoes.textosConversa.length > 0) {
      for (let i = opcoes.textosConversa.length - 1; i >= 0; i--) {
        candidatosNome.push(opcoes.textosConversa[i]);
      }
    }

    for (const textoCand of candidatosNome) {
      const normTexto = normalizarTextoComparacao(textoCand);
      if (normTexto.split(' ').length < 2) continue;

      const matchesNome = clientes.filter(c => {
        const normNomeCliente = normalizarTextoComparacao(c.nome);
        if (normNomeCliente.split(' ').length < 2) return false;
        return normTexto === normNomeCliente || normTexto.includes(normNomeCliente);
      });

      if (matchesNome.length === 1) {
        clienteEncontrado = matchesNome[0];
        identificadoPor = 'nome';
        numeroDiferenteDoCadastro = true;
        break;
      }
    }
  }

  // Procura ordens de serviço ativas do cliente encontrado (ou pelo CPF informado)
  let ordensAtivas: OrdemDeServico[] = [];
  if (clienteEncontrado) {
    ordensAtivas = ordens.filter(o => {
      const matchNome = normalizarTextoComparacao(o.nomeCliente) === normalizarTextoComparacao(clienteEncontrado!.nome);
      const matchCpf = clienteEncontrado!.cpf && o.cpf && clienteEncontrado!.cpf.replace(/\D/g, '') === o.cpf.replace(/\D/g, '');
      const isAtiva = o.status !== 'Pago' && !o.servicos?.every(s => s.statusExecucao === 'Concluído' || s.statusExecucao === 'Cancelado / Não Executado');
      return (matchNome || matchCpf) && isAtiva;
    });
  } else if (cpfInformado) {
    const cpfDigitos = cpfInformado.replace(/\D/g, '');
    ordensAtivas = ordens.filter(o => {
      const matchCpf = o.cpf && o.cpf.replace(/\D/g, '') === cpfDigitos;
      const isAtiva = o.status !== 'Pago' && !o.servicos?.every(s => s.statusExecucao === 'Concluído' || s.statusExecucao === 'Cancelado / Não Executado');
      return matchCpf && isAtiva;
    });
  }

  // Gera um resumo amigável para o Prompt do Gemini
  let resumoOS = '';
  const avisoNumeroDiferente = numeroDiferenteDoCadastro
    ? ` (ATENÇÃO: cliente identificado por ${identificadoPor === 'cpf' ? 'CPF' : 'Nome Completo'}, entrando em contato por um NÚMERO DE WHATSAPP DIFERENTE do cadastrado: ${clienteEncontrado?.contato || 'sem telefone cadastrado'}).`
    : '';

  if (clienteEncontrado && ordensAtivas.length > 0) {
    const lista = ordensAtivas.map(os => {
      const servicosNomes = os.servicos?.map(s => `${s.nome} (${s.statusExecucao || 'Em Andamento'})`).join(', ') || 'Serviços diversos';
      return `OS #${os.numero || os.id.slice(0, 6)}: ${servicosNomes}`;
    }).join(' | ');
    resumoOS = `Cliente JÁ CADASTRADO no sistema (${clienteEncontrado.nome}).${avisoNumeroDiferente} Ordens de Serviço ativas: ${lista}`;
  } else if (clienteEncontrado) {
    resumoOS = `Cliente JÁ CADASTRADO no sistema (${clienteEncontrado.nome}), sem nenhuma Ordem de Serviço em aberto no momento.${avisoNumeroDiferente}`;
  } else {
    resumoOS = 'NOVO CLIENTE (ainda NÃO cadastrado no sistema — lead). Solicitar Nome Completo e CPF na apresentação inicial para a equipe ter os dados na central de chat.';
  }

  return {
    clienteEncontrado,
    identificadoPor,
    numeroDiferenteDoCadastro,
    telefoneCadastrado: clienteEncontrado?.contato || undefined,
    cpfInformado,
    ordensAtivas,
    resumoOS
  };
}
