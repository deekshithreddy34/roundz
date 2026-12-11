import nodemailer from "nodemailer";

/**
 * Sends email through a Gmail account: GMAIL_USER (the address) and GMAIL_APP_PASSWORD (a Google
 * "app password", not the account password). Gmail allows roughly 500 messages a day.
 * Without them, outside production, the email is printed to the server log so local sign-in still works.
 */
const user = process.env.GMAIL_USER;
const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "");
const transport = user && pass ? nodemailer.createTransport({ service: "gmail", auth: { user, pass } }) : null;

export const emailConfigured = () => transport !== null;

type Mail = { to: string; subject: string; text: string; html: string };

/** Swappable in tests. */
export const mailer = {
  send: async (mail: Mail) => {
    if (transport) {
      await transport.sendMail({ from: `Roundz <${user}>`, ...mail });
      return;
    }
    if (process.env.NODE_ENV === "production") throw new Error("Email isn't set up (GMAIL_USER / GMAIL_APP_PASSWORD)");
    console.log(`[email] to ${mail.to}: ${mail.subject}\n${mail.text}`);
  },
};

export function signInCodeEmail(to: string, code: string): Mail {
  return {
    to,
    subject: `${code} is your Roundz sign-in code`,
    text: `Your Roundz sign-in code is ${code}\n\nIt works for 10 minutes. If you didn't ask for it, you can ignore this email.`,
    html: `<div style="font-family:Georgia,serif;max-width:420px;margin:auto;padding:24px;color:#1f2a33">
<p style="font-size:15px">Your Roundz sign-in code is</p>
<p style="font-size:34px;letter-spacing:8px;font-weight:bold;margin:12px 0">${code}</p>
<p style="font-size:13px;color:#667">It works for 10 minutes. If you didn't ask for it, you can ignore this email.</p>
</div>`,
  };
}
