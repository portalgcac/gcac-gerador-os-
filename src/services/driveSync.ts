import { OrdemDeServico } from '../types';
import { getAccessToken, setAccessToken, clearAccessToken } from '../context/AuthContext';
import { gerarPdfBlob } from './geradorPdf';
import { supabase } from '../db/supabase';

const NOME_PASTA = 'GCAC_OS_Sync';
let idPastaCached: string | null = null;
let tokenPastaCached: string | null = null;

export interface OpcoesSyncDrive {
  interativo?: boolean;
  empresaId?: string;
}

export interface ResultadoSyncPendentes {
  ok: number;
  erro: number;
  precisaReconectar?: boolean;
  motivo?: string;
}

class DriveAuthError extends Error {
  constructor(message = 'Token do Google Drive expirado ou inválido.') {
    super(message);
    this.name = 'DriveAuthError';
  }
}

export function resetarCacheDrive(): void {
  idPastaCached = null;
  tokenPastaCached = null;
}

// ─── Renovação in-place do token Google Drive (sem deslogar do sistema) ───

export async function renovarTokenGoogleDrive(): Promise<{ token: string | null; motivo?: string }> {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  const oauth2 = (window as any)?.google?.accounts?.oauth2;

  if (!clientId || !oauth2?.initTokenClient) {
    return {
      token: null,
      motivo: 'Serviço de autenticação Google não carregou. Recarregue a página ou entre novamente com Google.',
    };
  }

  let emailHint: string | undefined;
  try {
    const raw = localStorage.getItem('gcac_usuario');
    if (raw) emailHint = JSON.parse(raw)?.email || undefined;
  } catch {
    /* ignore */
  }

  return new Promise<{ token: string | null; motivo?: string }>((resolve) => {
    let finalizado = false;
    const concluir = (res: { token: string | null; motivo?: string }) => {
      if (finalizado) return;
      finalizado = true;
      resolve(res);
    };

    const timer = setTimeout(() => {
      concluir({ token: null, motivo: 'Tempo esgotado aguardando autorização do Google Drive.' });
    }, 60000);

    try {
      const tokenClient = oauth2.initTokenClient({
        client_id: clientId,
        scope: 'https://www.googleapis.com/auth/drive.file',
        hint: emailHint,
        callback: (resp: any) => {
          clearTimeout(timer);
          if (resp?.access_token) {
            setAccessToken(resp.access_token);
            resetarCacheDrive();
            concluir({ token: resp.access_token });
          } else {
            concluir({
              token: null,
              motivo: resp?.error_description || resp?.error || 'Autorização do Google Drive não concedida.',
            });
          }
        },
        error_callback: (err: any) => {
          clearTimeout(timer);
          if (err?.type === 'popup_failed_to_open') {
            concluir({
              token: null,
              motivo: 'Popup do Google bloqueado pelo navegador. Libere popups para autorizar o Drive.',
            });
          } else if (err?.type === 'popup_closed') {
            concluir({ token: null, motivo: 'Janela de autorização do Google Drive foi fechada.' });
          } else {
            concluir({ token: null, motivo: 'Não foi possível renovar a autorização do Google Drive.' });
          }
        },
      });

      tokenClient.requestAccessToken({ prompt: '' });
    } catch {
      clearTimeout(timer);
      concluir({ token: null, motivo: 'Erro ao iniciar renovação de token do Google Drive.' });
    }
  });
}

// ─── Helpers de API ───────────────────────────────────────────────────────

function headers(token: string, contentType?: string) {
  const h: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (contentType) h['Content-Type'] = contentType;
  return h;
}

async function verificarRespostaDrive(res: Response, contexto: string): Promise<void> {
  if (res.ok) return;

  let detalhe = `HTTP ${res.status}`;
  try {
    const body = await res.json();
    if (body?.error?.message) detalhe = body.error.message;
  } catch {
    /* ignore */
  }

  if (
    res.status === 401 ||
    (res.status === 403 && /insufficient|scope|auth|credential|token/i.test(detalhe))
  ) {
    throw new DriveAuthError(`${contexto}: ${detalhe}`);
  }

  throw new Error(`${contexto} falhou (${detalhe})`);
}

// ─── Garantir pasta no Drive ──────────────────────────────────────────────

async function garantirPastaSync(token: string): Promise<string> {
  if (idPastaCached && tokenPastaCached === token) return idPastaCached;
  idPastaCached = null;
  tokenPastaCached = token;

  const query = encodeURIComponent(
    `name='${NOME_PASTA}' and mimeType='application/vnd.google-apps.folder' and trashed=false`
  );
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)`,
    { headers: headers(token) }
  );
  await verificarRespostaDrive(res, 'Buscar pasta GCAC_OS_Sync');
  const data = await res.json();

  if (data.files && data.files.length > 0 && data.files[0].id) {
    idPastaCached = data.files[0].id;
    return idPastaCached!;
  }

  const criar = await fetch('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: headers(token, 'application/json'),
    body: JSON.stringify({
      name: NOME_PASTA,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  await verificarRespostaDrive(criar, 'Criar pasta GCAC_OS_Sync');
  const pasta = await criar.json();
  if (!pasta?.id) throw new Error('Google Drive não retornou o ID da pasta GCAC_OS_Sync.');
  idPastaCached = pasta.id;
  return idPastaCached!;
}

// ─── Upload de JSON ───────────────────────────────────────────────────────

async function uploadJson(
  token: string,
  pastaId: string,
  ordem: OrdemDeServico
): Promise<string> {
  const nomeArquivo = `OS_${String(ordem.numero).padStart(4, '0')}_${ordem.id}.json`;
  const conteudo = JSON.stringify(ordem, null, 2);
  const blob = new Blob([conteudo], { type: 'application/json' });

  if (ordem.driveArquivoJsonId) {
    const patchRes = await fetch(
      `https://www.googleapis.com/upload/drive/v3/files/${ordem.driveArquivoJsonId}?uploadType=media`,
      { method: 'PATCH', headers: headers(token, 'application/json'), body: blob }
    );
    if (patchRes.ok) {
      return ordem.driveArquivoJsonId;
    }
    if (patchRes.status === 401) {
      await verificarRespostaDrive(patchRes, 'Atualizar JSON no Drive');
    }
    // Se 404/403 (arquivo apagado no Drive ou criado no Drive de outro colaborador), cria novo arquivo neste Drive
    if (patchRes.status !== 404 && patchRes.status !== 403) {
      await verificarRespostaDrive(patchRes, 'Atualizar JSON no Drive');
    }
  }

  const metadata = JSON.stringify({ name: nomeArquivo, parents: [pastaId] });
  const form = new FormData();
  form.append('metadata', new Blob([metadata], { type: 'application/json' }));
  form.append('file', blob);

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',
    { method: 'POST', headers: headers(token), body: form }
  );
  await verificarRespostaDrive(res, 'Enviar JSON para o Drive');
  const arquivo = await res.json();
  if (!arquivo?.id) throw new Error('Google Drive não retornou o ID do arquivo JSON.');
  return arquivo.id;
}

// ─── Upload de PDF ────────────────────────────────────────────────────────

async function uploadPdf(
  token: string,
  pastaId: string,
  ordem: OrdemDeServico,
  pdfBlob: Blob
): Promise<string> {
  const nomeArquivo = `OS_${String(ordem.numero).padStart(4, '0')}_${ordem.id}.pdf`;

  if (ordem.drivePdfId) {
    const patchRes = await fetch(
      `https://www.googleapis.com/upload/drive/v3/files/${ordem.drivePdfId}?uploadType=media`,
      { method: 'PATCH', headers: headers(token, 'application/pdf'), body: pdfBlob }
    );
    if (patchRes.ok) {
      return ordem.drivePdfId;
    }
    if (patchRes.status === 401) {
      await verificarRespostaDrive(patchRes, 'Atualizar PDF no Drive');
    }
    // Se 404/403 (arquivo apagado no Drive ou criado no Drive de outro colaborador), cria novo arquivo neste Drive
    if (patchRes.status !== 404 && patchRes.status !== 403) {
      await verificarRespostaDrive(patchRes, 'Atualizar PDF no Drive');
    }
  }

  const metadata = JSON.stringify({ name: nomeArquivo, parents: [pastaId] });
  const form = new FormData();
  form.append('metadata', new Blob([metadata], { type: 'application/json' }));
  form.append('file', pdfBlob);

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',
    { method: 'POST', headers: headers(token), body: form }
  );
  await verificarRespostaDrive(res, 'Enviar PDF para o Drive');
  const arquivo = await res.json();
  if (!arquivo?.id) throw new Error('Google Drive não retornou o ID do arquivo PDF.');
  return arquivo.id;
}

async function executarUploadOrdem(ordem: OrdemDeServico, token: string): Promise<void> {
  const pastaId = await garantirPastaSync(token);
  const pdfBlob = await gerarPdfBlob(ordem);

  const [jsonId, pdfId] = await Promise.all([
    uploadJson(token, pastaId, ordem),
    uploadPdf(token, pastaId, ordem, pdfBlob),
  ]);

  const { error: dbError } = await supabase
    .from('ordens')
    .update({
      drive_arquivo_json_id: jsonId,
      drive_pdf_id: pdfId,
      pendente_sincronizacao: false,
      ultima_sincronizacao: new Date().toISOString(),
    })
    .eq('id', ordem.id);

  if (dbError) {
    throw new Error(`Falha ao gravar status de sync no banco: ${dbError.message}`);
  }
}

// ─── Sincronizar uma ordem ────────────────────────────────────────────────

export async function sincronizarOrdem(
  ordem: OrdemDeServico,
  opcoes: OpcoesSyncDrive = {}
): Promise<boolean> {
  const { interativo = false } = opcoes;
  let token = getAccessToken();

  if (!token) {
    if (!interativo) return false;
    const renovado = await renovarTokenGoogleDrive();
    if (!renovado.token) return false;
    token = renovado.token;
  }

  try {
    await executarUploadOrdem(ordem, token);
    return true;
  } catch (err) {
    if (err instanceof DriveAuthError) {
      clearAccessToken();
      resetarCacheDrive();
      if (interativo) {
        const renovado = await renovarTokenGoogleDrive();
        if (renovado.token) {
          try {
            await executarUploadOrdem(ordem, renovado.token);
            return true;
          } catch (retryErr) {
            console.error('Erro ao sincronizar OS no Drive após renovar token:', retryErr);
            return false;
          }
        }
      } else {
        console.warn('Token do Google Drive expirado ao sincronizar OS em segundo plano.');
      }
      return false;
    }
    console.error('Erro ao sincronizar OS no Drive:', err);
    return false;
  }
}

// ─── Sincronizar todos os pendentes ──────────────────────────────────────

export async function sincronizarPendentes(
  opcoes: OpcoesSyncDrive = {}
): Promise<ResultadoSyncPendentes> {
  const { interativo = false } = opcoes;

  let empresaIdFiltro = opcoes.empresaId;
  if (!empresaIdFiltro) {
    try {
      const raw = localStorage.getItem('gcac_usuario');
      if (raw) empresaIdFiltro = JSON.parse(raw)?.empresaId;
    } catch {
      /* ignore */
    }
  }
  if (!empresaIdFiltro) return { ok: 0, erro: 0 };

  const { data: pendentes, error: queryError } = await supabase
    .from('ordens')
    .select('*')
    .eq('empresa_id', empresaIdFiltro)
    .eq('pendente_sincronizacao', true);

  if (queryError) {
    console.error('Erro ao buscar ordens pendentes de sincronização:', queryError);
    return { ok: 0, erro: 1, motivo: queryError.message };
  }

  if (!pendentes || pendentes.length === 0) return { ok: 0, erro: 0 };

  let token = getAccessToken();
  let jaRenovouNesteLote = false;

  if (!token) {
    if (!interativo) {
      return {
        ok: 0,
        erro: pendentes.length,
        precisaReconectar: true,
        motivo: 'Sessão do Google Drive expirada. Clique em sincronizar para renovar.',
      };
    }
    const renovado = await renovarTokenGoogleDrive();
    jaRenovouNesteLote = true;
    if (!renovado.token) {
      return {
        ok: 0,
        erro: pendentes.length,
        precisaReconectar: true,
        motivo: renovado.motivo || 'Autorização do Google Drive necessária.',
      };
    }
    token = renovado.token;
  }

  let ok = 0;
  let erro = 0;

  for (let i = 0; i < pendentes.length; i++) {
    const row = pendentes[i];
    const ordem: OrdemDeServico = {
      id: row.id,
      numero: parseInt(row.numero, 10) || 0,
      nomeCliente: row.nome_cliente || '',
      contato: row.contato || '',
      cpf: row.cpf || '',
      senhaGov: row.senha_gov || '',
      filiadoProTiro: Boolean(row.filiado_pro_tiro),
      clubeFiliado: row.clube_filiado || '',
      endereco: row.endereco || '',
      servicos: row.servicos || [],
      valor: Number(row.valor) || 0,
      desconto: Number(row.desconto) || 0,
      valorPago: Number(row.valor_pago) || 0,
      historicoPagamentos: row.historico_pagamentos || [],
      formaPagamento: row.forma_pagamento as any,
      status: (row.status || 'Aguardando Pagamento') as any,
      canalAtendimento: row.canal_atendimento as any,
      observacaoContato: row.observacao_contato || '',
      observacoes: row.observacoes || '',
      driveArquivoJsonId: row.drive_arquivo_json_id || null,
      drivePdfId: row.drive_pdf_id || null,
      ultimaSincronizacao: row.ultima_sincronizacao || null,
      pendenteSincronizacao: Boolean(row.pendente_sincronizacao),
      criadoEm: row.criado_em,
      atualizadoEm: row.atualizado_em,
      criadoPorNome: row.criado_por_nome || '',
      concluidoPorNome: row.concluido_por_nome || '',
      historicoStatus: row.historico_status || [],
    };

    try {
      await executarUploadOrdem(ordem, token);
      ok++;
    } catch (err) {
      if (err instanceof DriveAuthError) {
        clearAccessToken();
        resetarCacheDrive();

        if (interativo && !jaRenovouNesteLote) {
          const renovado = await renovarTokenGoogleDrive();
          jaRenovouNesteLote = true;
          if (renovado.token) {
            token = renovado.token;
            try {
              await executarUploadOrdem(ordem, token);
              ok++;
              continue;
            } catch (retryErr) {
              console.error(`Erro ao sincronizar OS ${ordem.numero} após renovar token:`, retryErr);
              erro++;
              continue;
            }
          }
          return {
            ok,
            erro: pendentes.length - ok,
            precisaReconectar: true,
            motivo: renovado.motivo || 'Sessão do Google Drive expirada.',
          };
        }

        // Em background ou se renovação já falhou, interrompe o lote sem spammar 401
        return {
          ok,
          erro: pendentes.length - ok,
          precisaReconectar: true,
          motivo: 'Sessão do Google Drive expirada. Clique para reconectar e sincronizar.',
        };
      }

      console.error(`Erro ao sincronizar OS ${ordem.numero} no Drive:`, err);
      erro++;
    }
  }

  return { ok, erro };
}

// ─── Deletar arquivos do Drive ────────────────────────────────────────────

export async function deletarArquivosDrive(ordem: OrdemDeServico): Promise<void> {
  const token = getAccessToken();
  if (!token) return;

  const deletes: Promise<void>[] = [];

  if (ordem.driveArquivoJsonId) {
    deletes.push(
      fetch(`https://www.googleapis.com/drive/v3/files/${ordem.driveArquivoJsonId}`, {
        method: 'DELETE',
        headers: headers(token),
      }).then(() => {})
    );
  }

  if (ordem.drivePdfId) {
    deletes.push(
      fetch(`https://www.googleapis.com/drive/v3/files/${ordem.drivePdfId}`, {
        method: 'DELETE',
        headers: headers(token),
      }).then(() => {})
    );
  }

  await Promise.allSettled(deletes);
}
