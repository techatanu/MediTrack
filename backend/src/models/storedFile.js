import mongoose from 'mongoose';

// Private Cloudinary asset; see services/fileStorage.js.
const storedFileSchema = new mongoose.Schema(
  {
    publicId: { type: String, required: true },
    resourceType: { type: String, required: true },
    deliveryType: { type: String, required: true },
    format: String,
    mimeType: String,
    bytes: Number,
  },
  { _id: false }
);

export default storedFileSchema;
