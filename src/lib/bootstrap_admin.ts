import { hashPassword } from "better-auth/crypto";
import { z } from "zod";
import { db } from "@/lib/db";

const email_schema = z.string().trim().toLowerCase().email();

/**
 * Idempotently (i love this word) ensures at least one ADMIN account exists when configured via
 * environment variables (`BOOTSTRAP_ADMIN_EMAIL` + `BOOTSTRAP_ADMIN_PASSWORD_HASH`
 * or `BOOTSTRAP_ADMIN_PASSWORD`).
 *
 * Once any user with `role = "ADMIN"` exists in the database, this is a no-op.
 */
export async function bootstrap_initial_admin(
    env: Record<string, string | undefined> = process.env,
): Promise<boolean> {
    const raw_email = env.BOOTSTRAP_ADMIN_EMAIL?.trim();
    if (!raw_email) return false;

    const parsed_email = email_schema.safeParse(raw_email);
    if (!parsed_email.success) {
        console.error("Bootstrap admin: BOOTSTRAP_ADMIN_EMAIL is not a valid email address");
        return false;
    }
    const email = parsed_email.data;

    const provided_hash = env.BOOTSTRAP_ADMIN_PASSWORD_HASH?.trim();
    const provided_password = env.BOOTSTRAP_ADMIN_PASSWORD;

    if (!provided_hash && !provided_password) {
        console.warn(
            "Bootstrap admin: BOOTSTRAP_ADMIN_EMAIL is set, but neither BOOTSTRAP_ADMIN_PASSWORD_HASH nor BOOTSTRAP_ADMIN_PASSWORD is set; skipping",
        );
        return false;
    }

    if (!provided_hash && provided_password && provided_password.length < 8) {
        console.error("Bootstrap admin: BOOTSTRAP_ADMIN_PASSWORD must be at least 8 characters");
        return false;
    }

    // Fast path: avoid hashing on every boot once an admin already exists.
    if ((await db.user.count({ where: { role: "ADMIN" } })) > 0) {
        return false;
    }

    const password_hash = provided_hash || (await hashPassword(provided_password!));
    const base_username = env.BOOTSTRAP_ADMIN_USERNAME || "admin";

    const created = await db.$transaction(async (tx) => {
        if ((await tx.user.count({ where: { role: "ADMIN" } })) > 0) {
            return false;
        }

        const existing_by_email = await tx.user.findUnique({
            where: { email },
            select: { id: true },
        });

        if (existing_by_email) {
            // do nothing if the email already exists. 
            console.log(`${email} already exists`)
            return false;
        }

        let username = base_username;
        if (await tx.user.findUnique({ where: { username }, select: { id: true } })) {
            username = `${base_username}_${Date.now().toString(36)}`.slice(0, 50);
        }

        const user = await tx.user.create({
            data: {
                name: username,
                username,
                email,
                emailVerified: true,
                role: "ADMIN",
                language_pref: "en",
                share_with_providers: false,
            },
            select: { id: true },
        });

        await tx.account.create({
            data: {
                accountId: user.id,
                providerId: "credential",
                userId: user.id,
                password: password_hash,
            },
        });

        return true;
    });

    if (created) {
        console.log(`Bootstrap admin: created initial ADMIN account (${email})`);
    }
    return created;
}
