import mongoose from 'mongoose';

const { Schema } = mongoose;

const adozioneSchema = new Schema(
  {
    utenteId: { type: Schema.Types.ObjectId, ref: 'Utente', required: true },
    alberoId: { type: Schema.Types.ObjectId, ref: 'Albero', required: true },
    dataInizio: { type: Date, required: true, default: Date.now },
    attiva: { type: Boolean, required: true, default: true },
    ultimoAvviso: { type: Date, default: null },
  },
  { collection: 'adozioni', timestamps: true },
);

adozioneSchema.index({ utenteId: 1, attiva: 1 });
adozioneSchema.index({ alberoId: 1, attiva: 1 });

export default mongoose.model('Adozione', adozioneSchema);
