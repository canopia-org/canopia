# Importazione del censimento (T-03)

Dalla radice del repository, genera il censimento con `python3 scripts/scarica_alberi.py`.
Scarica il [GeoJSON delle circoscrizioni del Comune di Trento](https://dati.trentino.it/dataset/circoscrizioni-open-data)
in `data/circoscrizioni.geojson`. Servono Polygon o MultiPolygon in WGS84, longitudine prima della latitudine.
I file di lavoro restano fuori da Git.

Per verificare senza connettersi al database esegui

```sh
node backend/src/jobs/importa-censimento.js
```

Usa `--campo NOME_CAMPO` per scegliere la proprietà che contiene il nome della circoscrizione.
Con `--alberi FILE` e `--confini FILE` puoi indicare percorsi alternativi.

Dopo aver verificato il riepilogo, con T-02 disponibile e MongoDB configurato, esegui dalla radice

```sh
node --env-file=backend/.env backend/src/jobs/importa-censimento.js --salva
```

Aggiungi `--completo` solo se tutti i tasselli del censimento sono stati scaricati con successo.
Questa opzione marca come assenti le piante vive importate in precedenza e ora mancanti.
Non elimina lo storico. Le scritture avvengono in più passaggi senza transazione. Dopo un errore
controlla il log in `importazioni` e ripeti l'importazione con gli stessi dati.

Il codice interno usa il prefisso TN-OGC- seguito da ogc_fid. Verificarne la stabilità fra edizioni.
Si importano solo le piante vive. Gli altri stati sono conteggiati separatamente e non modificano
lo stato degli alberi già presenti. La data di inserimento non indica l'anno di impianto.
Le misure zero sono trattate come mancanti. I limiti provvisori sono 120 m di altezza,
1500 cm di diametro del tronco e 100 m di diametro della chioma.
