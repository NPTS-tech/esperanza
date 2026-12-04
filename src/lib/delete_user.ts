import { db } from "@/lib/db";

// Rows that reference a user without `onDelete: Cascade` (events they provide,
// announcements they authored, analytics) plus their RSVPs/demographics. Run these
// in a transaction before deleting the user row itself. Shared by the admin
// DELETE /api/users/[id] route and better-auth's self-service deleteUser hook.
export function user_cleanup_ops(id: string) {
    return [
        db.rsvp.deleteMany({ where: { event: { provider_id: id } } }),
        db.event.deleteMany({ where: { provider_id: id } }),
        db.rsvp.deleteMany({ where: { user_id: id } }),
        db.analyticsEvent.deleteMany({ where: { user_id: id } }),
        db.demographics.deleteMany({ where: { user_id: id } }),
        db.announcement.deleteMany({ where: { author_id: id } }),
    ];
}

// True if deleting this user would leave the app with no ADMIN.
export async function is_last_admin(id: string) {
    const user = await db.user.findUnique({ where: { id }, select: { role: true } });
    if (user?.role !== "ADMIN") return false;
    return (await db.user.count({ where: { role: "ADMIN" } })) <= 1;
}
