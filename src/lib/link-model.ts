import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

const linkSchema = new Schema(
  {
    originalUrl: { type: String, required: true, unique: true },
    // Stored with a leading slash (`/talk`) to stay compatible with existing data.
    shortUrl: { type: String, required: true, unique: true },
    visits: { type: Number, default: 0 },
  },
  { timestamps: true, collection: "urls" },
);

export type LinkDocument = InferSchemaType<typeof linkSchema>;

export const Link: Model<LinkDocument> =
  (models.Link as Model<LinkDocument> | undefined) ?? model("Link", linkSchema);
