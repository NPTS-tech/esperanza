// Self-check for user_cleanup_ops / is_last_admin. Run against a throwaway DB:
//   DATABASE_URL=file:/tmp/d.db pnpm exec prisma migrate deploy
//   DATABASE_URL=file:/tmp/d.db pnpm exec tsx src/lib/delete_user.check.ts
import assert from "node:assert";
import { db } from "@/lib/db";
import { is_last_admin, user_cleanup_ops } from "@/lib/delete_user";

async function main() {
    const now = Date.now();
    const mk = (name: string, role = "USER") =>
        db.user.create({ data: { name, email: `${name}-${now}@x.test`, role } });
    const provider = await mk("provider", "PROVIDER");
    const other = await mk("other");
    const cat = await db.eventCategory.create({
        data: { slug: `del-${now}`, name_en: "X", name_es: "X", color: "#000000", emoji: "x" },
    });
    const event = await db.event.create({
        data: {
            title_en: "T", title_es: "T", description_en: "d", description_es: "d",
            location_name: "Park", latitude: 0, longitude: 0, category_id: cat.id,
            start_time: new Date(now), end_time: new Date(now + 3600000),
            provider_id: provider.id, status: "APPROVED",
        },
    });
    await db.rsvp.create({ data: { user_id: other.id, event_id: event.id } });
    await db.analyticsEvent.create({ data: { user_id: provider.id, event_type: "x" } });
    await db.demographics.create({
        data: {
            user_id: provider.id, age_band: "x", county_of_residence: "x", primary_language: "x",
            race: "x", gender: "x", county: "x",
        },
    });
    await db.announcement.create({
        data: { title_en: "a", title_es: "a", body_en: "b", body_es: "b", author_id: provider.id },
    });

    await db.$transaction([...user_cleanup_ops(provider.id), db.user.delete({ where: { id: provider.id } })]);

    assert.equal(await db.user.count({ where: { id: provider.id } }), 0);
    assert.equal(await db.event.count({ where: { id: event.id } }), 0);
    assert.equal(await db.rsvp.count({ where: { event_id: event.id } }), 0);
    assert.equal(await db.analyticsEvent.count({ where: { user_id: provider.id } }), 0);
    assert.equal(await db.demographics.count({ where: { user_id: provider.id } }), 0);
    assert.equal(await db.announcement.count({ where: { author_id: provider.id } }), 0);
    assert.ok(await db.user.findUnique({ where: { id: other.id } }), "other user survives");

    // Last-admin guard: only blocks when no other ADMIN would remain (fresh DB has none).
    const admin = await mk("admin", "ADMIN");
    assert.equal(await is_last_admin(admin.id), true, "needs a fresh DB with no other ADMIN");
    assert.equal(await is_last_admin(other.id), false);
    await mk("admin2", "ADMIN");
    assert.equal(await is_last_admin(admin.id), false);
    console.log("delete_user check OK");
}

main().finally(() => db.$disconnect());
