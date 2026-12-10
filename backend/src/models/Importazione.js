import mongoose from 'mongoose';

const { Schema } = mongoose;

const importazioneSchema = new Schema(
  {
    fonte: {
      type: String,
      enum: ['censimento', 'meteo', 'rete', 'circoscrizioni'],
      required: true,
    },
    inizio: { type: Date, required: true, default: Date.now },
    fine: { type: Date, default: null },
    esito: {
      type: String,
      enum: ['in_corso', 'completata', 'fallita', 'parziale'],
      default: 'in_corso',
      required: true,
    },
    letti: { type: Number, min: 0, default: 0 },
    scartati: { type: Number, min: 0, default: 0 },
    errori: [{ type: String }],
  },
  { collection: 'importazioni', timestamps: true },
);

importazioneSchema.index({ fonte: 1, inizio: -1 });

export default mongoose.model('Importazione', importazioneSchema);
