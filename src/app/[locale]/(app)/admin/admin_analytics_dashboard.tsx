"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, AlertCircle, Ticket, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Link } from "@/i18n/routing";
import {
    ANALYTICS_PERIOD_OPTIONS,
    build_period_search_params,
    DemographicsAnalyticsPanel,
    type AnalyticsPeriod,
    type DemographicsAnalyticsData,
} from "@/components/demographics_analytics_panel";

type ApiEvent = {
    id: string;
    _count: { rsvps: number };
    status: string;
};

type PaginatedEventsResponse = {
    events: ApiEvent[];
    pagination: { total: number };
};

export type AdminAnalyticsDashboardProps = {
    total_events: string;
    pending_approvals: string;
    total_rsvps: string;
    loading_events: string;
    error_loading_events: string;
    retry: string;
};

const PERIOD_LABELS: Record<AnalyticsPeriod, string> = {
    week: "Last 7 Days",
    month: "Last 30 Days",
    year: "Last 365 Days",
    all: "All Time",
};

export function AdminAnalyticsDashboard(props: AdminAnalyticsDashboardProps) {
    const t_admin = useTranslations("Admin");
    const t_events = useTranslations("Events");
    const [period, set_period] = useState<AnalyticsPeriod>("all");
    const [total_events_count, set_total_events_count] = useState(0);
    const [pending_count, set_pending_count] = useState(0);
    const [total_rsvp_sum, set_total_rsvp_sum] = useState(0);
    const [loading, set_loading] = useState(true);
    const [error, set_error] = useState<string | null>(null);
    const [demographics, set_demographics] = useState<DemographicsAnalyticsData | null>(null);
    const [demographics_loading, set_demographics_loading] = useState(true);
    const [demographics_error, set_demographics_error] = useState<string | null>(null);

    const fetch_stats = useCallback(async () => {
        set_loading(true);
        set_error(null);
        try {
            const [all_res, pending_res] = await Promise.all([
                fetch("/api/events?page=1&limit=100", { cache: "no-store" }),
                fetch("/api/events?page=1&limit=100&status=PENDING", { cache: "no-store" }),
            ]);
            if (!all_res.ok || !pending_res.ok) {
                throw new Error("Failed to fetch");
            }
            const all_data = (await all_res.json()) as PaginatedEventsResponse;
            const pending_data = (await pending_res.json()) as PaginatedEventsResponse;
            set_total_events_count(all_data.pagination.total);
            set_pending_count(pending_data.pagination.total);
            const sum = all_data.events.reduce((s, e) => s + e._count.rsvps, 0);
            set_total_rsvp_sum(sum);
        } catch {
            set_error(props.error_loading_events);
        } finally {
            set_loading(false);
        }
    }, [props.error_loading_events]);

    const fetch_demographics = useCallback(async () => {
        set_demographics_loading(true);
        set_demographics_error(null);
        try {
            const query = build_period_search_params(period).toString();
            const res = await fetch(
                query ? `/api/analytics/demographics?${query}` : "/api/analytics/demographics",
                { cache: "no-store" },
            );
            if (!res.ok) throw new Error("Failed to fetch demographic analytics");
            set_demographics((await res.json()) as DemographicsAnalyticsData);
        } catch {
            set_demographics_error(t_events("analytics_demographics_error"));
        } finally {
            set_demographics_loading(false);
        }
    }, [period, t_events]);

    useEffect(() => {
        void fetch_stats();
    }, [fetch_stats]);

    useEffect(() => {
        void fetch_demographics();
    }, [fetch_demographics]);

    const demographics_export_href = useMemo(() => {
        const query = build_period_search_params(period).toString();
        return query
            ? `/api/analytics/demographics/export?${query}`
            : "/api/analytics/demographics/export";
    }, [period]);

    const activity_export_href = useMemo(() => {
        const params = build_period_search_params(period);
        params.set("type", "activity");
        return `/api/analytics/demographics/export?${params.toString()}`;
    }, [period]);

    if (loading) {
        return (
            <div
                className="card p-4 text-sm"
                style={{ color: "var(--color-text-secondary)" }}
            >
                {props.loading_events}
            </div>
        );
    }

    if (error) {
        return (
            <div className="card p-4 flex items-center justify-between gap-3">
                <p className="text-sm" style={{ color: "var(--color-danger)" }}>
                    {error}
                </p>
                <Button size="sm" variant="secondary" onClick={fetch_stats}>
                    {props.retry}
                </Button>
            </div>
        );
    }

    return (
        <div className="space-y-6 pb-8">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Link href="/events" className="no-underline block">
                    <div className="card p-4" style={{ cursor: "pointer" }}>
                        <div className="flex items-center gap-3">
                            <CalendarDays
                                size={20}
                                style={{ color: "var(--color-secondary)" }}
                            />
                            <div>
                                <p
                                    className="text-xs font-medium"
                                    style={{ color: "var(--color-text-secondary)" }}
                                >
                                    {props.total_events}
                                </p>
                                <p
                                    className="text-xl font-bold"
                                    style={{ color: "var(--color-text)" }}
                                >
                                    {total_events_count}
                                </p>
                            </div>
                        </div>
                    </div>
                </Link>
                <Link href="/admin/events" className="no-underline block">
                    <div className="card p-4" style={{ cursor: "pointer" }}>
                        <div className="flex items-center gap-3">
                            <AlertCircle size={20} style={{ color: "var(--color-warning)" }} />
                            <div>
                                <p
                                    className="text-xs font-medium"
                                    style={{ color: "var(--color-text-secondary)" }}
                                >
                                    {props.pending_approvals}
                                </p>
                                <p
                                    className="text-xl font-bold"
                                    style={{ color: "var(--color-text)" }}
                                >
                                    {pending_count}
                                </p>
                            </div>
                        </div>
                    </div>
                </Link>
                <div className="card p-4">
                    <div className="flex items-center gap-3">
                        <Ticket size={20} style={{ color: "var(--color-accent)" }} />
                        <div>
                            <p
                                className="text-xs font-medium"
                                style={{ color: "var(--color-text-secondary)" }}
                            >
                                {props.total_rsvps}
                            </p>
                            <p
                                className="text-xl font-bold"
                                style={{ color: "var(--color-text)" }}
                            >
                                {total_rsvp_sum}
                            </p>
                        </div>
                    </div>
                </div>
                <div className="card p-4">
                    <div className="flex items-center gap-3">
                        <Users size={20} style={{ color: "var(--color-primary)" }} />
                        <div>
                            <p
                                className="text-xs font-medium"
                                style={{ color: "var(--color-text-secondary)" }}
                            >
                                {t_admin("total_residents")}
                            </p>
                            <p
                                className="text-xl font-bold"
                                style={{ color: "var(--color-text)" }}
                            >
                                {demographics?.summary.total_residents ?? "—"}
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-lg font-semibold" style={{ color: "var(--color-text)" }}>
                        {t_events("analytics_demographics_title")}
                    </h2>
                    <p className="text-xs" style={{ color: "var(--color-text-secondary)" }}>
                        {t_admin("residents_anonymized_note")}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <label
                        htmlFor="admin-analytics-period"
                        className="text-xs font-semibold uppercase tracking-wider"
                        style={{ color: "var(--color-text-secondary)" }}
                    >
                        Time Range:
                    </label>
                    <Select
                        id="admin-analytics-period"
                        value={period}
                        onChange={(e) => set_period(e.target.value as AnalyticsPeriod)}
                        className="min-w-35"
                    >
                        {ANALYTICS_PERIOD_OPTIONS.map((option) => (
                            <option key={option} value={option}>
                                {PERIOD_LABELS[option]}
                            </option>
                        ))}
                    </Select>
                </div>
            </div>

            <DemographicsAnalyticsPanel
                demographics={demographics}
                loading={demographics_loading}
                error={demographics_error}
                export_href={demographics_export_href}
                activity_export_href={activity_export_href}
                is_admin
            />
        </div>
    );
}
