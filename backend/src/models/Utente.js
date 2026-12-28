import mongoose from 'mongoose';

const { Schema } = mongoose;

const utenteSchema = new Schema(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    hashPassword: { type: String, required: true },
    nome: { type: String, required: true, trim: true },
    cognome: { type: String, required: true, trim: true },
    ruolo: {
      type: String,
      enum: ['cittadino', 'tecnico', 'pianificatore', 'amministratore'],
      default: 'cittadino',
      required: true,
    },
    stato: {
      type: String,
      enum: ['in_attesa', 'attivo', 'disattivato'],
      default: 'in_attesa',
      required: true,
    },
    // Impronta SHA-256 del token inviato per email
    tokenConferma: { type: String, default: null },
    scadenzaConferma: { type: Date, default: null },
  },
  { collection: 'utenti', timestamps: true },
);

utenteSchema.index({ email: 1 }, { unique: true });

export default mongoose.model('Utente', utenteSchema);
