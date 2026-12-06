import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { LIMITS } from './constants.js';

const userSchema = new Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [LIMITS.nameMin, `Name must be at least ${LIMITS.nameMin} characters`],
      maxlength: [LIMITS.nameMax, `Name must be at most ${LIMITS.nameMax} characters`],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true, // creates a unique index; duplicates surface as a 409
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address'],
    },
    passwordHash: {
      type: String,
      required: true,
      select: false, // never loaded unless explicitly asked for (login only)
    },
    /** Per-user sequence used to give issues friendly numbers (TRI-1, TRI-2, …). */
    issueCounter: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

export type User = InferSchemaType<typeof userSchema>;
export type UserDocument = HydratedDocument<User>;

export const UserModel = model('User', userSchema);

/** The only shape of a user that ever leaves the API. */
export function toPublicUser(user: { _id: unknown; name: string; email: string; createdAt: Date }) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
}
