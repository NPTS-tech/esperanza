// Runs once when the Next.js server starts.
export async function register() {
    if (process.env.NEXT_RUNTIME !== "nodejs") return;
    const [{ bootstrap_initial_admin }, { start_reminder_scheduler }] = await Promise.all([
        import("@/lib/bootstrap_admin"),
        import("@/lib/reminders"),
    ]);
    await bootstrap_initial_admin().catch((error) =>
        console.error("Bootstrap admin failed:", error),
    );
    start_reminder_scheduler();
}
