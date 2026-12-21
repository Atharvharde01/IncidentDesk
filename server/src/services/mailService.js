import { getMailConfig } from '../config/env.js';
import AppError from '../utils/AppError.js';

export const RESEND_API_URL = 'https://api.resend.com/emails';
export const DEFAULT_MAIL_TIMEOUT_MS = 10_000;

let customMailTransport = null;
let customMailFetch = null;
let customMailTimeoutMs = null;

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const createMailError = (message, statusCode, code, providerStatus = null) => {
  const error = new AppError(message, statusCode);
  error.code = code;
  if (providerStatus !== null) {
    error.providerStatus = providerStatus;
  }
  return error;
};

export const setMailTransport = (transport) => {
  customMailTransport = transport;
};

export const setMailFetch = (fetchImpl) => {
  customMailFetch = fetchImpl;
};

export const setMailTimeoutMs = (timeoutMs) => {
  customMailTimeoutMs = timeoutMs;
};

export const resetMailTransport = () => {
  customMailTransport = null;
  customMailFetch = null;
  customMailTimeoutMs = null;
};

export const createResendTransport = ({
  apiKey,
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_MAIL_TIMEOUT_MS,
  apiUrl = RESEND_API_URL,
}) => ({
  sendMail: async ({ from, to, subject, text, html }) => {
    if (typeof fetchImpl !== 'function') {
      throw createMailError(
        'HTTP fetch client is not available',
        503,
        'MAIL_TRANSPORT_UNAVAILABLE'
      );
    }

    const recipients = Array.isArray(to) ? to : [to];
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, timeoutMs);

    let response;
    try {
      response = await fetchImpl(apiUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          from,
          to: recipients,
          subject,
          html,
          text,
        }),
        signal: controller.signal,
      });
    } catch (error) {
      if (error?.name === 'AbortError' || controller.signal.aborted) {
        throw createMailError('Email provider request timed out', 504, 'MAIL_TIMEOUT');
      }
      throw createMailError('Unable to reach email delivery provider', 502, 'MAIL_NETWORK_ERROR');
    } finally {
      clearTimeout(timer);
    }

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      if (response.status === 401 || data?.name === 'invalid_api_key') {
        throw createMailError(
          'Email provider rejected API credentials',
          502,
          'MAIL_INVALID_API_KEY',
          response.status
        );
      }

      if (response.status === 400 || response.status === 403 || response.status === 422) {
        throw createMailError(
          'Email provider rejected the message request',
          502,
          'MAIL_PROVIDER_REJECTED',
          response.status
        );
      }

      if (response.status === 429) {
        throw createMailError(
          'Email provider rate limit exceeded',
          503,
          'MAIL_RATE_LIMITED',
          response.status
        );
      }

      throw createMailError(
        'Email provider failed to send message',
        502,
        'MAIL_PROVIDER_ERROR',
        response.status
      );
    }

    if (typeof data?.id !== 'string' || data.id.trim().length === 0) {
      throw createMailError(
        'Email provider returned an unexpected response',
        502,
        'MAIL_INVALID_RESPONSE',
        response.status
      );
    }

    return {
      provider: 'resend',
      messageId: data.id.trim(),
    };
  },
});

const resolveMailTransport = () => {
  if (customMailTransport) {
    const mail = getMailConfig();
    return {
      transport: customMailTransport,
      from: mail.from || 'IncidentDesk <onboarding@resend.dev>',
    };
  }

  const mail = getMailConfig();
  if (!mail.configured) {
    throw createMailError('Resend email delivery is not configured', 503, 'MAIL_NOT_CONFIGURED');
  }

  const transport = createResendTransport({
    apiKey: mail.resendApiKey,
    fetchImpl: customMailFetch || globalThis.fetch,
    timeoutMs: customMailTimeoutMs ?? DEFAULT_MAIL_TIMEOUT_MS,
  });

  return {
    transport,
    from: mail.from,
  };
};

export const buildPasswordResetEmail = ({ name, resetUrl, expiresInMinutes = 15 }) => {
  const safeDisplayName = name ? escapeHtml(name) : 'there';
  const safeHref = escapeHtml(resetUrl);
  const plainName = name || 'there';

  const subject = 'Reset your IncidentDesk password';

  const text = [
    `Hi ${plainName},`,
    '',
    'A password reset was requested for your IncidentDesk account.',
    '',
    'Use the link below to create a new password:',
    resetUrl,
    '',
    `This secure link expires in ${expiresInMinutes} minutes and can only be used once.`,
    '',
    'If you did not request a password reset, you can safely ignore this email. Your existing password will remain unchanged.',
    '',
    '— IncidentDesk Cloud Incident Management',
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${subject}</title>
  </head>
  <body style="margin:0;padding:24px;background-color:#F5F7FB;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#172033;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E5EAF2;border-radius:14px;overflow:hidden;">
      <tr>
        <td style="padding:24px 28px;border-bottom:1px solid #EEF2F7;background:#FFFFFF;">
          <span style="font-size:18px;font-weight:700;color:#172033;letter-spacing:-0.02em;">Incident<span style="color:#4F46E5;">Desk</span></span>
          <span style="display:block;font-size:12px;color:#64748B;margin-top:2px;">Cloud Incident Management System</span>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          <h1 style="margin:0 0 12px;font-size:20px;font-weight:700;color:#172033;">Reset your password</h1>
          <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#475569;">
            Hi ${safeDisplayName}, a password reset was requested for your IncidentDesk account. Click the button below to choose a new password.
          </p>
          <p style="margin:24px 0;">
            <a href="${safeHref}" style="display:inline-block;padding:12px 22px;background-color:#4F46E5;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;border-radius:10px;">Reset password</a>
          </p>
          <p style="margin:0 0 12px;font-size:13px;line-height:1.6;color:#64748B;">
            This link expires in <strong>${expiresInMinutes} minutes</strong> and can only be used once. After resetting your password, all existing sessions will be signed out automatically.
          </p>
          <p style="margin:0 0 16px;font-size:12px;line-height:1.6;color:#64748B;word-break:break-all;">
            If the button above does not work, copy and paste this URL into your browser:<br />
            <a href="${safeHref}" style="color:#4F46E5;">${safeHref}</a>
          </p>
          <hr style="border:none;border-top:1px solid #EEF2F7;margin:20px 0;" />
          <p style="margin:0;font-size:12px;line-height:1.6;color:#64748B;">
            If you did not request a password reset, you can safely ignore this email. Your password will not be changed.
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, text, html };
};

export const sendPasswordResetEmail = async ({ to, name, resetUrl, expiresInMinutes = 15 }) => {
  const { transport, from } = resolveMailTransport();
  const { subject, text, html } = buildPasswordResetEmail({ name, resetUrl, expiresInMinutes });

  return transport.sendMail({
    from,
    to,
    subject,
    text,
    html,
  });
};
