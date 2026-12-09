import mongoose from 'mongoose';

const { Schema } = mongoose;

const areaGeometrySchema = new Schema(
  {
    type: {
      type: String,
      enum: ['Polygon', 'MultiPolygon'],
      required: true,
    },
    coordinates: {
      type: Schema.Types.Mixed,
      required: true,
    },
  },
  { _id: false },
);

const areaSchema = new Schema(
  {
    nome: { type: String, required: true, trim: true },
    tipo: {
      type: String,
      enum: ['circoscrizione', 'raster_calore', 'raster_impermeabilita', 'raster_copertura'],
      required: true,
    },
    geometria: { type: areaGeometrySchema, required: true },
    valori: { type: Schema.Types.Mixed, default: {} },
    fonte: { type: String, required: true, trim: true },
    data: { type: Date, required: true },
    risoluzione: { type: String, trim: true },
  },
  { collection: 'aree', timestamps: true },
);

areaSchema.index({ geometria: '2dsphere' });

export default mongoose.model('Area', areaSchema);
