const nodemailer = require('nodemailer');

function createTransporter() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return null;
  }
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

async function sendPasswordResetEmail(to, resetUrl) {
  const transporter = createTransporter();
  if (!transporter) {
    if (process.env.NODE_ENV !== 'test') {
      console.info(`[EmailService] SMTP not configured; password reset link for ${to}: ${resetUrl}`);
    }
    return { delivered: false };
  }

  await transporter.sendMail({
    from: process.env.EMAIL_FROM || 'no-reply@codeone.dev',
    to,
    subject: 'Reset your CodeONE password',
    text: `Reset your CodeONE password using this link (expires in 15 minutes): ${resetUrl}`,
    html: `<p>Reset your CodeONE password using the link below (expires in 15 minutes):</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
  });

  return { delivered: true };
}

module.exports = {
  sendPasswordResetEmail,
};
