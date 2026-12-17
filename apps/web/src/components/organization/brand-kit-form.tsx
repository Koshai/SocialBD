"use client";

import { useEffect, useState } from "react";
import { Button, Card, CardDescription, CardTitle } from "@socialbd/ui";

import { usePreferences } from "@/components/preferences/preferences-provider";
import { IdeaGalleryPicker } from "@/components/ideas/idea-gallery-picker";
import { emptyGallerySelection, type IdeaGallerySelection } from "@/lib/idea-gallery-selection";

type BrandKitFormProps = {
  canEdit: boolean;
};

type FieldErrors = {
  logo?: string;
  primary?: string;
  secondary?: string;
  accent?: string;
  cta?: string;
  disclaimer?: string;
  phrases?: string;
};

const HEX = /^#[0-9A-Fa-f]{6}$/;

function fieldClass(invalid: boolean) {
  return `w-full rounded-lg border bg-background px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
    invalid ? "border-red-600" : "border-border"
  }`;
}

export function BrandKitForm({ canEdit }: BrandKitFormProps) {
  const { t } = usePreferences();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [logo, setLogo] = useState<IdeaGallerySelection>(emptyGallerySelection());
  const [primary, setPrimary] = useState("");
  const [secondary, setSecondary] = useState("");
  const [accent, setAccent] = useState("");
  const [cta, setCta] = useState("");
  const [disclaimer, setDisclaimer] = useState("");
  const [phrases, setPhrases] = useState<string[]>([""]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const response = await fetch("/api/brand-kit", { cache: "no-store" });
      const json = await response.json();
      if (cancelled) return;
      setLoading(false);
      if (!response.ok) {
        setFormError(typeof json.error === "string" ? json.error : t("brandKit.loadFailed"));
        return;
      }
      setLogo({ starterId: null, workspaceId: json.logoGalleryImageId ?? null });
      setPrimary(json.primaryColor ?? "");
      setSecondary(json.secondaryColor ?? "");
      setAccent(json.accentColor ?? "");
      setCta(json.defaultCta ?? "");
      setDisclaimer(json.defaultDisclaimer ?? "");
      setPhrases(json.prohibitedPhrases?.length ? json.prohibitedPhrases : [""]);
    })();
    return () => {
      cancelled = true;
    };
  }, [t]);

  function validate(): FieldErrors {
    const next: FieldErrors = {};
    if (primary && !HEX.test(primary)) next.primary = t("brandKit.colorInvalid");
    if (secondary && !HEX.test(secondary)) next.secondary = t("brandKit.colorInvalid");
    if (accent && !HEX.test(accent)) next.accent = t("brandKit.colorInvalid");
    if (cta.trim().length > 280) next.cta = t("brandKit.textTooLong");
    if (disclaimer.trim().length > 280) next.disclaimer = t("brandKit.textTooLong");
    if (phrases.filter((phrase) => phrase.trim()).length > 50) next.phrases = t("brandKit.tooManyPhrases");
    if (phrases.some((phrase) => phrase.trim().length > 80)) next.phrases = t("brandKit.phraseTooLong");
    return next;
  }

  function applyServerError(message: string) {
    const next: FieldErrors = {};
    const lower = message.toLowerCase();
    if (lower.includes("logo")) next.logo = message;
    else if (lower.includes("primary")) next.primary = message;
    else if (lower.includes("secondary")) next.secondary = message;
    else if (lower.includes("accent")) next.accent = message;
    else if (lower.includes("cta")) next.cta = message;
    else if (lower.includes("disclaimer")) next.disclaimer = message;
    else if (lower.includes("phrase")) next.phrases = message;
    else setFormError(message);
    setErrors(next);
  }

  async function save() {
    setSaved(false);
    setFormError(null);
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setSaving(true);
    const response = await fetch("/api/brand-kit", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        logoGalleryImageId: logo.workspaceId,
        primaryColor: primary,
        secondaryColor: secondary,
        accentColor: accent,
        defaultCta: cta,
        defaultDisclaimer: disclaimer,
        prohibitedPhrases: phrases,
      }),
    });
    const json = await response.json();
    setSaving(false);
    if (!response.ok) {
      applyServerError(typeof json.error === "string" ? json.error : t("brandKit.saveFailed"));
      return;
    }
    setPrimary(json.primaryColor ?? "");
    setSecondary(json.secondaryColor ?? "");
    setAccent(json.accentColor ?? "");
    setCta(json.defaultCta ?? "");
    setDisclaimer(json.defaultDisclaimer ?? "");
    setPhrases(json.prohibitedPhrases?.length ? json.prohibitedPhrases : [""]);
    setLogo({ starterId: null, workspaceId: json.logoGalleryImageId ?? null });
    setSaved(true);
  }

  function colorField(id: "primary" | "secondary" | "accent", label: string, value: string, setValue: (value: string) => void) {
    const error = errors[id];
    return (
      <div className="space-y-1">
        <label htmlFor={`${id}-hex`} className="text-sm font-medium">{label}</label>
        <div className="flex items-center gap-2">
          <input
            aria-label={`${label} ${t("brandKit.colorPicker")}`}
            type="color"
            disabled={!canEdit}
            value={HEX.test(value) ? value : "#000000"}
            onChange={(event) => setValue(event.target.value)}
            className="h-10 w-12 shrink-0 rounded-lg border border-border bg-background p-1"
          />
          <input
            id={`${id}-hex`}
            value={value}
            disabled={!canEdit}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${id}-error` : undefined}
            onChange={(event) => setValue(event.target.value)}
            placeholder="#0d9488"
            className={`${fieldClass(Boolean(error))} h-10 font-mono`}
          />
        </div>
        {error ? <p id={`${id}-error`} role="alert" className="text-sm text-red-600">{error}</p> : null}
      </div>
    );
  }

  return (
    <Card>
      <CardTitle>{t("brandKit.title")}</CardTitle>
      <CardDescription>{t("brandKit.description")}</CardDescription>
      {loading ? <p className="mt-4 text-sm text-muted">{t("common.loading")}</p> : (
        <form
          className="mt-4 space-y-4 [&_button]:scroll-mb-24 [&_button]:scroll-mt-28 [&_input]:scroll-mb-24 [&_input]:scroll-mt-28 [&_textarea]:scroll-mb-24 [&_textarea]:scroll-mt-28 md:[&_button]:scroll-mb-4 md:[&_input]:scroll-mb-4 md:[&_textarea]:scroll-mb-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (canEdit) void save();
          }}
        >
          {!canEdit ? <p className="text-sm text-muted">{t("brandKit.readOnly")}</p> : null}
          <fieldset disabled={!canEdit} className="space-y-2">
            <legend className="text-sm font-medium">{t("brandKit.logo")}</legend>
            <IdeaGalleryPicker selected={logo} onSelect={setLogo} disabled={!canEdit} mode="workspace" />
            {errors.logo ? <p role="alert" className="text-sm text-red-600">{errors.logo}</p> : null}
          </fieldset>
          <div className="grid gap-4 md:grid-cols-3">
            {colorField("primary", t("brandKit.primary"), primary, setPrimary)}
            {colorField("secondary", t("brandKit.secondary"), secondary, setSecondary)}
            {colorField("accent", t("brandKit.accent"), accent, setAccent)}
          </div>
          <div className="space-y-1">
            <label htmlFor="brand-cta" className="text-sm font-medium">{t("brandKit.cta")}</label>
            <input
              id="brand-cta"
              value={cta}
              disabled={!canEdit}
              maxLength={280}
              aria-invalid={Boolean(errors.cta)}
              aria-describedby={errors.cta ? "brand-cta-error" : undefined}
              onChange={(event) => setCta(event.target.value)}
              className={`${fieldClass(Boolean(errors.cta))} h-10`}
            />
            {errors.cta ? <p id="brand-cta-error" role="alert" className="text-sm text-red-600">{errors.cta}</p> : null}
          </div>
          <div className="space-y-1">
            <label htmlFor="brand-disclaimer" className="text-sm font-medium">{t("brandKit.disclaimer")}</label>
            <textarea
              id="brand-disclaimer"
              value={disclaimer}
              disabled={!canEdit}
              maxLength={280}
              rows={3}
              aria-invalid={Boolean(errors.disclaimer)}
              aria-describedby={errors.disclaimer ? "brand-disclaimer-error" : undefined}
              onChange={(event) => setDisclaimer(event.target.value)}
              className={fieldClass(Boolean(errors.disclaimer))}
            />
            {errors.disclaimer ? <p id="brand-disclaimer-error" role="alert" className="text-sm text-red-600">{errors.disclaimer}</p> : null}
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{t("brandKit.phrases")}</legend>
            {phrases.map((phrase, index) => (
              <div key={index} className="flex gap-2">
                <label className="sr-only" htmlFor={`brand-phrase-${index}`}>{t("brandKit.phrase", { number: String(index + 1) })}</label>
                <input
                  id={`brand-phrase-${index}`}
                  value={phrase}
                  disabled={!canEdit}
                  maxLength={80}
                  onChange={(event) => setPhrases(phrases.map((item, itemIndex) => itemIndex === index ? event.target.value : item))}
                  className={`${fieldClass(Boolean(errors.phrases))} h-10`}
                />
                {canEdit ? (
                  <Button type="button" variant="outline" onClick={() => setPhrases(phrases.filter((_, itemIndex) => itemIndex !== index))}>
                    {t("brandKit.removePhrase")}
                  </Button>
                ) : null}
              </div>
            ))}
            {errors.phrases ? <p role="alert" className="text-sm text-red-600">{errors.phrases}</p> : null}
            {canEdit ? (
              <Button type="button" variant="outline" onClick={() => setPhrases([...phrases, ""])}>
                {t("brandKit.addPhrase")}
              </Button>
            ) : null}
          </fieldset>
          {formError ? <p role="alert" className="text-sm text-red-600">{formError}</p> : null}
          {saved ? <p role="status" className="text-sm text-primary">{t("brandKit.saved")}</p> : null}
          {canEdit ? (
            <Button type="submit" disabled={saving}>{saving ? t("common.working") : t("brandKit.save")}</Button>
          ) : null}
        </form>
      )}
    </Card>
  );
}
