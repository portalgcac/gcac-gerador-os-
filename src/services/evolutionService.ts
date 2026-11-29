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

export async function buscarConversasEvolution(
  apiUrl: string,
  apiKey: string,
  instancia: string
): Promise<WhatsAppChat[]> {
  try {
    const cleanUrl = apiUrl.replace(/\/$/, '');
    const res = await fetch(`${cleanUrl}/chat/findChats/${instancia}`, {
      method: 'POST',
      headers: {
        apikey: apiKey.trim(),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({})
    });
    if (!res.ok) return [];
    const chatsRaw = await res.json();
    if (!Array.isArray(chatsRaw)) return [];

    return chatsRaw.map((c: any) => {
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

      return {
        remoteJid: c.remoteJid,
        pushName: c.pushName || c.lastMessage?.pushName || '',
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

export function identificarClienteEOS(
  remoteJidOuTelefone: string,
  clientes: Cliente[],
  ordens: OrdemDeServico[]
): ContextoAtendimentoCliente {
  // Extrai apenas dígitos
  const digitos = remoteJidOuTelefone.replace(/@.*$/, '').replace(/\D/g, '');

  if (!digitos) {
    return {
      clienteEncontrado: null,
      ordensAtivas: [],
      resumoOS: 'Número não identificado.'
    };
  }

  // Tenta encontrar cliente por correspondência de telefone
  const clienteEncontrado = clientes.find(c => {
    if (!c.contato) return false;
    const contatoDigitos = c.contato.replace(/\D/g, '');
    if (!contatoDigitos) return false;

    // Correspondência exata
    if (contatoDigitos === digitos) return true;
    // Se um tem DDI 55 e o outro não
    if (digitos.startsWith('55') && digitos.slice(2) === contatoDigitos) return true;
    if (contatoDigitos.startsWith('55') && contatoDigitos.slice(2) === digitos) return true;
    // Match pelos últimos 8 ou 9 dígitos
    if (contatoDigitos.length >= 8 && digitos.length >= 8) {
      const ultimos8Contato = contatoDigitos.slice(-8);
      const ultimos8Jid = digitos.slice(-8);
      return ultimos8Contato === ultimos8Jid;
    }
    return false;
  }) || null;

  // Se encontrou o cliente, procura ordens de serviço ativas dele
  let ordensAtivas: OrdemDeServico[] = [];
  if (clienteEncontrado) {
    ordensAtivas = ordens.filter(o => {
      const matchNome = o.nomeCliente?.toLowerCase().trim() === clienteEncontrado.nome.toLowerCase().trim();
      const matchCpf = clienteEncontrado.cpf && o.cpf && clienteEncontrado.cpf.replace(/\D/g, '') === o.cpf.replace(/\D/g, '');
      const isAtiva = o.status !== 'Pago' && !o.servicos?.every(s => s.statusExecucao === 'Concluído' || s.statusExecucao === 'Cancelado / Não Executado');
      return (matchNome || matchCpf) && isAtiva;
    });
  }

  // Gera um resumo amigável para o Prompt do Gemini
  let resumoOS = '';
  if (clienteEncontrado && ordensAtivas.length > 0) {
    resumoOS = ordensAtivas.map(os => {
      const servicosNomes = os.servicos?.map(s => `${s.nome} (${s.statusExecucao || 'Em Andamento'})`).join(', ') || 'Serviços diversos';
      return `OS #${os.numero || os.id.slice(0, 6)}: ${servicosNomes} [Status Pagamento: ${os.status}]`;
    }).join(' | ');
  } else if (clienteEncontrado) {
    resumoOS = 'Cliente cadastrado no sistema, mas sem nenhuma Ordem de Serviço em aberto no momento.';
  } else {
    resumoOS = 'Cliente ainda não cadastrado no sistema (potencial novo cliente / lead).';
  }

  return {
    clienteEncontrado,
    ordensAtivas,
    resumoOS
  };
}
