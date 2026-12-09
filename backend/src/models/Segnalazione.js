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

const segnalazioneSchema = new Schema(
  {
    autoreId: { type: Schema.Types.ObjectId, ref: 'Utente', required: true },
    testo: { type: String, required: true, trim: true },
    foto: [{ type: String }],
    posizione: { type: geoPointSchema, required: true },
    alberoId: { type: Schema.Types.ObjectId, ref: 'Albero', default: null },
    categoria: { type: String, trim: true },
    priorita: {
      type: String,
      enum: ['bassa', 'media', 'alta'],
    },
    proposta: {
      categoria: { type: String },
      priorita: { type: String, enum: ['bassa', 'media', 'alta'] },
      alberoId: { type: Schema.Types.ObjectId, ref: 'Albero' },
      confidenza: { type: Number, min: 0, max: 1 },
    },
    confermata: { type: Boolean, default: false },
    stato: {
      type: String,
      enum: ['ricevuta', 'collegata', 'confermata', 'in_lavorazione', 'chiusa', 'respinta'],
      default: 'ricevuta',
      required: true,
    },
    collegataA: { type: Schema.Types.ObjectId, ref: 'Segnalazione', default: null },
    storicoStati: [
      {
        stato: {
          type: String,
          enum: ['ricevuta', 'collegata', 'confermata', 'in_lavorazione', 'chiusa', 'respinta'],
          required: true,
        },
        data: { type: Date, default: Date.now },
        autoreId: { type: Schema.Types.ObjectId, ref: 'Utente' },
        motivazione: { type: String },
      },
    ],
  },
  { collection: 'segnalazioni', timestamps: true },
);

segnalazioneSchema.index({ posizione: '2dsphere' });
segnalazioneSchema.index({ alberoId: 1, categoria: 1, stato: 1 });

export default mongoose.model('Segnalazione', segnalazioneSchema);
