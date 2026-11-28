import nodemailer from 'nodemailer';
import { env } from '../../config/env';
import { AppError } from '../../middleware/errorHandler';

interface PasswordResetEmailParams {
  to: string;
  name: string;
  resetUrl: string;
  token: string;
}

export function isBrevoConfigured(): boolean {
  return Boolean(env.BREVO_API_KEY && env.BREVO_SENDER_EMAIL);
}

export function isSmtpConfigured(): boolean {
  return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);
}

let transporter: nodemailer.Transporter | null = null;

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    });
  }
  return transporter;
}

function buildMessage({ name, resetUrl, token }: Omit<PasswordResetEmailParams, 'to'>) {
  const text = [
    `Olá, ${name}.`,
    '',
    'Recebemos um pedido para redefinir a senha da sua conta no GuiaMobi Acessível.',
    '',
    `Abra este link no celular em que o aplicativo está instalado: ${resetUrl}`,
    '',
    'Se o link não abrir o aplicativo, abra o GuiaMobi, toque em "Esqueci minha senha",',
    'depois em "Já tenho um código" e informe este código:',
    token,
    '',
    'O link e o código expiram em 30 minutos e só podem ser usados uma vez.',
    'Se você não pediu isso, ignore este e-mail: sua senha continua a mesma.',
  ].join('\n');

  const html = `
    <html>
      <body style="font-family:Arial,sans-serif;line-height:1.6;color:#1f2937">
        <h2 style="color:#0f4c81">GuiaMobi Acessível</h2>
        <p>Olá, ${escapeHtml(name)}.</p>
        <p>Recebemos um pedido para redefinir a senha da sua conta.</p>
        <p><a href="${escapeHtml(resetUrl)}">Redefinir minha senha</a></p>
        <p>Se o link não abrir o aplicativo, toque em <strong>Esqueci minha senha</strong>,
        depois em <strong>Já tenho um código</strong> e informe este código:</p>
        <p><code style="font-size:18px;font-weight:700">${escapeHtml(token)}</code></p>
        <p>O link e o código expiram em 30 minutos e só podem ser usados uma vez.</p>
        <p>Se você não pediu isso, ignore este e-mail: sua senha continua a mesma.</p>
      </body>
    </html>`;

  return { text, html };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function sendViaBrevo(params: PasswordResetEmailParams, text: string, html: string) {
  const response = await fetch(`${env.BREVO_API_URL.replace(/\/$/, '')}/v3/smtp/email`, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'api-key': env.BREVO_API_KEY,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      sender: {
        email: env.BREVO_SENDER_EMAIL,
        name: env.BREVO_SENDER_NAME,
      },
      to: [{ email: params.to, name: params.name }],
      subject: 'Redefinição de senha - GuiaMobi Acessível',
      textContent: text,
      htmlContent: html,
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Brevo HTTP ${response.status}${detail ? `: ${detail.slice(0, 300)}` : ''}`);
  }
}

export async function sendPasswordResetEmail({ to, name, resetUrl, token }: PasswordResetEmailParams): Promise<void> {
  const { text, html } = buildMessage({ name, resetUrl, token });

  // Brevo é o caminho oficial do Lote 4. SMTP continua como fallback para
  // instalações que já tinham essa configuração anterior.
  if (isBrevoConfigured()) {
    try {
      await sendViaBrevo({ to, name, resetUrl, token }, text, html);
      return;
    } catch (error) {
      console.error('Falha ao enviar e-mail de recuperação via Brevo:', error);
      if (!isSmtpConfigured()) {
        throw new AppError('Não foi possível enviar o e-mail agora. Tente novamente mais tarde.', 503);
      }
    }
  }

  if (isSmtpConfigured()) {
    try {
      await getTransporter().sendMail({
        from: env.SMTP_FROM,
        to,
        subject: 'Redefinição de senha - GuiaMobi Acessível',
        text,
        html,
      });
      return;
    } catch (error) {
      console.error('Falha ao enviar e-mail de recuperação via SMTP:', error);
      throw new AppError('Não foi possível enviar o e-mail agora. Tente novamente mais tarde.', 503);
    }
  }

  if (env.NODE_ENV === 'production') {
    throw new AppError('O envio de e-mail não está disponível no momento. Tente novamente mais tarde.', 503);
  }

  console.log('--------------------------------------------------');
  console.log('[E-MAIL NÃO ENVIADO - nenhum provedor configurado; conteúdo apenas no log]');
  console.log(`Para: ${to}`);
  console.log(text);
  console.log('--------------------------------------------------');
}
