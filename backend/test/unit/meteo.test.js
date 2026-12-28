import { jest } from '@jest/globals';
import { aggiorna, statoMeteo, creaJob } from '../../src/jobs/meteo.js';
const data = '2026-12-20T01:00:00';
const xml = `<datiOggi><temperature><temperatura_aria><data>${data}</data><temperatura>3.3</temperatura></temperatura_aria></temperature><precipitazioni><precipitazione><data>${data}</data><pioggia>0</pioggia></precipitazione></precipitazioni></datiOggi>`;
function contesto() {
  const log = { updateOne: jest.fn() };
  const Meteo = { bulkWrite: jest.fn() };
  const Importazione = { create: jest.fn(async () => log) };
  const scarica = jest.fn(async (url) =>
    url.endsWith('.json')
      ? JSON.stringify({
          start: data,
          180: {
            18000000: { temperature: 5, rain_fall: 4 },
            18000180: { temperature: 6, rain_fall: 0 },
          },
        })
      : xml,
  );
  return { Meteo, Importazione, scarica, log };
}
test('TEST-F11-01 associa stazioni e fasce triorarie con fonte e istante', async () => {
  const ctx = contesto();
  await aggiorna(ctx);
  const ops = ctx.Meteo.bulkWrite.mock.calls[0][0].map((x) => x.updateOne);
  expect(ops).toHaveLength(4);
  expect(ops[1].filter.istante.toISOString()).toBe('2026-12-20T03:00:00.000Z');
  expect(ops[0].update.$set.fonte).toContain('meteo.report');
  expect(ops[2].update.$set).toMatchObject({ temperatura: 3.3, pioggia: 0 });
  expect(ops[2].filter.stazione).not.toBe(ops[3].filter.stazione);
  expect(ops.every((o) => o.upsert)).toBe(true);
  expect(ctx.log.updateOne).toHaveBeenCalledWith(
    expect.objectContaining({ esito: 'completata', letti: 4 }),
  );
});
test.each(['rete', 'xml', 'pioggia'])('TEST-F11-03 errore %s conserva i dati', async (tipo) => {
  const ctx = contesto();
  if (tipo === 'rete') ctx.scarica.mockRejectedValueOnce(new Error('offline'));
  if (tipo === 'xml')
    ctx.scarica
      .mockResolvedValueOnce(
        JSON.stringify({ start: data, 180: { 18000000: { temperature: 1, rain_fall: 0 } } }),
      )
      .mockResolvedValueOnce('<errore/>');
  if (tipo === 'pioggia')
    ctx.scarica.mockResolvedValueOnce(
      JSON.stringify({ start: data, 180: { 18000000: { temperature: 1, rain_fall: -1 } } }),
    );
  await expect(aggiorna(ctx)).rejects.toThrow();
  expect(ctx.Meteo.bulkWrite).not.toHaveBeenCalled();
  expect(ctx.log.updateOne).toHaveBeenCalledWith(expect.objectContaining({ esito: 'fallita' }));
});
test('BR22 considera solo importazioni completate, segnala dati oltre sei ore', async () => {
  const fine = new Date('2026-12-20T00:00:00Z');
  const findOne = jest.fn(() => ({ sort: async () => ({ fine }) }));
  expect(await statoMeteo({ findOne }, new Date('2026-12-20T06:00:01Z'))).toEqual({
    fine,
    obsoleto: true,
  });
  expect(findOne.mock.calls[0][0]).toEqual({ fonte: 'meteo', esito: 'completata' });
});
test('tre ritentativi a intervalli di 15 minuti senza sovrapposizioni', async () => {
  const esegui = jest.fn().mockRejectedValue(new Error('offline'));
  const pausa = jest.fn();
  const job = creaJob(esegui, pausa);
  const p = job();
  await job();
  await expect(p).rejects.toThrow('offline');
  expect(esegui).toHaveBeenCalledTimes(4);
  expect(pausa.mock.calls).toEqual([[900000], [900000], [900000]]);
});
