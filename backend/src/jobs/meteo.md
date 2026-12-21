# Aggiornamento meteo per Trento

Con MongoDB configurato, avvia una sola istanza con `npm run worker -w backend`.
Esegue subito un aggiornamento e poi ogni tre ore allo scoccare delle 00, 03, 06, 09, 12, 15, 18 e 21 UTC.
Per consultare l'ultima importazione completata esegui `npm run worker -w backend -- --stato`.
Il campo `obsoleto` vale true se manca un aggiornamento riuscito o sono trascorse più di sei ore (BR22).

Le [previsioni di meteo.report](https://meteo.report/open_data/forecasts/trentino.json)
e le [osservazioni di Meteotrentino](https://dati.trentino.it/it/dataset/dati-recenti-delle-stazioni-meteo)
forniscono temperatura in °C e pioggia in mm. Le stazioni sono Trento Laste (T0129)
e Roncafort (T0135). Gli orari privi di offset sono interpretati in Europe/Rome.
L'umidità non è presente nelle fasce previsionali verificate e resta assente.

Ogni tentativo registra un esito in importazioni. Se una fonte fallisce, il worker
non scrive misure e riprova dopo 15 minuti fino a tre volte. Le scritture MongoDB
non sono transazionali. Ripetere la stessa acquisizione aggiorna le misure per tipo,
stazione e istante. Il calcolo dello stress idrico è previsto in T-12.
