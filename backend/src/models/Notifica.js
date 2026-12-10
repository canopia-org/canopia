import mongoose from 'mongoose';

const { Schema } = mongoose;

const notificaSchema = new Schema(
  {
    utenteId: { type: Schema.Types.ObjectId, ref: 'Utente', required: true },
    tipo: { type: String, required: true, trim: true },
    testo: { type: String, required: true, trim: true },
    letta: { type: Boolean, required: true, default: false },
    creataIl: { type: Date, default: Date.now },
  },
  { collection: 'notifiche', timestamps: true },
);

notificaSchema.index({ utenteId: 1, letta: 1 });

export default mongoose.model('Notifica', notificaSchema);
