import { getLocale } from "next-intl/server";

const PRIVACY_POLICY_URL = "https://npts.tech/privacy/esperanza";

export default async function PrivacyPolicyPage() {
    const locale = await getLocale();
    const is_es = locale === "es";

    return (
        <main className="max-w-xl mx-auto px-4 py-16 text-center text-[#2C1810]">
            <h1 className="text-3xl font-bold mb-4 text-[#B7714A]">
                {is_es ? "Política de Privacidad" : "Privacy Policy"}
            </h1>
            <p className="text-base leading-relaxed text-[#6B5C52] mb-6">
                {is_es
                    ? "La Política de Privacidad de Esperanza es publicada y mantenida por NPTS (Non-Profit Technical Support)."
                    : "Esperanza's Privacy Policy is published and maintained by NPTS (Non-Profit Technical Support)."}
            </p>
            <a
                href={PRIVACY_POLICY_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary inline-flex items-center justify-center no-underline"
            >
                {is_es ? "Ver Política de Privacidad" : "Read Privacy Policy"}
            </a>
            <p className="text-xs text-[#6B5C52] mt-4">
                <a
                    href={PRIVACY_POLICY_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline text-[#B7714A]"
                >
                    {PRIVACY_POLICY_URL}
                </a>
            </p>
        </main>
    );
}
