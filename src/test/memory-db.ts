import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { afterAll, beforeAll, beforeEach } from "vitest";
import { connectToDatabase } from "@/lib/db";

/** Runs the test file against a fresh in-memory MongoDB and empties it before each test. */
export function setupMemoryDatabase() {
  let server: MongoMemoryServer;

  beforeAll(async () => {
    server = await MongoMemoryServer.create();
    process.env.MONGODB_URI = server.getUri();
    globalThis.mongooseConnection = undefined;
    await connectToDatabase();
  }, 120_000);

  afterAll(async () => {
    await mongoose.disconnect();
    await server?.stop();
  });

  beforeEach(async () => {
    await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
    await Promise.all(Object.values(mongoose.models).map((model) => model.deleteMany({})));
  });
}
