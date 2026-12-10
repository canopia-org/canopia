import mongoose from 'mongoose';

const { Schema } = mongoose;

const meteoSchema = new Schema(
  {
    istante: { type: Date, required: true },
    tipo: {
      type: String,
      enum: ['osservazione', 'previsione'],
      required: true,
    },
    temperatura: { type: Number },
    umidita: { type: Number, min: 0, max: 100 },
    pioggia: { type: Number, min: 0 },
    fonte: { type: String, required: true, trim: true },
    stazione: { type: String, trim: true },
  },
  { collection: 'meteo', timestamps: true },
);

meteoSchema.index({ tipo: 1, istante: -1 });

export default mongoose.model('Meteo', meteoSchema);
