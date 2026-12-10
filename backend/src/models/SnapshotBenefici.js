import mongoose from 'mongoose';

const { Schema } = mongoose;

const snapshotBeneficiSchema = new Schema(
  {
    area: { type: String, required: true, trim: true },
    anno: { type: Number, required: true, min: 2000 },
    indicatori: { type: Schema.Types.Mixed, required: true },
    modelloVersione: { type: String, required: true, trim: true },
  },
  { collection: 'snapshotBenefici', timestamps: true },
);

snapshotBeneficiSchema.index({ area: 1, anno: 1 }, { unique: true });

export default mongoose.model('SnapshotBenefici', snapshotBeneficiSchema);
