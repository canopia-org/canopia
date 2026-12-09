import mongoose from 'mongoose';

const { Schema } = mongoose;

const annaffiaturaSchema = new Schema(
  {
    alberoId: { type: Schema.Types.ObjectId, ref: 'Albero', required: true },
    data: { type: Date, required: true, default: Date.now },
    autoreId: { type: Schema.Types.ObjectId, ref: 'Utente', required: true },
    origine: {
      type: String,
      enum: ['tecnico', 'cittadino'],
      required: true,
    },
  },
  { collection: 'annaffiature', timestamps: true },
);

annaffiaturaSchema.index({ alberoId: 1, data: -1 });
annaffiaturaSchema.index({ autoreId: 1, alberoId: 1, data: -1 });

export default mongoose.model('Annaffiatura', annaffiaturaSchema);
