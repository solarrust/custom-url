import mongoose from "mongoose";

declare global {
  // Survives hot reloads in dev and warm starts on serverless.
  var mongooseConnection: Promise<typeof mongoose> | undefined;
}

/** Opens one shared connection and reuses it for every request. */
export function connectToDatabase(): Promise<typeof mongoose> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is not set");
  }

  globalThis.mongooseConnection ??= mongoose.connect(uri).catch((error) => {
    globalThis.mongooseConnection = undefined;
    throw error;
  });

  return globalThis.mongooseConnection;
}
