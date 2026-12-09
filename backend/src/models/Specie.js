import mongoose from 'mongoose';

const { Schema } = mongoose;

const specieSchema = new Schema(
  {
    nomeScientifico: { type: String, required: true, trim: true },
    nomeComune: { type: String, required: true, trim: true },
    genere: { type: String, required: true, trim: true },
    descrizione: { type: String, default: '' },
    coefficienti: {
      versione: { type: String },
      a: { type: Number },
      b: { type: Number },
      extra: { type: Schema.Types.Mixed },
    },
  },
  { collection: 'specie', timestamps: true },
);

specieSchema.index({ nomeScientifico: 1 }, { unique: true });
specieSchema.index({ genere: 1 });

export default mongoose.model('Specie', specieSchema);
