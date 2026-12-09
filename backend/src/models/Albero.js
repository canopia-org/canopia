import mongoose from 'mongoose';

const { Schema } = mongoose;

const geoPointSchema = new Schema(
  {
    type: { type: String, enum: ['Point'], required: true, default: 'Point' },
    coordinates: {
      type: [Number],
      required: true,
      validate: {
        validator: (v) => Array.isArray(v) && v.length === 2,
        message: 'Le coordinate GeoJSON Point devono avere esattamente [lon, lat]',
      },
    },
  },
  { _id: false },
);

const alberoSchema = new Schema(
  {
    codice: { type: String, required: true, trim: true },
    specieId: { type: Schema.Types.ObjectId, ref: 'Specie', required: true },
    misure: {
      altezza: { type: Number, min: 0 },
      diametroTronco: { type: Number, min: 0 },
      diametroChioma: { type: Number, min: 0 },
    },
    tipologiaArea: { type: String, trim: true },
    circoscrizione: { type: String, required: true, trim: true },
    posizione: { type: geoPointSchema, required: true },
    annoImpianto: { type: Number, min: 1500 },
    servitoDaImpianto: { type: Boolean, default: false },
    stato: {
      type: String,
      enum: ['vivo', 'abbattuto', 'non_piu_nel_censimento'],
      default: 'vivo',
      required: true,
    },
    benefici: {
      co2Stoccata: { type: Number },
      co2AnnuaAssorbita: { type: Number },
      pmRimosso: { type: Number },
      areaOmbra: { type: Number },
      modello: { type: String },
      incertezzaPerc: { type: Number },
      calcolatoIl: { type: Date },
    },
    stress: {
      valore: { type: Number, min: 0, max: 100 },
      fattori: { type: Schema.Types.Mixed },
      rinviabile: { type: Boolean, default: false },
      calcolatoIl: { type: Date },
    },
    ultimaAnnaffiatura: { type: Date },
  },
  { collection: 'alberi', timestamps: true },
);

alberoSchema.index({ codice: 1 }, { unique: true });
alberoSchema.index({ posizione: '2dsphere' });
alberoSchema.index({ circoscrizione: 1, specieId: 1 });
alberoSchema.index({ 'stress.valore': 1 });

export default mongoose.model('Albero', alberoSchema);
