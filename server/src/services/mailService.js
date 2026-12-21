import nodemailer from 'nodemailer';
import { getSmtpConfig } from '../config/env.js';
import AppError from '../utils/AppError.js';

let customMailTransport = null;
let cachedTransportKey = null;
let cachedSmtpTransport = null;

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const setMailTransport = (transport) => {
  customMailTransport = transport;
};

export const resetMailTransport = () => {
  customMailTransport = null;
  cachedTransportKey = null;
  cachedSmtpTransport = null;
};

const resolveMailTransport = () => {
  if (customMailTransport) {
    const smtp = getSmtpConfig();
    return {
      transport: customMailTransport,
      from: smtp.from || 'IncidentDesk <no-reply@incidentdesk.local>',
    };
  }

  const smtp = getSmtpConfig();
  if (!smtp.configured) {
    throw new AppError('SMTP email delivery is not configured', 503);
  }

  const transportKey = `${smtp.host}:${smtp.port}:${smtp.secure}:${smtp.user}`;
  if (!cachedSmtpTransport || cachedTransportKey !== transportKey) {
    const transportConfig = {
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
    };

    if (smtp.user && smtp.pass) {
      transportConfig.auth = {
        user: smtp.user,
        pass: smtp.pass,
      };
    }

    cachedSmtpTransport = nodemailer.createTransport(transportConfig);
    cachedTransportKey = transportKey;
  }

  return {
    transport: cachedSmtpTransport,
    from: smtp.from,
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
