import { jest } from '@jest/globals';
import { creaServizioEmail } from '../../src/services/email.js';

test('con SMTP configurato invia il link di conferma al destinatario', async () => {
  const sendMail = jest.fn().mockResolvedValue({});
  const email = creaServizioEmail({
    trasporto: { sendMail },
    mittente: 'Canopia <no-reply@example.com>',
    frontendUrl: 'https://canopia-org.github.io/canopia/',
  });
  await email.inviaConferma('anna@example.com', 'abc');
  const messaggio = sendMail.mock.calls[0][0];
  expect(messaggio).toMatchObject({
    to: 'anna@example.com',
    from: 'Canopia <no-reply@example.com>',
  });
  expect(messaggio.text).toContain('https://canopia-org.github.io/canopia/#/conferma?token=abc');
});
