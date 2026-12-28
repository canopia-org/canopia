import nodemailer from 'nodemailer';
import config from '../config/index.js';

// Senza SMTP (ADR-15, fornitore da scegliere) il messaggio viene solo scritto nel log.
const trasportoLog = {
  async sendMail({ to, text }) {
    console.info(`[email non inviata, SMTP non configurato] a: ${to}\n${text}`);
  },
};

export function creaServizioEmail({ trasporto, mittente, frontendUrl }) {
  const base = frontendUrl.replace(/\/$/, '');
  return {
    async inviaConferma(destinatario, token) {
      await trasporto.sendMail({
        from: mittente,
        to: destinatario,
        subject: 'Conferma il tuo account Canopia',
        text: `Per attivare il profilo apri questo link entro 24 ore:\n${base}/#/conferma?token=${token}\n\nSe non hai richiesto tu la registrazione, ignora questo messaggio.`,
      });
    },
  };
}

export default creaServizioEmail({
  trasporto: config.smtpUrl ? nodemailer.createTransport(config.smtpUrl) : trasportoLog,
  mittente: config.emailMittente,
  frontendUrl: config.frontendUrl,
});
