import mongoose from 'mongoose';

const { Schema } = mongoose;

const interventoSchema = new Schema(
  {
    alberoId: { type: Schema.Types.ObjectId, ref: 'Albero', required: true },
    tipo: {
      type: String,
      enum: [
        'potatura',
        'controllo_fitosanitario',
        'irrigazione',
        'abbattimento',
        'nuova_piantumazione',
      ],
      required: true,
    },
    stato: {
      type: String,
      enum: ['pianificato', 'svolto', 'annullato'],
      default: 'pianificato',
      required: true,
    },
    dataPrevista: { type: Date },
    dataEsecuzione: { type: Date },
    esito: { type: String, trim: true },
    squadra: { type: String, trim: true },
    autoreId: { type: Schema.Types.ObjectId, ref: 'Utente', required: true },
  },
  { collection: 'interventi', timestamps: true },
);

interventoSchema.index({ alberoId: 1, dataEsecuzione: -1 });
interventoSchema.index({ squadra: 1, dataPrevista: 1 });

export default mongoose.model('Intervento', interventoSchema);
