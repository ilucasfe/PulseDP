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

    await transporter.sendMail({
      from: fromEmail,
      to,
      subject,
      text: text || undefined,
      html: html || undefined
    });

    return res.status(200).json({ ok: true, sentTo: to });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err && err.message ? err.message : 'Erro ao enviar e-mail via SMTP.'
    });
  }
}
