"use client";

import { Download } from "lucide-react";
import { useTranslations } from "next-intl";

export interface DemographicBreakdownItem {
  value: string;
  count: number;
  percentage: number;
}

export interface DailyAggregateItem {
  date: string;
  signup_count: number;
  rsvp_count: number;
}

export interface DemographicsAnalyticsData {
  summary: {
    shared_user_count: number;
    shared_rsvp_count: number;
    shared_event_count: number;
    total_event_count: number;
    total_residents: number;
    signups_in_period: number;
    generated_at: string;
    filters: {
      start_date: string | null;
      end_date: string | null;
    };
  };
  breakdowns: {
    race: DemographicBreakdownItem[];
    gender: DemographicBreakdownItem[];
    ethnicity: DemographicBreakdownItem[];
    age_band: DemographicBreakdownItem[];
    marital_status: DemographicBreakdownItem[];
    county_of_residence: DemographicBreakdownItem[];
    employment_status: DemographicBreakdownItem[];
    annual_income_bracket: DemographicBreakdownItem[];
    education_level: DemographicBreakdownItem[];
    primary_language: DemographicBreakdownItem[];
  };
  children: {
    under_5_total: number;
    age_5_to_18_total: number;
    over_18_total: number;
    average_under_5_per_user: number;
    average_5_to_18_per_user: number;
    average_over_18_per_user: number;
  };
  daily_activity: DailyAggregateItem[];
}

export type AnalyticsPeriod = "week" | "month" | "year" | "all";

export const ANALYTICS_PERIOD_OPTIONS: AnalyticsPeriod[] = [
  "week",
  "month",
  "year",
  "all",
];

export function build_period_search_params(period: AnalyticsPeriod) {
  const params = new URLSearchParams();

  if (period === "all") {
    return params;
  }

  const now = new Date();
  const days = period === "week" ? 7 : period === "month" ? 30 : 365;
  const start = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  params.set("start_date", start.toISOString());
  params.set("end_date", now.toISOString());

  return params;
}

const BREAKDOWN_CARD_FIELDS = [
  { key: "race", label_key: "race" },
  { key: "gender", label_key: "gender" },
  { key: "ethnicity", label_key: "ethnicity" },
  { key: "age_band", label_key: "age_band" },
  { key: "county_of_residence", label_key: "county" },
  { key: "employment_status", label_key: "employment_status" },
  { key: "annual_income_bracket", label_key: "annual_income_bracket" },
  { key: "education_level", label_key: "education" },
  { key: "primary_language", label_key: "primary_language" },
  { key: "marital_status", label_key: "marital_status" },
] as const;

type DemographicsAnalyticsPanelProps = {
  demographics: DemographicsAnalyticsData | null;
  loading: boolean;
  error: string | null;
  export_href: string;
  activity_export_href: string;
  is_admin: boolean;
};

export function DemographicsAnalyticsPanel({
  demographics,
  loading,
  error,
  export_href,
  activity_export_href,
  is_admin,
}: DemographicsAnalyticsPanelProps) {
  const t = useTranslations("Events");
  const auth_t = useTranslations("Auth");

  if (error) {
    return (
      <div
        className="p-4 rounded-lg text-sm"
        style={{ background: "#fee2e2", color: "#991b1b" }}
      >
        {error}
      </div>
    );
  }

  if (loading) {
    return (
      <div
        className="text-center py-8"
        style={{ color: "var(--color-text-secondary)" }}
      >
        <p>{t("loading")}</p>
      </div>
    );
  }

  const has_demographics = Boolean(demographics?.summary.shared_user_count);
  const daily_activity = demographics?.daily_activity ?? [];

  return (
    <div className="space-y-6">
      {has_demographics && demographics ? (
        <>
          <div className="grid grid-cols-1 @sm:grid-cols-2 @3xl:grid-cols-4 gap-4">
            <div
              className="card p-6"
              style={{ border: "1px solid var(--color-border)" }}
            >
              <p
                className="text-xs font-semibold uppercase mb-2"
                style={{ color: "var(--color-text-secondary)" }}
              >
                {is_admin ? "Residents with Data" : "Shared Residents"}
              </p>
              <p className="text-3xl font-bold" style={{ color: "var(--color-text)" }}>
                {demographics.summary.shared_user_count}
              </p>
            </div>

            <div
              className="card p-6"
              style={{ border: "1px solid var(--color-border)" }}
            >
              <p
                className="text-xs font-semibold uppercase mb-2"
                style={{ color: "var(--color-text-secondary)" }}
              >
                {is_admin ? "RSVPs in Period" : "Shared RSVPs"}
              </p>
              <p className="text-3xl font-bold" style={{ color: "var(--color-text)" }}>
                {demographics.summary.shared_rsvp_count}
              </p>
            </div>

            <div
              className="card p-6"
              style={{ border: "1px solid var(--color-border)" }}
            >
              <p
                className="text-xs font-semibold uppercase mb-2"
                style={{ color: "var(--color-text-secondary)" }}
              >
                Events with Data
              </p>
              <p className="text-3xl font-bold" style={{ color: "var(--color-text)" }}>
                {demographics.summary.shared_event_count}
              </p>
            </div>

            <a
              href={export_href}
              className="card p-6 flex items-center justify-center cursor-pointer no-underline transition-opacity hover:opacity-90"
              style={{
                border: "1px solid var(--color-border)",
                background: "var(--color-primary)",
              }}
            >
              <div className="text-center">
                <Download size={20} style={{ color: "white", margin: "0 auto 8px" }} />
                <p className="text-sm font-medium" style={{ color: "white" }}>
                  {t("analytics_demographics_export")}
                </p>
              </div>
            </a>
          </div>

          <div className="grid grid-cols-1 @2xl:grid-cols-2 gap-6">
            {BREAKDOWN_CARD_FIELDS.map((field) => {
              const items = demographics.breakdowns[field.key].slice(0, 5);
              return (
                <div
                  key={field.key}
                  className="card p-6"
                  style={{ border: "1px solid var(--color-border)" }}
                >
                  <h3
                    className="text-sm font-semibold mb-4"
                    style={{ color: "var(--color-text)" }}
                  >
                    {auth_t(field.label_key)}
                  </h3>
                  <div className="space-y-3">
                    {items.map((item) => (
                      <div
                        key={`${field.key}-${item.value || "empty"}`}
                        className="flex items-center justify-between"
                      >
                        <span
                          className="text-sm"
                          style={{ color: "var(--color-text-secondary)" }}
                        >
                          {item.value || t("analytics_demographics_not_provided")}
                        </span>
                        <div className="flex items-center gap-2">
                          <div
                            className="h-1.5 rounded-full"
                            style={{
                              width: `${Math.max(30, item.percentage * 2)}px`,
                              background: "var(--color-primary)",
                            }}
                          />
                          <span
                            className="text-xs font-medium w-12 text-right"
                            style={{ color: "var(--color-text)" }}
                          >
                            {item.percentage}%
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="card p-6" style={{ border: "1px solid var(--color-border)" }}>
            <h3
              className="text-sm font-semibold mb-4"
              style={{ color: "var(--color-text)" }}
            >
              {t("analytics_children_title")}
            </h3>
            <div className="grid grid-cols-1 @sm:grid-cols-3 gap-4">
              <div
                className="p-4 rounded-lg"
                style={{
                  background: "var(--color-surface)",
                  border: "1px solid var(--color-border)",
                }}
              >
                <p
                  className="text-xs font-semibold uppercase mb-2"
                  style={{ color: "var(--color-text-secondary)" }}
                >
                  {auth_t("children_under_5_count")}
                </p>
                <p className="text-2xl font-bold" style={{ color: "var(--color-text)" }}>
                  {demographics.children.under_5_total}
                </p>
              </div>

              <div
                className="p-4 rounded-lg"
                style={{
                  background: "var(--color-surface)",
                  border: "1px solid var(--color-border)",
                }}
              >
                <p
                  className="text-xs font-semibold uppercase mb-2"
                  style={{ color: "var(--color-text-secondary)" }}
                >
                  {auth_t("children_5_to_18_count")}
                </p>
                <p className="text-2xl font-bold" style={{ color: "var(--color-text)" }}>
                  {demographics.children.age_5_to_18_total}
                </p>
              </div>

              <div
                className="p-4 rounded-lg"
                style={{
                  background: "var(--color-surface)",
                  border: "1px solid var(--color-border)",
                }}
              >
                <p
                  className="text-xs font-semibold uppercase mb-2"
                  style={{ color: "var(--color-text-secondary)" }}
                >
                  {auth_t("children_over_18_count")}
                </p>
                <p className="text-2xl font-bold" style={{ color: "var(--color-text)" }}>
                  {demographics.children.over_18_total}
                </p>
              </div>
            </div>
          </div>
        </>
      ) : (
        <div
          className="card p-6 text-center"
          style={{ border: "1px solid var(--color-border)" }}
        >
          <p style={{ color: "var(--color-text-secondary)" }}>
            {t("analytics_demographics_empty")}
          </p>
        </div>
      )}

      {/* Aggregated Signups & RSVPs Table (no user IDs) */}
      <div className="card p-6" style={{ border: "1px solid var(--color-border)" }}>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3
              className="text-sm font-semibold"
              style={{ color: "var(--color-text)" }}
            >
              {t("analytics_signups_rsvps_title")}
            </h3>
            <p
              className="text-xs mt-0.5"
              style={{ color: "var(--color-text-secondary)" }}
            >
              {t("analytics_signups_rsvps_note")}
            </p>
          </div>
          {daily_activity.length > 0 && (
            <a
              href={activity_export_href}
              className="btn btn-secondary text-xs no-underline inline-flex items-center gap-1.5"
            >
              <Download size={14} />
              {t("analytics_export_activity")}
            </a>
          )}
        </div>

        {daily_activity.length === 0 ? (
          <p
            className="text-sm text-center py-4"
            style={{ color: "var(--color-text-secondary)" }}
          >
            {t("analytics_activity_empty")}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full" style={{ borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--color-border)" }}>
                  <th
                    className="text-left text-xs font-semibold px-3 py-2"
                    style={{ color: "var(--color-text-secondary)" }}
                  >
                    {t("date")}
                  </th>
                  {is_admin && (
                    <th
                      className="text-left text-xs font-semibold px-3 py-2"
                      style={{ color: "var(--color-text-secondary)" }}
                    >
                      {t("analytics_signups_col")}
                    </th>
                  )}
                  <th
                    className="text-left text-xs font-semibold px-3 py-2"
                    style={{ color: "var(--color-text-secondary)" }}
                  >
                    {t("analytics_rsvps_col")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {daily_activity.slice(0, 30).map((row) => (
                  <tr
                    key={row.date}
                    style={{ borderBottom: "1px solid var(--color-border)" }}
                  >
                    <td
                      className="px-3 py-2 text-sm"
                      style={{ color: "var(--color-text)" }}
                    >
                      {row.date}
                    </td>
                    {is_admin && (
                      <td
                        className="px-3 py-2 text-sm"
                        style={{ color: "var(--color-text-secondary)" }}
                      >
                        {row.signup_count}
                      </td>
                    )}
                    <td
                      className="px-3 py-2 text-sm"
                      style={{ color: "var(--color-text-secondary)" }}
                    >
                      {row.rsvp_count}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
