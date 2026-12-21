import pg from 'pg';
import nodemailer from 'nodemailer';

const { Pool } = pg;

const rawConnectionString =
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.POSTGRES_URL_POSTGRES_URL ||
  process.env.POSTGRES_URL_NON_POOLING ||
  process.env.POSTGRES_PRISMA_URL ||
  process.env.POSTGRES_URL_POSTGRES_PRISMA_URL;

function sanitizeConnectionString(connStr) {
  if (!connStr) return '';
  try {
    const url = new URL(connStr);
    url.searchParams.delete('pgbouncer');
    url.searchParams.delete('supa');
    return url.toString();
  } catch {
    return connStr;
  }
}

const connectionString = sanitizeConnectionString(rawConnectionString);
let pool = null;

function getPool() {
  if (!connectionString) {
    throw new Error('Variável de ambiente PostgreSQL não encontrada.');
  }
  if (!pool) {
    pool = new Pool({
      connectionString,
      max: 2,
      idleTimeoutMillis: 20000,
      connectionTimeoutMillis: 10000,
      ssl:
        connectionString.includes('localhost') || connectionString.includes('127.0.0.1')
          ? false
          : { rejectUnauthorized: false }
    });
  }
  return pool;
}


function extractCodeFromText(text, html) {
  const src = `${text || ''} ${html || ''}`;
  const m = src.match(/\b(\d{6})\b/);
  return m ? m[1] : '';
}

function buildPulseEmailTemplate({ subject, text, html }) {
  const subj = String(subject || 'PulseDP — Verificação');
  const rawText = String(text || '').replace(/<[^>]+>/g, ' ').trim();
  const code = extractCodeFromText(rawText, html);
  const isReset = /senha|redefin/i.test(subj + ' ' + rawText);
  const isCadastro = /cadastr|verific|bem[- ]vindo|ativ/i.test(subj + ' ' + rawText);

  const heading = isReset
    ? 'Confirme sua identidade'
    : (isCadastro ? 'Verifique sua conta' : 'Notificação PulseDP');

  const subtitle = isReset
    ? 'Use o código abaixo para redefinir sua senha no <strong>PulseDP</strong> com segurança.'
    : (isCadastro
        ? 'Use o código abaixo para confirmar e ativar o seu cadastro no <strong>PulseDP</strong>.'
        : (rawText || 'Você recebeu uma nova notificação da plataforma <strong>PulseDP</strong>.'));

  const securityNote = isReset
    ? 'Não solicitou uma nova senha? Pode ignorar este e-mail tranquilamente — sua conta continua segura.'
    : 'Não solicitou esta verificação? Pode ignorar este e-mail tranquilamente — sua conta continua segura.';

  const codeBlock = code
    ? `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 14px 0;">
        <tr>
          <td align="center" style="background:#09090b;border:1px solid #3f3f46;border-radius:14px;padding:20px 16px;">
            <div style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:36px;font-weight:700;letter-spacing:10px;padding-left:10px;color:#ffffff;line-height:1.2;">${code}</div>
            <div style="font-size:12px;color:#818cf8;margin-top:8px;">Copie e informe este código no PulseDP</div>
          </td>
        </tr>
      </table>
      <p style="font-size:13px;color:#71717a;text-align:center;margin:0 0 26px 0;">
        Expira em <strong style="color:#d4d4d8;">15:00</strong> &nbsp;&middot;&nbsp; Não compartilhe este código
      </p>
    `
    : (html
        ? `<div style="font-size:14px;line-height:1.6;color:#e4e4e7;margin:0 0 24px 0;text-align:center;">${html}</div>`
        : '');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <title>${subj}</title>
</head>
<body style="margin:0;padding:0;background:#09090b;font-family:-apple-system,BlinkMacSystemFont,'Inter','Segoe UI',Roboto,sans-serif;color:#f4f4f5;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#09090b;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:460px;background:#18181b;border:1px solid #27272a;border-radius:20px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,0.45);">
          <tr>
            <td style="height:4px;background:linear-gradient(90deg,#6366f1 0%,#a855f7 50%,#ec4899 100%);font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:36px 32px;">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:24px;">
                <tr>
                  <td style="width:10px;height:10px;border-radius:50%;background:#818cf8;"></td>
                  <td style="padding-left:10px;font-size:18px;font-weight:700;letter-spacing:-0.4px;color:#f4f4f5;">PulseDP</td>
                </tr>
              </table>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:24px;">
                <tr>
                  <td align="center">
                    <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                      <tr>
                        <td align="center" valign="middle" style="width:72px;height:72px;border-radius:20px;background:rgba(99,102,241,0.12);border:1px solid rgba(99,102,241,0.3);font-size:30px;color:#818cf8;">
                          &#128274;
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <h1 style="font-size:23px;font-weight:600;letter-spacing:-0.5px;text-align:center;color:#f4f4f5;margin:0 0 10px 0;">${heading}</h1>
              <p style="font-size:14.5px;line-height:1.6;color:#a1a1aa;text-align:center;margin:0 0 26px 0;">${subtitle}</p>

              ${codeBlock}

              <div style="height:1px;background:#27272a;margin:0 0 18px 0;font-size:0;line-height:0;">&nbsp;</div>
              <p style="font-size:12px;line-height:1.5;color:#71717a;text-align:center;margin:0;">${securityNote}</p>
            </td>
          </tr>
        </table>
        <p style="margin:22px 0 0 0;font-size:12px;color:#52525b;text-align:center;">&copy; 2026 PulseDP &middot; Enviado via MailerSend</p>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,x-workspace-id');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Método não permitido.' });

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const { to, subject, html, text, overrideSmtp } = body || {};
    if (!to || !subject) {
      return res.status(400).json({ ok: false, error: 'Destinatário (to) e assunto (subject) são obrigatórios.' });
    }

    let smtp = overrideSmtp || null;
    if (!smtp || !smtp.host || !smtp.user) {
      const db = getPool();
      const result = await db.query(
        `SELECT data FROM pulsedp_workspaces WHERE workspace = 'default' LIMIT 1`
      );
      const data = result.rows[0]?.data || null;
      smtp = data && data.smtpConfig ? data.smtpConfig : null;
    }

    if (!smtp || !smtp.host || !smtp.user || !smtp.pass) {
      return res.status(400).json({
        ok: false,
        error: 'SMTP não configurado no painel /admin. Configure Host, Usuário e Senha no Painel Master.'
      });
    }

    const port = Number(smtp.port || 587);
    const secure = smtp.secure === true || smtp.secure === 'true' || port === 465;
    const fromEmail = smtp.from || smtp.user;

    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port,
      secure,
      auth: { user: smtp.user, pass: smtp.pass }
    });

    const finalHtml = buildPulseEmailTemplate({ subject, text, html });

    await transporter.sendMail({
      from: fromEmail,
      to,
      subject,
      text: text || undefined,
      html: finalHtml
    });

    return res.status(200).json({ ok: true, sentTo: to });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err && err.message ? err.message : 'Erro ao enviar e-mail via SMTP.'
    });
  }
}
