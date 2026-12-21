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

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,x-workspace-id');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Método não permitido.' });

  try {
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        return res.status(400).json({ ok: false, error: 'JSON inválido no corpo da requisição.' });
      }
    }
    const { to, subject, html, text, overrideSmtp } = body || {};
    if (!to || !subject) {
      return res.status(400).json({ ok: false, error: 'Destinatário (to) e assunto (subject) são obrigatórios.' });
    }

    let smtp = overrideSmtp || null;
    if (!smtp || !smtp.host || !smtp.user || !smtp.pass) {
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
    const secure = port === 465
      ? true
      : (port === 587 ? false : (smtp.secure === true || smtp.secure === 'true'));
    const fromEmail = smtp.from || smtp.user;

    const transporter = nodemailer.createTransport({
      host: String(smtp.host).trim(),
      port,
      secure,
      auth: { user: String(smtp.user).trim(), pass: String(smtp.pass) },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000
    });

    await transporter.sendMail({
      from: fromEmail,
      to,
      subject,
      text: text || undefined,
      html: html || undefined
    });

    return res.status(200).json({ ok: true, sentTo: to });
  } catch (err) {
    const code = err && err.code ? err.code : '';
    const rawMsg = err && err.message ? err.message : 'Erro ao enviar e-mail via SMTP.';
    let friendly = rawMsg;
    if (code === 'EAUTH') {
      friendly = `Falha de autenticação SMTP (${rawMsg}). Para Gmail/Outlook, use uma Senha de App.`;
    } else if (code === 'ECONNECTION' || code === 'ECONNREFUSED' || code === 'ETIMEDOUT' || code === 'ESOCKET') {
      friendly = `Não foi possível conectar ao servidor SMTP (${rawMsg}). Verifique Host, Porta e SSL/TLS (587 STARTTLS ou 465 SSL).`;
    } else if (code === 'ENOTFOUND') {
      friendly = `Host SMTP não encontrado (${rawMsg}). Verifique o endereço do servidor no /admin.`;
    }
    return res.status(500).json({
      ok: false,
      error: friendly
    });
  }
}
