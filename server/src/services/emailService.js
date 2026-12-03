const nodemailer = require('nodemailer');

function createTransporter() {
  const pass = process.env.SMTP_PASS || process.env.SMTP_PASSWORD;
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !pass) {
    return null;
  }
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass,
    },
  });
}

function getFromAddress() {
  return process.env.EMAIL_FROM || process.env.SMTP_FROM || 'no-reply@codeone.dev';
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderEmailLayout({ title, preheader, bodyHtml }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f6f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <span style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</span>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f6f8;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="background-color:#0f172a;padding:20px 28px;">
              <span style="font-size:18px;font-weight:700;letter-spacing:0.3px;color:#ffffff;">CodeONE</span>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;background-color:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;line-height:1.5;color:#64748b;">
              You received this email from <strong>CodeONE</strong>. If you have any questions, manage your preferences in your workspace settings.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function sendPasswordResetEmail(to, resetUrl) {
  const transporter = createTransporter();
  if (!transporter) {
    if (process.env.NODE_ENV !== 'test') {
      console.info(`[EmailService] SMTP not configured; password reset link for ${to}: ${resetUrl}`);
    }
    return { delivered: false };
  }

  const safeUrl = escapeHtml(resetUrl);
  const html = renderEmailLayout({
    title: 'Reset your CodeONE password',
    preheader: 'Use this link to reset your CodeONE password within 15 minutes.',
    bodyHtml: `
      <h1 style="margin:0 0 12px;font-size:20px;font-weight:700;color:#0f172a;">Reset your password</h1>
      <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155;">
        We received a request to reset the password for your CodeONE account. Click the button below to choose a new password. This link expires in <strong>15 minutes</strong>.
      </p>
      <p style="margin:24px 0;">
        <a href="${safeUrl}" style="display:inline-block;background-color:#2563eb;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 22px;border-radius:8px;">
          Reset Password
        </a>
      </p>
      <p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#64748b;">
        Or copy and paste this link into your browser:
      </p>
      <p style="margin:0 0 16px;font-size:12px;line-height:1.5;word-break:break-all;color:#2563eb;">
        <a href="${safeUrl}" style="color:#2563eb;">${safeUrl}</a>
      </p>
      <p style="margin:0;font-size:13px;line-height:1.5;color:#64748b;">
        If you did not request a password reset, you can safely ignore this email.
      </p>
    `,
  });

  await transporter.sendMail({
    from: getFromAddress(),
    to,
    subject: 'Reset your CodeONE password',
    text: [
      'Reset your CodeONE password',
      '',
      'We received a request to reset your CodeONE password. Use the link below within 15 minutes:',
      resetUrl,
      '',
      'If you did not request this, you can safely ignore this email.',
    ].join('\n'),
    html,
  });

  return { delivered: true };
}

async function sendContestReminderEmail(to, { userName, contestName, platform, startTime, url }) {
  const transporter = createTransporter();
  if (!transporter) {
    if (process.env.NODE_ENV !== 'test') {
      console.info(`[EmailService] SMTP not configured; skipping contest reminder for ${to} (${contestName}).`);
    }
    return { delivered: false };
  }

  const formattedStart = startTime instanceof Date ? startTime.toUTCString() : String(startTime);
  const greetingText = userName ? `Hi ${userName},` : 'Hi,';
  const safeGreeting = escapeHtml(greetingText);
  const safeContest = escapeHtml(contestName);
  const safePlatform = escapeHtml(platform || 'Competitive Programming');
  const safeStart = escapeHtml(formattedStart);
  const safeUrl = url ? escapeHtml(url) : '';

  const ctaHtml = safeUrl
    ? `<p style="margin:24px 0 8px;">
        <a href="${safeUrl}" style="display:inline-block;background-color:#2563eb;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 22px;border-radius:8px;">
          Open Contest
        </a>
      </p>`
    : '';

  const html = renderEmailLayout({
    title: `Contest Reminder: ${contestName}`,
    preheader: `${contestName} on ${platform} starts at ${formattedStart}.`,
    bodyHtml: `
      <p style="margin:0 0 8px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.6px;color:#2563eb;">
        ${safePlatform} Contest Reminder
      </p>
      <h1 style="margin:0 0 14px;font-size:20px;font-weight:700;color:#0f172a;">${safeContest}</h1>
      <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155;">
        ${safeGreeting}
      </p>
      <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155;">
        Your upcoming contest is starting soon. Here are the details:
      </p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;margin-bottom:16px;">
        <tr>
          <td style="padding:14px 16px;font-size:14px;line-height:1.6;color:#334155;">
            <div><strong>Platform:</strong> ${safePlatform}</div>
            <div><strong>Contest:</strong> ${safeContest}</div>
            <div><strong>Start Time:</strong> ${safeStart}</div>
          </td>
        </tr>
      </table>
      ${ctaHtml}
    `,
  });

  await transporter.sendMail({
    from: getFromAddress(),
    to,
    subject: `Reminder: ${contestName} (${platform}) starts soon`,
    text: [
      greetingText,
      '',
      `Your ${platform} contest "${contestName}" is starting soon.`,
      `Start Time: ${formattedStart}`,
      url ? `Contest Link: ${url}` : '',
      '',
      'Good luck!',
      '— CodeONE',
    ]
      .filter((line) => line !== undefined)
      .join('\n'),
    html,
  });

  return { delivered: true };
}

async function sendTwoFactorCodeEmail(to, { userName, code }) {
  const transporter = createTransporter();
  if (!transporter) {
    if (process.env.NODE_ENV !== 'test') {
      console.info(`[EmailService] SMTP not configured; 2FA code for ${to}: ${code}`);
    }
    return { delivered: false };
  }

  const greetingText = userName ? `Hi ${userName},` : 'Hi,';
  const safeGreeting = escapeHtml(greetingText);
  const safeCode = escapeHtml(code);

  const html = renderEmailLayout({
    title: 'Your CodeONE verification code',
    preheader: `Your CodeONE sign-in verification code is ${code}.`,
    bodyHtml: `
      <h1 style="margin:0 0 12px;font-size:20px;font-weight:700;color:#0f172a;">Two-Factor Verification</h1>
      <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#334155;">
        ${safeGreeting}
      </p>
      <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#334155;">
        Use the 6-digit verification code below to complete your sign-in to CodeONE. This code expires in <strong>5 minutes</strong>.
      </p>
      <div style="margin:20px 0;padding:16px;text-align:center;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">
        <span style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:28px;font-weight:700;letter-spacing:6px;color:#0f172a;">${safeCode}</span>
      </div>
      <p style="margin:0;font-size:13px;line-height:1.5;color:#64748b;">
        If you did not attempt to sign in, please reset your password immediately.
      </p>
    `,
  });

  await transporter.sendMail({
    from: getFromAddress(),
    to,
    subject: `${code} is your CodeONE verification code`,
    text: [
      greetingText,
      '',
      `Your CodeONE verification code is: ${code}`,
      'This code expires in 5 minutes.',
      '',
      'If you did not attempt to sign in, please reset your password immediately.',
    ].join('\n'),
    html,
  });

  return { delivered: true };
}

module.exports = {
  sendPasswordResetEmail,
  sendContestReminderEmail,
  sendTwoFactorCodeEmail,
};
