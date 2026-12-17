"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/routing";
import { authClient } from "@/lib/auth-client";
import { Modal } from "@/components/ui/modal";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { ToastContainer, useToast } from "@/components/ui/toast";
import { InstallButton } from "@/components/pwa/install-button";
import { category_label, use_categories } from "@/lib/event_categories";
import { DEFAULT_EVENT_CATEGORY } from "@/lib/constants";
import { ReminderSettings, type ReminderPrefs } from "@/components/reminder_settings";
import {
    EMPTY_DALLAS_COUNTY_DEMOGRAPHICS,
    get_default_primary_language_for_locale,
    type DallasCountyDemographicsInput,
} from "@/lib/dallas_county_profile";
import {
    DALLAS_COUNTY_AGE_BAND_OPTIONS,
    DALLAS_COUNTY_ANNUAL_INCOME_OPTIONS,
    DALLAS_COUNTY_COUNTY_OPTIONS,
    DALLAS_COUNTY_EDUCATION_LEVEL_OPTIONS,
    DALLAS_COUNTY_EMPLOYMENT_STATUS_OPTIONS,
    DALLAS_COUNTY_ETHNICITY_OPTIONS,
    DALLAS_COUNTY_GENDER_OPTIONS,
    DALLAS_COUNTY_MARITAL_STATUS_OPTIONS,
    DALLAS_COUNTY_PRIMARY_LANGUAGE_OPTIONS,
    DALLAS_COUNTY_RACE_OPTIONS,
    RATHER_NOT_SAY,
} from "@/lib/dallas_county_profile_options";

type Locale = "en" | "es";

type ProfileResponse = ReminderPrefs & {
    id: string;
    username: string | null;
    email: string;
    role: string;
    language_pref: Locale;
    share_with_providers: boolean;
    consented_at: string | null;
    interests: string[];
    demographics: DallasCountyDemographicsInput;
    rsvps: {
        id: string;
        created_at: string;
        event: {
            id: string;
            title_en: string;
            title_es: string;
            start_time: string;
            status: string;
            location_name: string;
            location_address: string | null;
        };
    }[];
};

type ProfileFormState = {
    username: string;
    language_pref: Locale;
    share_with_providers: boolean;
    demographics: DallasCountyDemographicsInput;
};

type SelectOption = {
    value: string;
    label: string;
};

const DEFAULT_PROFILE_FORM = (locale: string): ProfileFormState => ({
    username: "",
    language_pref: locale === "es" ? "es" : "en",
    share_with_providers: true,
    demographics: {
        ...EMPTY_DALLAS_COUNTY_DEMOGRAPHICS,
        primary_language: get_default_primary_language_for_locale(locale),
    },
});

const EMPTY_FIELD_VALUE = "—";

function format_readonly_value(value: string | number | null | undefined) {
    if (value === null || value === undefined || value === "") {
        return EMPTY_FIELD_VALUE;
    }

    return String(value);
}

function ReadOnlyFieldValue({ value }: { value: string | number | null | undefined }) {
    const display_value = format_readonly_value(value);

    return (
        <div
            className="input flex min-h-[42px] items-center"
            aria-readonly="true"
            style={{
                background: "var(--color-surface-hover)",
                color: display_value === EMPTY_FIELD_VALUE ? "var(--color-text-secondary)" : "var(--color-text)",
                cursor: "default",
                boxShadow: "none",
                userSelect: "text",
            }}
        >
            {display_value}
        </div>
    );
}

type ProfileSelectFieldProps = {
    editing: boolean;
    label: string;
    value: string;
    options: SelectOption[];
    placeholder: string;
    onChange: (value: string) => void;
    hint?: string;
    required?: boolean;
    disabled?: boolean;
};

function ProfileSelectField({
    editing,
    label,
    value,
    options,
    placeholder,
    onChange,
    hint,
    required,
    disabled,
}: ProfileSelectFieldProps) {
    const selected_label = options.find((option) => option.value === value)?.label ?? value;

    return (
        <FormField label={label} hint={hint} required={editing && required}>
            {editing ? (
                <select
                    className="select"
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    required={required}
                    disabled={disabled}
                >
                    <option value="">{placeholder}</option>
                    {options.map((option) => (
                        <option key={option.value} value={option.value}>
                            {option.label}
                        </option>
                    ))}
                </select>
            ) : (
                <ReadOnlyFieldValue value={selected_label} />
            )}
        </FormField>
    );
}

type ProfileNumberFieldProps = {
    editing: boolean;
    label: string;
    value: number;
    onChange: (value: number) => void;
    disabled?: boolean;
};

function ProfileNumberField({ editing, label, value, onChange, disabled }: ProfileNumberFieldProps) {
    return (
        <FormField label={label}>
            {editing ? (
                <Input
                    type="number"
                    min={0}
                    value={value}
                    onChange={(e) => onChange(Number.parseInt(e.target.value || "0", 10) || 0)}
                    disabled={disabled}
                />
            ) : (
                <ReadOnlyFieldValue value={value} />
            )}
        </FormField>
    );
}

function build_profile_form_state(data: ProfileResponse): ProfileFormState {
    return {
        username: data.username ?? "",
        language_pref: data.language_pref,
        share_with_providers: data.share_with_providers,
        demographics: {
            ...EMPTY_DALLAS_COUNTY_DEMOGRAPHICS,
            ...data.demographics,
        },
    };
}

export function ProfileClient({
    vapid_public_key,
    org_section,
}: {
    vapid_public_key: string | null;
    /** Providers see their organization profile here instead of the demographics section. */
    org_section?: React.ReactNode;
}) {
    const locale = useLocale();
    const pathname = usePathname();
    const router = useRouter();
    const auth_t = useTranslations("Auth");
    const t = useTranslations("Profile");
    const { toasts, show_toast, dismiss } = useToast();
    const { categories } = use_categories();

    const [profile, set_profile] = useState<ProfileResponse | null>(null);
    const [form, set_form] = useState<ProfileFormState>(DEFAULT_PROFILE_FORM(locale));
    const [interest_ids, set_interest_ids] = useState<Set<string>>(new Set());
    const [loading_profile, set_loading_profile] = useState(true);
    const [load_error, set_load_error] = useState("");
    const [saving_profile, set_saving_profile] = useState(false);
    const [saving_sharing, set_saving_sharing] = useState(false);
    const [editing_section, set_editing_section] = useState<
        "account" | "demographics" | null
    >(null);
    const [password_modal_open, set_password_modal_open] = useState(false);
    const [saving_password, set_saving_password] = useState(false);
    const [pw_form, set_pw_form] = useState({ current: "", new_pw: "", confirm: "" });
    const [delete_modal_open, set_delete_modal_open] = useState(false);
    const [deleting_account, set_deleting_account] = useState(false);
    const [delete_password, set_delete_password] = useState("");
    const [delete_error, set_delete_error] = useState("");

    // Option values are persisted verbatim; only the display label is localized.
    // The label lookup also drives the read-only profile view.
    function demographic_option(value: string): SelectOption {
        return {
            value,
            label: value === RATHER_NOT_SAY ? auth_t("rather_not_say") : value,
        };
    }

    const apply_profile_data = useCallback((data: ProfileResponse) => {
        set_profile(data);
        set_form(build_profile_form_state(data));
        set_interest_ids(new Set(data.interests));
        set_editing_section(null);
    }, []);

    function cancel_editing() {
        if (!profile) return;
        set_form(build_profile_form_state(profile));
        set_editing_section(null);
    }

    const fetch_profile = useCallback(async () => {
        set_loading_profile(true);
        set_load_error("");

        try {
            const res = await fetch("/api/users/me", {
                cache: "no-store",
            });
            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.error || t("profile_load_error"));
            }

            apply_profile_data(data);
        } catch (error) {
            set_load_error(
                error instanceof Error ? error.message : t("profile_load_error"),
            );
        } finally {
            set_loading_profile(false);
        }
    }, [apply_profile_data, t]);

    useEffect(() => {
        void fetch_profile();
    }, [fetch_profile]);

    function set_demographic<K extends keyof DallasCountyDemographicsInput>(
        key: K,
        value: DallasCountyDemographicsInput[K],
    ) {
        set_form((current) => ({
            ...current,
            demographics: {
                ...current.demographics,
                [key]: value,
            },
        }));
    }

    async function handle_save_profile(e: React.FormEvent) {
        e.preventDefault();
        set_saving_profile(true);

        try {
            const previous_language = profile?.language_pref ?? form.language_pref;
            const res = await fetch("/api/users/me", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    username: form.username.trim(),
                    language_pref: form.language_pref,
                    share_with_providers: form.share_with_providers,
                    ...(profile?.role !== "PROVIDER"
                        ? { demographics: form.demographics }
                        : {}),
                }),
            });
            const data = await res.json();
            if (!res.ok) {
                show_toast(data.error || t("profile_update_error"), "error");
                return;
            }

            apply_profile_data(data);
            show_toast(t("profile_updated"), "success");

            if (form.language_pref !== previous_language) {
                const max_age = 365 * 24 * 60 * 60;
                document.cookie = `NEXT_LOCALE=${form.language_pref}; path=/; max-age=${max_age}; SameSite=Lax`;
                router.replace(pathname, { locale: form.language_pref });
            }
        } catch {
            show_toast(t("profile_update_error"), "error");
        } finally {
            set_saving_profile(false);
        }
    }

    async function handle_change_password(e: React.FormEvent) {
        e.preventDefault();
        if (pw_form.new_pw !== pw_form.confirm) return;

        set_saving_password(true);
        try {
            const res = await fetch("/api/auth/change-password", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    current_password: pw_form.current,
                    new_password: pw_form.new_pw,
                }),
            });

            if (res.ok) {
                show_toast(t("password_updated"), "success");
                set_password_modal_open(false);
                set_pw_form({ current: "", new_pw: "", confirm: "" });
            } else {
                show_toast(t("password_error"), "error");
            }
        } catch {
            show_toast(t("password_error"), "error");
        } finally {
            set_saving_password(false);
        }
    }

    function close_delete_modal() {
        set_delete_modal_open(false);
        set_delete_password("");
        set_delete_error("");
    }

    async function handle_delete_account(e: React.FormEvent) {
        e.preventDefault();
        // better-auth skips the password check when none is sent, so never send an empty one.
        if (!delete_password) return;

        set_deleting_account(true);
        set_delete_error("");
        try {
            const { error } = await authClient.deleteUser({ password: delete_password });
            if (!error) {
                window.location.replace(`/${locale}/auth/login`);
                return;
            }
            set_delete_error(
                error.code === "INVALID_PASSWORD"
                    ? t("delete_account_wrong_password")
                    : error.code === "LAST_ADMIN"
                      ? t("delete_account_last_admin")
                      : t("delete_account_error"),
            );
        } catch {
            set_delete_error(t("delete_account_error"));
        }
        set_deleting_account(false);
    }


    async function handle_toggle_share_with_providers(next_value: boolean) {
        const previous_value = form.share_with_providers;

        set_form((current) => ({
            ...current,
            share_with_providers: next_value,
        }));
        set_profile((current) =>
            current
                ? {
                    ...current,
                    share_with_providers: next_value,
                }
                : current,
        );
        set_saving_sharing(true);

        try {
            const res = await fetch("/api/users/me", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    share_with_providers: next_value,
                }),
            });

            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || t("profile_update_error"));
            }

            const persisted_value = Boolean(data.share_with_providers);
            set_form((current) => ({
                ...current,
                share_with_providers: persisted_value,
            }));
            set_profile((current) =>
                current
                    ? {
                        ...current,
                        share_with_providers: persisted_value,
                    }
                    : current,
            );
            show_toast(t("profile_updated"), "success");
        } catch {
            set_form((current) => ({
                ...current,
                share_with_providers: previous_value,
            }));
            set_profile((current) =>
                current
                    ? {
                        ...current,
                        share_with_providers: previous_value,
                    }
                    : current,
            );
            show_toast(t("profile_update_error"), "error");
        } finally {
            set_saving_sharing(false);
        }
    }

    async function handle_toggle_interest(category_id: string) {
        const previous_ids = interest_ids;
        const next_ids = new Set(previous_ids);
        if (next_ids.has(category_id)) {
            next_ids.delete(category_id);
        } else {
            next_ids.add(category_id);
        }
        set_interest_ids(next_ids);

        try {
            const res = await fetch("/api/users/me/interests", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ category_ids: [...next_ids] }),
            });

            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || t("interests_update_error"));
            }

            set_interest_ids(new Set<string>(data.category_ids));
        } catch {
            set_interest_ids(previous_ids);
            show_toast(t("interests_update_error"), "error");
        }
    }

    const initials = (
        profile?.username?.[0] ??
        profile?.email?.[0] ??
        "?"
    ).toUpperCase();
    const account_editing = editing_section === "account";
    const demographics_editing = editing_section === "demographics";
    const form_disabled = saving_profile;
    const select_placeholder = auth_t("select_placeholder");
    const optional_placeholder = auth_t("optional_placeholder");
    const language_options: SelectOption[] = [
        { value: "en", label: t("lang_english") },
        { value: "es", label: t("lang_spanish") },
    ];
    if (loading_profile) {
        return (
            <div className="card p-6">
                <ToastContainer toasts={toasts} dismiss={dismiss} />
                <p style={{ color: "var(--color-text-secondary)" }}>
                    {t("loading_profile")}
                </p>
            </div>
        );
    }

    if (load_error || !profile) {
        return (
            <div className="space-y-4">
                <ToastContainer toasts={toasts} dismiss={dismiss} />
                <div className="card p-6 space-y-4">
                    <p style={{ color: "var(--color-danger)" }}>
                        {load_error || t("profile_load_error")}
                    </p>
                    <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => void fetch_profile()}
                    >
                        {t("retry")}
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-4 pb-6">
            <ToastContainer toasts={toasts} dismiss={dismiss} />

            <div className="card p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-4">
                        <div
                            className="w-16 h-16 rounded-full flex items-center justify-center text-2xl font-bold text-white shrink-0"
                            style={{ background: "var(--color-primary)" }}
                        >
                            {initials}
                        </div>
                        <div>
                            <p className="font-semibold text-lg" style={{ color: "var(--color-text)" }}>
                                {profile.username || profile.email}
                            </p>
                            <p className="text-sm" style={{ color: "var(--color-text-secondary)" }}>
                                {profile.email}
                            </p>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button
                            type="button"
                            onClick={() => set_password_modal_open(true)}
                            className="btn btn-secondary"
                            disabled={saving_profile}
                        >
                            {t("change_password")}
                        </button>
                    </div>
                </div>
            </div>

            {/* Forms can't nest (providers get the org-profile form below), so the save button
                targets this form by id instead of the form wrapping every card. */}
            <form id="profile-form" onSubmit={handle_save_profile} />
            <div className="space-y-4">
                <div className="card p-6 space-y-5">
                    <div className="flex items-start justify-between gap-4">
                        <div>
                            <h2 className="text-lg font-semibold" style={{ color: "var(--color-text)" }}>
                                {t("account_section")}
                            </h2>
                            <p className="text-sm mt-1" style={{ color: "var(--color-text-secondary)" }}>
                                {t("account_section_help")}
                            </p>
                        </div>
                        {account_editing ? (
                            <div className="flex gap-2 shrink-0">
                                <button
                                    type="button"
                                    onClick={cancel_editing}
                                    className="btn btn-secondary"
                                    disabled={saving_profile}
                                >
                                    {t("cancel_editing")}
                                </button>
                                <button
                                    type="submit"
                                    form="profile-form"
                                    className="btn btn-primary"
                                    disabled={saving_profile}
                                >
                                    {saving_profile ? t("saving_profile") : t("save_profile")}
                                </button>
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={() => set_editing_section("account")}
                                className="btn btn-primary shrink-0"
                                disabled={editing_section !== null}
                            >
                                {t("edit_profile")}
                            </button>
                        )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <FormField
                            label={auth_t("username")}
                            hint={t("username_hint")}
                            required={account_editing}
                        >
                            {account_editing ? (
                                <Input
                                    type="text"
                                    value={form.username}
                                    onChange={(e) =>
                                        set_form((current) => ({
                                            ...current,
                                            username: e.target.value,
                                        }))
                                    }
                                    required
                                    disabled={form_disabled}
                                />
                            ) : (
                                <ReadOnlyFieldValue value={form.username} />
                            )}
                        </FormField>

                        <FormField label={t("email")} hint={t("email_readonly")}>
                            <ReadOnlyFieldValue value={profile.email} />
                        </FormField>

                        <ProfileSelectField
                            editing={account_editing}
                            label={t("language_pref")}
                            value={form.language_pref}
                            options={language_options}
                            placeholder={select_placeholder}
                            onChange={(value) =>
                                set_form((current) => ({
                                    ...current,
                                    language_pref: value as Locale,
                                }))
                            }
                            required
                            disabled={form_disabled}
                        />
                    </div>
                </div>

                {profile.role === "PROVIDER" ? org_section : (
                <div className="card p-6 space-y-5">
                    <div className="flex items-start justify-between gap-4">
                        <div>
                            <h2 className="text-lg font-semibold" style={{ color: "var(--color-text)" }}>
                                {t("demographics_section")}
                            </h2>
                            <p className="text-sm mt-1" style={{ color: "var(--color-text-secondary)" }}>
                                {t("demographics_section_help")}
                            </p>
                        </div>
                        {demographics_editing ? (
                            <div className="flex gap-2 shrink-0">
                                <button
                                    type="button"
                                    onClick={cancel_editing}
                                    className="btn btn-secondary"
                                    disabled={saving_profile}
                                >
                                    {t("cancel_editing")}
                                </button>
                                <button
                                    type="submit"
                                    form="profile-form"
                                    className="btn btn-primary"
                                    disabled={saving_profile}
                                >
                                    {saving_profile ? t("saving_profile") : t("save_profile")}
                                </button>
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={() => set_editing_section("demographics")}
                                className="btn btn-primary shrink-0"
                                disabled={editing_section !== null}
                            >
                                {t("edit_profile")}
                            </button>
                        )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <ProfileSelectField
                            editing={demographics_editing}
                            label={auth_t("race")}
                            value={form.demographics.race}
                            options={DALLAS_COUNTY_RACE_OPTIONS.map(demographic_option)}
                            placeholder={select_placeholder}
                            onChange={(value) => set_demographic("race", value)}
                            required
                            disabled={form_disabled}
                        />

                        <ProfileSelectField
                            editing={demographics_editing}
                            label={auth_t("gender")}
                            value={form.demographics.gender}
                            options={DALLAS_COUNTY_GENDER_OPTIONS.map(demographic_option)}
                            placeholder={select_placeholder}
                            onChange={(value) => set_demographic("gender", value)}
                            required
                            disabled={form_disabled}
                        />

                        <ProfileSelectField
                            editing={demographics_editing}
                            label={auth_t("ethnicity")}
                            value={form.demographics.ethnicity ?? ""}
                            options={DALLAS_COUNTY_ETHNICITY_OPTIONS.map(demographic_option)}
                            placeholder={optional_placeholder}
                            onChange={(value) => set_demographic("ethnicity", value)}
                            disabled={form_disabled}
                        />

                        <ProfileSelectField
                            editing={demographics_editing}
                            label={auth_t("age_band")}
                            value={form.demographics.age_band}
                            options={DALLAS_COUNTY_AGE_BAND_OPTIONS.map(demographic_option)}
                            placeholder={select_placeholder}
                            onChange={(value) => set_demographic("age_band", value)}
                            required
                            disabled={form_disabled}
                        />

                        <ProfileSelectField
                            editing={demographics_editing}
                            label={auth_t("marital_status")}
                            value={form.demographics.marital_status ?? ""}
                            options={DALLAS_COUNTY_MARITAL_STATUS_OPTIONS.map(demographic_option)}
                            placeholder={optional_placeholder}
                            onChange={(value) => set_demographic("marital_status", value)}
                            disabled={form_disabled}
                        />

                        <ProfileSelectField
                            editing={demographics_editing}
                            label={auth_t("county")}
                            value={form.demographics.county_of_residence}
                            options={DALLAS_COUNTY_COUNTY_OPTIONS.map(demographic_option)}
                            placeholder={select_placeholder}
                            onChange={(value) => set_demographic("county_of_residence", value)}
                            required
                            disabled={form_disabled}
                        />

                        <ProfileSelectField
                            editing={demographics_editing}
                            label={auth_t("employment_status")}
                            value={form.demographics.employment_status ?? ""}
                            options={DALLAS_COUNTY_EMPLOYMENT_STATUS_OPTIONS.map(demographic_option)}
                            placeholder={optional_placeholder}
                            onChange={(value) => set_demographic("employment_status", value)}
                            disabled={form_disabled}
                        />

                        <ProfileSelectField
                            editing={demographics_editing}
                            label={auth_t("annual_income_bracket")}
                            value={form.demographics.annual_income_bracket ?? ""}
                            options={DALLAS_COUNTY_ANNUAL_INCOME_OPTIONS.map(demographic_option)}
                            placeholder={optional_placeholder}
                            onChange={(value) => set_demographic("annual_income_bracket", value)}
                            disabled={form_disabled}
                        />

                        <ProfileSelectField
                            editing={demographics_editing}
                            label={auth_t("education")}
                            value={form.demographics.education_level ?? ""}
                            options={DALLAS_COUNTY_EDUCATION_LEVEL_OPTIONS.map(demographic_option)}
                            placeholder={optional_placeholder}
                            onChange={(value) => set_demographic("education_level", value)}
                            disabled={form_disabled}
                        />

                        <ProfileSelectField
                            editing={demographics_editing}
                            label={auth_t("primary_language")}
                            value={form.demographics.primary_language}
                            options={DALLAS_COUNTY_PRIMARY_LANGUAGE_OPTIONS.map(demographic_option)}
                            placeholder={select_placeholder}
                            onChange={(value) => set_demographic("primary_language", value)}
                            required
                            disabled={form_disabled}
                        />
                    </div>

                    <div>
                        <p className="text-sm font-medium mb-3" style={{ color: "var(--color-text)" }}>
                            {auth_t("children_heading")}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <ProfileNumberField
                                editing={demographics_editing}
                                label={auth_t("children_under_5_count")}
                                value={form.demographics.children_under_5_count}
                                onChange={(value) => set_demographic("children_under_5_count", value)}
                                disabled={form_disabled}
                            />

                            <ProfileNumberField
                                editing={demographics_editing}
                                label={auth_t("children_5_to_18_count")}
                                value={form.demographics.children_5_to_18_count}
                                onChange={(value) => set_demographic("children_5_to_18_count", value)}
                                disabled={form_disabled}
                            />

                            <ProfileNumberField
                                editing={demographics_editing}
                                label={auth_t("children_over_18_count")}
                                value={form.demographics.children_over_18_count}
                                onChange={(value) => set_demographic("children_over_18_count", value)}
                                disabled={form_disabled}
                            />
                        </div>
                    </div>
                </div>
                )}

                <div className="card p-6 space-y-4">
                    <div>
                        <h2 className="text-lg font-semibold" style={{ color: "var(--color-text)" }}>
                            {t("interests_section")}
                        </h2>
                        <p className="text-sm mt-1" style={{ color: "var(--color-text-secondary)" }}>
                            {t("interests_section_help")}
                        </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                        {categories
                            .filter(
                                (cat) => cat.slug !== DEFAULT_EVENT_CATEGORY.slug,
                            )
                            .map((cat) => {
                            const selected = interest_ids.has(cat.id);
                            return (
                                <button
                                    key={cat.id}
                                    type="button"
                                    aria-pressed={selected}
                                    onClick={() => void handle_toggle_interest(cat.id)}
                                    style={{
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: 6,
                                        padding: "7px 12px",
                                        borderRadius: 999,
                                        fontSize: 13,
                                        fontWeight: selected ? 600 : 400,
                                        border: `1.5px solid ${selected ? cat.color : "var(--color-border)"}`,
                                        background: selected ? `${cat.color}18` : "transparent",
                                        color: selected ? cat.color : "var(--color-text)",
                                        cursor: "pointer",
                                        transition: "background .12s, border-color .12s",
                                    }}
                                >
                                    <span aria-hidden="true">{cat.emoji}</span>
                                    {category_label(cat, locale)}
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="card p-6 space-y-4">
                    <div>
                        <h2 className="text-lg font-semibold" style={{ color: "var(--color-text)" }}>
                            {t("privacy_section")}
                        </h2>
                        <p className="text-sm mt-1" style={{ color: "var(--color-text-secondary)" }}>
                            {t("privacy_section_help")}
                        </p>
                    </div>

                    <label className="flex items-start gap-3 text-sm" style={{ color: "var(--color-text)" }}>
                        <input
                            type="checkbox"
                            className="mt-1"
                            checked={form.share_with_providers}
                            onChange={(e) => {
                                void handle_toggle_share_with_providers(e.target.checked);
                            }}
                            disabled={saving_profile || saving_sharing}
                        />
                        <span>
                            <span className="font-medium">{auth_t("share_with_providers")}</span>
                            <span className="block text-xs mt-1" style={{ color: "var(--color-text-secondary)" }}>
                                {t("sharing_help")}
                            </span>
                            <span className="block text-xs mt-1" style={{ color: "var(--color-text-secondary)" }}>
                                {form.share_with_providers ? t("sharing_enabled") : t("sharing_disabled")}
                            </span>
                        </span>
                    </label>

                    <div className="pt-2 border-t" style={{ borderColor: "var(--color-border)" }}>
                        <a
                            href="https://npts.tech/privacy/esperanza"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sm font-medium hover:underline"
                            style={{ color: "var(--color-primary)" }}
                        >
                            {t("privacy_policy_link")}
                        </a>
                    </div>
                </div>

                <ReminderSettings
                    initial={profile}
                    vapid_public_key={vapid_public_key}
                    on_result={(ok) =>
                        show_toast(ok ? t("profile_updated") : t("profile_update_error"), ok ? "success" : "error")
                    }
                />

                <InstallButton />

            </div>

            <div className="card p-6 space-y-4" style={{ borderColor: "var(--color-danger)" }}>
                <div>
                    <h2 className="text-lg font-semibold" style={{ color: "var(--color-danger)" }}>
                        {t("delete_account")}
                    </h2>
                    <p className="text-sm mt-1" style={{ color: "var(--color-text-secondary)" }}>
                        {t("delete_account_help")}
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => set_delete_modal_open(true)}
                    className="btn btn-danger"
                >
                    {t("delete_account")}
                </button>
            </div>

            <Modal
                open={password_modal_open}
                onClose={() => set_password_modal_open(false)}
                title={t("change_password")}
                size="sm"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => set_password_modal_open(false)}
                            className="btn btn-secondary"
                            disabled={saving_password}
                        >
                            {t("cancel")}
                        </button>
                        <button
                            form="pw-form"
                            type="submit"
                            className="btn btn-primary"
                            disabled={saving_password}
                        >
                            {saving_password ? "…" : t("save")}
                        </button>
                    </>
                }
            >
                <form
                    id="pw-form"
                    onSubmit={handle_change_password}
                    className="space-y-4"
                >
                    <FormField label={t("current_password")} required>
                        <Input
                            type="password"
                            value={pw_form.current}
                            onChange={(e) => set_pw_form((current) => ({ ...current, current: e.target.value }))}
                            required
                            autoComplete="current-password"
                        />
                    </FormField>
                    <FormField
                        label={t("new_password")}
                        required
                        hint={auth_t("password_hint")}
                    >
                        <Input
                            type="password"
                            value={pw_form.new_pw}
                            onChange={(e) => set_pw_form((current) => ({ ...current, new_pw: e.target.value }))}
                            required
                            minLength={8}
                            autoComplete="new-password"
                        />
                    </FormField>
                    <FormField
                        label={t("confirm_new_password")}
                        required
                        error={
                            pw_form.confirm && pw_form.confirm !== pw_form.new_pw
                                ? auth_t("passwords_mismatch")
                                : undefined
                        }
                    >
                        <Input
                            type="password"
                            value={pw_form.confirm}
                            onChange={(e) => set_pw_form((current) => ({ ...current, confirm: e.target.value }))}
                            required
                            autoComplete="new-password"
                        />
                    </FormField>
                </form>
            </Modal>

            <Modal
                open={delete_modal_open}
                onClose={close_delete_modal}
                title={t("delete_account")}
                size="sm"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={close_delete_modal}
                            className="btn btn-secondary"
                            disabled={deleting_account}
                        >
                            {t("cancel")}
                        </button>
                        <button
                            form="delete-account-form"
                            type="submit"
                            className="btn btn-danger"
                            disabled={deleting_account || !delete_password}
                        >
                            {deleting_account ? "…" : t("delete_account_confirm")}
                        </button>
                    </>
                }
            >
                <form
                    id="delete-account-form"
                    onSubmit={handle_delete_account}
                    className="space-y-4"
                >
                    <p className="text-sm" style={{ color: "var(--color-text)" }}>
                        {t("delete_account_warning")}
                        {profile.role === "PROVIDER" && ` ${t("delete_account_provider_warning")}`}
                    </p>
                    <FormField label={t("current_password")} required error={delete_error || undefined}>
                        <Input
                            type="password"
                            value={delete_password}
                            onChange={(e) => set_delete_password(e.target.value)}
                            required
                            autoComplete="current-password"
                        />
                    </FormField>
                </form>
            </Modal>
        </div>
    );
}
