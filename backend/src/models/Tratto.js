import mongoose from 'mongoose';

const { Schema } = mongoose;

const lineStringSchema = new Schema(
  {
    type: { type: String, enum: ['LineString'], required: true, default: 'LineString' },
    coordinates: {
      type: [[Number]],
      required: true,
      validate: {
        validator: (v) => Array.isArray(v) && v.length >= 2,
        message: 'LineString richiede almeno 2 coppie di coordinate',
      },
    },
  },
  { _id: false },
);

const trattoSchema = new Schema(
  {
    geometria: { type: lineStringSchema, required: true },
    lunghezza: { type: Number, required: true, min: 0 },
    tipo: {
      type: String,
      enum: ['pedonale', 'ciclabile'],
      required: true,
    },
    circoscrizione: { type: String, trim: true },
    ombra: {
      type: Map,
      of: {
        type: Map,
        of: Number,
      },
      default: () => new Map(),
    },
  },
  { collection: 'tratti', timestamps: true },
);

trattoSchema.index({ geometria: '2dsphere' });

export default mongoose.model('Tratto', trattoSchema);
