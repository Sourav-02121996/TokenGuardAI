import "server-only";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { prisma } from "./db";
import { getCurrentUser, type SessionUser } from "./session";

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

// Guard for app pages/actions — redirects to /login if not signed in.
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function createUserWithDefaults(args: {
  name: string;
  email: string;
  password: string;
}) {
  const passwordHash = await hashPassword(args.password);
  return prisma.user.create({
    data: {
      name: args.name,
      email: args.email.toLowerCase(),
      passwordHash,
      settings: { create: {} },
    },
  });
}
