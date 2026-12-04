import { createHash, randomBytes } from "node:crypto";
import { customAlphabet } from "nanoid";
import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";
import { connectToDatabase } from "./db";

/**
 * Device authorization for the CLI, modelled on RFC 8628:
 * 1. The CLI asks for a device code and shows the user code.
 * 2. The owner opens /cli in the browser, logs in and approves the user code.
 * 3. The CLI polls with the device code and gets a long-lived API token once.
 *
 * Device codes and tokens are stored as SHA-256 hashes: a database leak gives no working secrets.
 */

export const POLL_INTERVAL_SECONDS = 5;
const EXPIRES_IN_SECONDS = 10 * 60;
// The device endpoint is public. Caps on open requests keep it from filling the database.
// The per-address cap stops one client from using up the global one and locking the owner out.
const MAX_PENDING_REQUESTS = 200;
const MAX_PENDING_PER_ADDRESS = 3;

// Consonants only: no look-alike characters and no accidental words.
export const USER_CODE_LENGTH = 8;
const generateUserCode = customAlphabet("BCDFGHJKLMNPQRSTVWXZ", USER_CODE_LENGTH);
const hash = (value: string) => createHash("sha256").update(value).digest("hex");

const deviceAuthorizationSchema = new Schema(
  {
    deviceCodeHash: { type: String, required: true, unique: true },
    userCode: { type: String, required: true, unique: true },
    clientName: { type: String, required: true },
    requestedFrom: String,
    createdAt: { type: Date, default: Date.now },
    status: { type: String, enum: ["pending", "approved", "issuing", "denied"] as const, default: "pending" },
    approvedBy: String,
    lastPolledAt: Date,
    // MongoDB removes expired requests by itself.
    expiresAt: { type: Date, required: true, expires: 0 },
  },
  { collection: "cli_device_authorizations" },
);

const cliTokenSchema = new Schema(
  {
    tokenHash: { type: String, required: true, unique: true },
    email: { type: String, required: true },
    clientName: { type: String, required: true },
    lastUsedAt: Date,
  },
  { collection: "cli_tokens", timestamps: true },
);

type DeviceAuthorizationDocument = InferSchemaType<typeof deviceAuthorizationSchema>;
type CliTokenDocument = InferSchemaType<typeof cliTokenSchema>;

const DeviceAuthorization: Model<DeviceAuthorizationDocument> =
  (models.DeviceAuthorization as Model<DeviceAuthorizationDocument> | undefined) ??
  model("DeviceAuthorization", deviceAuthorizationSchema);

const CliToken: Model<CliTokenDocument> =
  (models.CliToken as Model<CliTokenDocument> | undefined) ?? model("CliToken", cliTokenSchema);

/** `bcdf-ghjk`, `BCDFGHJK`, `BCDF GHJK` → `BCDFGHJK`. */
export function normalizeUserCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z]/g, "");
}

/** `BCDFGHJK` → `BCDF-GHJK`. */
export function formatUserCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

const isDuplicateKey = (error: unknown) => (error as { code?: number } | null)?.code === 11000;

/** Opens a login request, or returns `null` when too many are already waiting. */
export async function startDeviceAuthorization(clientName: string, requestedFrom: string | null = null) {
  await connectToDatabase();

  const address = requestedFrom?.slice(0, 64);
  const open = { status: "pending" as const, expiresAt: { $gt: new Date() } };
  const fromAddress = await DeviceAuthorization.countDocuments({
    ...open,
    requestedFrom: address ?? { $exists: false },
  });
  if (fromAddress >= MAX_PENDING_PER_ADDRESS) return null;

  const pending = await DeviceAuthorization.countDocuments(open);
  if (pending >= MAX_PENDING_REQUESTS) return null;

  const deviceCode = randomBytes(32).toString("base64url");

  for (let attempt = 0; ; attempt++) {
    const userCode = generateUserCode();
    try {
      await DeviceAuthorization.create({
        deviceCodeHash: hash(deviceCode),
        userCode,
        clientName: clientName.slice(0, 100) || "unknown device",
        requestedFrom: address,
        expiresAt: new Date(Date.now() + EXPIRES_IN_SECONDS * 1000),
      });
      return { deviceCode, userCode, expiresIn: EXPIRES_IN_SECONDS, interval: POLL_INTERVAL_SECONDS };
    } catch (error) {
      // Two open requests got the same user code: draw another one.
      if (!isDuplicateKey(error) || attempt >= 2) throw error;
    }
  }
}

/** A request the owner can still approve, or `null`. */
export async function findPendingAuthorization(userCode: string) {
  await connectToDatabase();

  const request = await DeviceAuthorization.findOne({
    userCode: normalizeUserCode(userCode),
    status: "pending",
    expiresAt: { $gt: new Date() },
  }).lean();

  return request
    ? {
        userCode: request.userCode,
        clientName: request.clientName,
        requestedFrom: request.requestedFrom ?? null,
        createdAt: request.createdAt,
      }
    : null;
}

export async function resolveDeviceAuthorization(
  userCode: string,
  decision: { approve: true; email: string } | { approve: false },
): Promise<boolean> {
  await connectToDatabase();

  const update = decision.approve
    ? { status: "approved", approvedBy: decision.email }
    : { status: "denied" };

  const result = await DeviceAuthorization.updateOne(
    { userCode: normalizeUserCode(userCode), status: "pending", expiresAt: { $gt: new Date() } },
    update,
  );
  return result.modifiedCount === 1;
}

export type PollResult =
  | { status: "authorization_pending" | "slow_down" | "expired_token" | "access_denied" }
  | { status: "approved"; token: string; email: string };

export async function pollDeviceAuthorization(deviceCode: string): Promise<PollResult> {
  await connectToDatabase();
  const deviceCodeHash = hash(deviceCode);
  const now = new Date();

  // Hand out the token once: only one poll can move the request from "approved" to "issuing".
  const approved = await DeviceAuthorization.findOneAndUpdate(
    { deviceCodeHash, status: "approved", expiresAt: { $gt: now } },
    { status: "issuing" },
  ).lean();

  if (approved?.approvedBy) {
    try {
      const token = await createToken(approved.approvedBy, approved.clientName);
      await DeviceAuthorization.deleteOne({ deviceCodeHash });
      return { status: "approved", token, email: approved.approvedBy };
    } catch (error) {
      // Keep the approval: the next poll tries again.
      await DeviceAuthorization.updateOne({ deviceCodeHash }, { status: "approved" });
      throw error;
    }
  }

  const request = await DeviceAuthorization.findOneAndUpdate(
    { deviceCodeHash, expiresAt: { $gt: now } },
    { lastPolledAt: now },
  ).lean();

  if (!request) {
    return { status: "expired_token" };
  }

  if (request.status === "denied") {
    await DeviceAuthorization.deleteOne({ deviceCodeHash });
    return { status: "access_denied" };
  }

  const tooSoon =
    request.lastPolledAt && now.getTime() - request.lastPolledAt.getTime() < (POLL_INTERVAL_SECONDS - 1) * 1000;
  return { status: tooSoon ? "slow_down" : "authorization_pending" };
}

async function createToken(email: string, clientName: string): Promise<string> {
  const token = `surl_${randomBytes(32).toString("base64url")}`;
  await CliToken.create({ tokenHash: hash(token), email, clientName });
  return token;
}

/** The email behind a valid token, or `null`. */
export async function verifyToken(token: string): Promise<{ email: string } | null> {
  if (!token.startsWith("surl_")) {
    return null;
  }

  await connectToDatabase();
  const record = await CliToken.findOneAndUpdate(
    { tokenHash: hash(token) },
    { lastUsedAt: new Date() },
  ).lean();

  return record ? { email: record.email } : null;
}

export async function revokeToken(token: string): Promise<boolean> {
  await connectToDatabase();
  const { deletedCount } = await CliToken.deleteOne({ tokenHash: hash(token) });
  return deletedCount === 1;
}
