import type { Prisma } from "@/generated/prisma/client";

import {
  normalize_dallas_county_demographics,
  type DallasCountyDemographicsInput,
} from "@/lib/dallas_county_profile";
import { db } from "@/lib/db";

const BREAKDOWN_FIELDS = [
  "race",
  "gender",
  "ethnicity",
  "age_band",
  "marital_status",
  "county_of_residence",
  "employment_status",
  "annual_income_bracket",
  "education_level",
  "primary_language",
] as const;

type BreakdownField = (typeof BREAKDOWN_FIELDS)[number];

type UserAggregate = {
  demographics: DallasCountyDemographicsInput;
  event_ids: Set<string>;
  rsvp_count: number;
};

export type ProviderDemographicsDatasetRow = DallasCountyDemographicsInput & {
  shared_event_count: number;
  shared_rsvp_count: number;
};

export type ProviderDemographicsBreakdownItem = {
  value: string;
  count: number;
  percentage: number;
};

export type DailyAggregateItem = {
  date: string;
  signup_count: number;
  rsvp_count: number;
};

export type ProviderDemographicsAnalytics = {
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
  breakdowns: Record<BreakdownField, ProviderDemographicsBreakdownItem[]>;
  children: {
    under_5_total: number;
    age_5_to_18_total: number;
    over_18_total: number;
    average_under_5_per_user: number;
    average_5_to_18_per_user: number;
    average_over_18_per_user: number;
  };
  daily_activity: DailyAggregateItem[];
  dataset: ProviderDemographicsDatasetRow[];
};

function to_percentage(count: number, total: number): number {
  if (total === 0) return 0;
  return Number(((count / total) * 100).toFixed(1));
}

function to_average(total: number, count: number): number {
  if (count === 0) return 0;
  return Number((total / count).toFixed(1));
}

function to_utc_day_key(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function build_daily_activity(
  signup_dates: Date[],
  rsvp_dates: Date[],
): DailyAggregateItem[] {
  const map = new Map<string, { signup_count: number; rsvp_count: number }>();

  for (const date of signup_dates) {
    const key = to_utc_day_key(date);
    const entry = map.get(key) ?? { signup_count: 0, rsvp_count: 0 };
    entry.signup_count += 1;
    map.set(key, entry);
  }

  for (const date of rsvp_dates) {
    const key = to_utc_day_key(date);
    const entry = map.get(key) ?? { signup_count: 0, rsvp_count: 0 };
    entry.rsvp_count += 1;
    map.set(key, entry);
  }

  return [...map.entries()]
    .map(([date, counts]) => ({ date, ...counts }))
    .sort((left, right) => right.date.localeCompare(left.date));
}

function build_breakdown(
  rows: ProviderDemographicsDatasetRow[],
  field: BreakdownField,
): ProviderDemographicsBreakdownItem[] {
  const counts = new Map<string, number>();

  for (const row of rows) {
    const value = (row[field] ?? "").trim();
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }

  return [...counts.entries()]
    .map(([value, count]) => ({
      value,
      count,
      percentage: to_percentage(count, rows.length),
    }))
    .sort(
      (left, right) =>
        right.count - left.count || left.value.localeCompare(right.value),
    );
}

function build_dataset_rows(aggregates: UserAggregate[]) {
  return aggregates
    .map(({ demographics, event_ids, rsvp_count }) => ({
      ...demographics,
      shared_event_count: event_ids.size,
      shared_rsvp_count: rsvp_count,
    }))
    .sort(
      (left, right) =>
        right.shared_rsvp_count - left.shared_rsvp_count ||
        right.shared_event_count - left.shared_event_count ||
        left.age_band.localeCompare(right.age_band) ||
        left.race.localeCompare(right.race),
    );
}

function finalize_analytics(params: {
  dataset: ProviderDemographicsDatasetRow[];
  shared_rsvp_count: number;
  shared_event_count: number;
  total_event_count: number;
  total_residents: number;
  signups_in_period: number;
  daily_activity: DailyAggregateItem[];
  start_date?: Date;
  end_date?: Date;
}): ProviderDemographicsAnalytics {
  const { dataset } = params;

  const under_5_total = dataset.reduce(
    (sum, row) => sum + row.children_under_5_count,
    0,
  );
  const age_5_to_18_total = dataset.reduce(
    (sum, row) => sum + row.children_5_to_18_count,
    0,
  );
  const over_18_total = dataset.reduce(
    (sum, row) => sum + row.children_over_18_count,
    0,
  );

  const breakdowns = Object.fromEntries(
    BREAKDOWN_FIELDS.map((field) => [field, build_breakdown(dataset, field)]),
  ) as Record<BreakdownField, ProviderDemographicsBreakdownItem[]>;

  return {
    summary: {
      shared_user_count: dataset.length,
      shared_rsvp_count: params.shared_rsvp_count,
      shared_event_count: params.shared_event_count,
      total_event_count: params.total_event_count,
      total_residents: params.total_residents,
      signups_in_period: params.signups_in_period,
      generated_at: new Date().toISOString(),
      filters: {
        start_date: params.start_date?.toISOString() ?? null,
        end_date: params.end_date?.toISOString() ?? null,
      },
    },
    breakdowns,
    children: {
      under_5_total,
      age_5_to_18_total,
      over_18_total,
      average_under_5_per_user: to_average(under_5_total, dataset.length),
      average_5_to_18_per_user: to_average(age_5_to_18_total, dataset.length),
      average_over_18_per_user: to_average(over_18_total, dataset.length),
    },
    daily_activity: params.daily_activity,
    dataset,
  };
}

function build_date_filter(start_date?: Date, end_date?: Date) {
  if (!start_date && !end_date) return undefined;
  const filter: Prisma.DateTimeFilter = {};
  if (start_date) filter.gte = start_date;
  if (end_date) filter.lte = end_date;
  return filter;
}

export async function get_provider_demographics_analytics(params: {
  provider_id: string;
  start_date?: Date;
  end_date?: Date;
}): Promise<ProviderDemographicsAnalytics> {
  const event_where: Prisma.EventWhereInput = {
    provider_id: params.provider_id,
    ...(params.start_date || params.end_date
      ? { start_time: build_date_filter(params.start_date, params.end_date) }
      : {}),
  };

  const [total_event_count, rsvps] = await db.$transaction([
    db.event.count({ where: event_where }),
    db.rsvp.findMany({
      where: {
        event: event_where,
        user: {
          role: "USER",
          share_with_providers: true,
        },
      },
      select: {
        user_id: true,
        event_id: true,
        created_at: true,
        user: {
          select: {
            language_pref: true,
            demographics: true,
          },
        },
      },
    }),
  ]);

  const shared_event_ids = new Set<string>();
  const aggregates = new Map<string, UserAggregate>();
  const rsvp_dates: Date[] = [];

  for (const rsvp of rsvps) {
    rsvp_dates.push(rsvp.created_at);
    if (!rsvp.user.demographics) continue;

    shared_event_ids.add(rsvp.event_id);

    const existing = aggregates.get(rsvp.user_id);
    if (existing) {
      existing.event_ids.add(rsvp.event_id);
      existing.rsvp_count += 1;
      continue;
    }

    aggregates.set(rsvp.user_id, {
      demographics: normalize_dallas_county_demographics(
        rsvp.user.demographics,
        rsvp.user.language_pref,
      ),
      event_ids: new Set([rsvp.event_id]),
      rsvp_count: 1,
    });
  }

  const dataset = build_dataset_rows([...aggregates.values()]);

  return finalize_analytics({
    dataset,
    shared_rsvp_count: rsvps.length,
    shared_event_count: shared_event_ids.size,
    total_event_count,
    total_residents: dataset.length,
    signups_in_period: 0,
    daily_activity: build_daily_activity([], rsvp_dates),
    start_date: params.start_date,
    end_date: params.end_date,
  });
}

// Platform-wide anonymized analytics for ADMINs: aggregates resident signups,
// RSVPs, and demographics with zero user IDs, emails, or usernames selected.
export async function get_admin_demographics_analytics(params: {
  start_date?: Date;
  end_date?: Date;
}): Promise<ProviderDemographicsAnalytics> {
  const date_filter = build_date_filter(params.start_date, params.end_date);
  const event_where: Prisma.EventWhereInput = date_filter
    ? { start_time: date_filter }
    : {};
  const resident_where: Prisma.UserWhereInput = {
    role: "USER",
    ...(date_filter ? { created_at: date_filter } : {}),
  };
  const rsvp_where: Prisma.RsvpWhereInput = {
    user: { role: "USER" },
    ...(date_filter ? { created_at: date_filter } : {}),
  };

  const [total_event_count, total_residents, residents, rsvps] =
    await db.$transaction([
      db.event.count({ where: event_where }),
      db.user.count({ where: { role: "USER" } }),
      db.user.findMany({
        where: resident_where,
        select: {
          created_at: true,
          language_pref: true,
          demographics: {
            select: {
              race: true,
              gender: true,
              ethnicity: true,
              age_band: true,
              marital_status: true,
              children_under_5_count: true,
              children_5_to_18_count: true,
              children_over_18_count: true,
              county_of_residence: true,
              employment_status: true,
              annual_income_bracket: true,
              education_level: true,
              primary_language: true,
              age: true,
              annual_personal_income: true,
              annual_household_income: true,
              county: true,
              has_children_under_18: true,
              has_children_under_5: true,
              educational_attainment: true,
              has_personal_vehicle: true,
              is_employed: true,
              industry_area: true,
            },
          },
          rsvps: {
            select: {
              event_id: true,
            },
          },
        },
      }),
      db.rsvp.findMany({
        where: rsvp_where,
        select: {
          event_id: true,
          created_at: true,
        },
      }),
    ]);

  const aggregates: UserAggregate[] = [];
  const signup_dates: Date[] = [];

  for (const resident of residents) {
    signup_dates.push(resident.created_at);
    if (!resident.demographics) continue;

    aggregates.push({
      demographics: normalize_dallas_county_demographics(
        resident.demographics,
        resident.language_pref,
      ),
      event_ids: new Set(resident.rsvps.map((r) => r.event_id)),
      rsvp_count: resident.rsvps.length,
    });
  }

  const shared_event_ids = new Set(rsvps.map((r) => r.event_id));
  const rsvp_dates = rsvps.map((r) => r.created_at);
  const dataset = build_dataset_rows(aggregates);

  return finalize_analytics({
    dataset,
    shared_rsvp_count: rsvps.length,
    shared_event_count: shared_event_ids.size,
    total_event_count,
    total_residents,
    signups_in_period: residents.length,
    daily_activity: build_daily_activity(signup_dates, rsvp_dates),
    start_date: params.start_date,
    end_date: params.end_date,
  });
}
