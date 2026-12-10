import mongoose from 'mongoose';

const { Schema } = mongoose;

const polygonSchema = new Schema(
  {
    type: { type: String, enum: ['Polygon'], required: true, default: 'Polygon' },
    coordinates: {
      type: [[[Number]]],
      required: true,
    },
  },
  { _id: false },
);

const alberoVirtualeSchema = new Schema(
  {
    specieId: { type: Schema.Types.ObjectId, ref: 'Specie', required: true },
    posizione: {
      type: {
        type: String,
        enum: ['Point'],
        required: true,
        default: 'Point',
      },
      coordinates: {
        type: [Number],
        required: true,
        validate: {
          validator: (v) => Array.isArray(v) && v.length === 2,
          message: 'Le coordinate GeoJSON Point devono avere esattamente [lon, lat]',
        },
      },
    },
    altezzaMaturita: { type: Number, min: 0 },
    chiomaMaturita: { type: Number, min: 0 },
  },
  { _id: false },
);

const scenarioSchema = new Schema(
  {
    pianificatoreId: { type: Schema.Types.ObjectId, ref: 'Utente', required: true },
    nome: { type: String, required: true, trim: true },
    area: { type: polygonSchema, required: true },
    alberiVirtuali: { type: [alberoVirtualeSchema], default: [] },
    alberiRimossi: [{ type: Schema.Types.ObjectId, ref: 'Albero' }],
    risultati: { type: Schema.Types.Mixed, default: null },
    creatoIl: { type: Date, default: Date.now },
  },
  { collection: 'scenari', timestamps: true },
);

scenarioSchema.index({ pianificatoreId: 1 });

export default mongoose.model('Scenario', scenarioSchema);
