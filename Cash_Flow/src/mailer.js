import nodemailer from "nodemailer";
import dotenv from "dotenv";

dotenv.config();

const {
  SMTP_HOST,
  SMTP_PORT,
  SMTP_SECURE,
  SMTP_USER,
  SMTP_PASS,
  SMTP_FROM
} = process.env;

const mailConfigured = Boolean(SMTP_HOST);

let transporter = null;

if (mailConfigured) {
  const port = Number(SMTP_PORT) || 587;
  transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: SMTP_SECURE ? SMTP_SECURE === "true" : port === 465,
    auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined
  });
}

export function isMailConfigured() {
  return mailConfigured;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildResetEmailHtml({ resetUrl, expiresInMinutes }) {
  const safeUrl = escapeHtml(resetUrl);
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Reset your Thread password</title>
</head>
<body style="margin:0;padding:0;background:#e6e6e6;font-family:Roboto,Arial,sans-serif;color:#222;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e6e6e6;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 10px 30px rgba(0,0,0,0.08);">
          <tr>
            <td style="background:#323232;padding:22px 28px;">
              <span style="display:inline-block;width:30px;height:30px;border-radius:8px;background:#ffffff;vertical-align:middle;text-align:center;line-height:30px;font-weight:800;color:#323232;font-family:Arial,sans-serif;">≡</span>
              <span style="font-family:Montserrat,Arial,sans-serif;font-weight:800;font-size:22px;color:#ffffff;vertical-align:middle;margin-left:10px;">Thread</span>
            </td>
          </tr>
          <tr>
            <td style="padding:32px 28px;">
              <h1 style="margin:0 0 12px;font-family:Montserrat,Arial,sans-serif;font-size:26px;line-height:1.2;color:#1f1f1f;">Reset your password</h1>
              <p style="margin:0 0 22px;font-size:15px;line-height:1.55;color:#555555;">
                We received a request to reset the password for your Thread account. Click the button below to choose a new password. This link expires in ${escapeHtml(expiresInMinutes)} minutes.
              </p>
              <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 22px;">
                <tr>
                  <td style="border-radius:10px;background:#2f2f2f;">
                    <a href="${safeUrl}" style="display:inline-block;padding:14px 28px;font-family:Roboto,Arial,sans-serif;font-size:13px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#ffffff;text-decoration:none;border-radius:10px;">Reset password</a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#777777;">
                If the button doesn't work, copy and paste this link into your browser:
              </p>
              <p style="margin:0 0 24px;font-size:13px;line-height:1.5;word-break:break-all;">
                <a href="${safeUrl}" style="color:#1f6fd0;">${safeUrl}</a>
              </p>
              <p style="margin:0;padding-top:18px;border-top:1px solid #eeeeee;font-size:12.5px;line-height:1.5;color:#888888;">
                Didn't request a password reset? You can safely ignore this email — your password won't change.
              </p>
            </td>
          </tr>
        </table>
        <p style="margin:18px 0 0;font-size:12px;color:#888888;">Thread · Track your orders, all in one place.</p>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();
}

function buildResetEmailText({ resetUrl, expiresInMinutes }) {
  return [
    "Reset your Thread password",
    "",
    "We received a request to reset the password for your Thread account.",
    `Open this link to choose a new password (expires in ${expiresInMinutes} minutes):`,
    resetUrl,
    "",
    "If you didn't request a password reset, you can safely ignore this email."
  ].join("\n");
}

export async function sendPasswordResetEmail({ to, resetUrl, expiresInMinutes = 30 }) {
  const subject = "Reset your Thread password";

  if (!mailConfigured) {
    console.log(`\n[email:dev] Password reset email for ${to}`);
    console.log(`[email:dev] Reset link (expires in ${expiresInMinutes} min): ${resetUrl}\n`);
    return { delivered: false };
  }

  await transporter.sendMail({
    from: SMTP_FROM || `"Thread" <${SMTP_USER || "no-reply@thread.local"}>`,
    to,
    subject,
    text: buildResetEmailText({ resetUrl, expiresInMinutes }),
    html: buildResetEmailHtml({ resetUrl, expiresInMinutes })
  });

  return { delivered: true };
}
