"use client";

import { useEffect, useState } from "react";
import { Button, Card, CardDescription, CardTitle } from "@socialbd/ui";

import { IdeaGalleryPicker } from "@/components/ideas/idea-gallery-picker";
import { usePreferences } from "@/components/preferences/preferences-provider";
import { emptyGallerySelection, type IdeaGallerySelection } from "@/lib/idea-gallery-selection";

type BriefJson = {
  id: string;
  productName: string;
  description: string | null;
  facts: string | null;
  audience: string | null;
  offer: string | null;
  price: string | null;
  certifications: string | null;
  cta: string | null;
  disclaimer: string | null;
  effectiveCta: string | null;
  effectiveDisclaimer: string | null;
  language: "en" | "bn";
  aspectRatio: string;
  visualStyle: string;
  productGalleryImageId: string | null;
  referenceGalleryImageId: string | null;
};

const fieldClass = "h-10 w-full rounded-lg border border-border bg-background px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

function selection(id: string | null): IdeaGallerySelection {
  return { starterId: null, workspaceId: id };
}

function ImageGeneration({ briefId, aspectRatio }: { briefId: string; aspectRatio: string }) {
  const { t } = usePreferences();
  const [quote, setQuote] = useState<string | null>(null);
  const [estimatedUsd, setEstimatedUsd] = useState<string | null>(null);
  const [actualUsd, setActualUsd] = useState<string | null>(null);
  const [quoteId, setQuoteId] = useState<string | null>(null);
  const [cropPolicy, setCropPolicy] = useState<string | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [jobState, setJobState] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [providerHttpStatus, setProviderHttpStatus] = useState<number | null>(null);
  const [providerErrorCode, setProviderErrorCode] = useState<string | null>(null);
  const [providerFailureReason, setProviderFailureReason] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [key] = useState(() => crypto.randomUUID());

  function applyJob(body: { job?: { id?: string; state?: string; errorCode?: string | null; estimatedUsd?: string | null; actualUsd?: string | null; providerHttpStatus?: number | null; providerErrorCode?: string | null; providerFailureReason?: string | null } | null; scene?: { previewUrl?: string | null } | null }) {
    setJobId(body.job?.id ?? null);
    setJobState(body.job?.state ?? null);
    setErrorCode(body.job?.errorCode ?? null);
    setProviderHttpStatus(body.job?.providerHttpStatus ?? null);
    setProviderErrorCode(body.job?.providerErrorCode ?? null);
    setProviderFailureReason(body.job?.providerFailureReason ?? null);
    setEstimatedUsd(body.job?.estimatedUsd ?? null);
    setActualUsd(body.job?.actualUsd ?? null);
    setPreviewUrl(body.scene?.previewUrl ?? null);
  }

  useEffect(() => {
    let stopped = false;
    async function refresh(id: string | null) {
      const response = await fetch(id ? `/api/creative-jobs/${id}` : `/api/briefs/${briefId}/image`);
      if (!response.ok) return;
      const body = await response.json();
      if (!stopped) applyJob(body);
    }
    void refresh(null);
    const timer = window.setInterval(() => {
      if (jobState && !["reserved", "queued", "running", "provider_pending"].includes(jobState)) return;
      void refresh(jobId);
    }, 1000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [briefId, jobId, jobState]);

  async function estimate() {
    setError(null);
    const response = await fetch(`/api/briefs/${briefId}/image`, { method: "POST" });
    const body = await response.json();
    if (!response.ok) {
      setError(body.error ?? t("brief.saveFailed"));
      return;
    }
    setQuote(String(body.quoteMicroUnits));
    setEstimatedUsd(typeof body.estimatedUsd === "string" ? body.estimatedUsd : null);
    setQuoteId(typeof body.quoteId === "string" ? body.quoteId : null);
    setCropPolicy(body.cropPolicy ?? null);
  }

  async function confirm() {
    setError(null);
    const response = await fetch(`/api/briefs/${briefId}/image`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ idempotencyKey: key, quoteMicroUnits: Number(quote), quoteId }),
    });
    const body = await response.json();
    if (!response.ok) {
      setError(body.error ?? t("brief.saveFailed"));
      return;
    }
    setJobId(body.job.id);
    setJobState(body.job.state ?? "queued");
    setEstimatedUsd(body.job.estimatedUsd ?? estimatedUsd);
  }

  return (
    <div className="mt-4 space-y-3 border-t border-border pt-4">
      <Button type="button" onClick={() => void estimate()}>{t("brief.generate")}</Button>
      {quote ? (
        <p className="text-sm">
          {t("brief.quote")}: {estimatedUsd ?? quote}
          {aspectRatio === "1.91:1" || cropPolicy === "generate_16_9_then_crop_to_1_91" ? ` ${t("brief.crop")}` : ""}
        </p>
      ) : null}
      {quote ? <Button type="button" onClick={() => void confirm()}>{t("brief.confirm")}</Button> : null}
      {jobState && !["failed", "submission_unknown"].includes(jobState) ? <p role="status" className="text-sm">{["reserved", "queued", "running", "provider_pending"].includes(jobState) ? t("brief.waiting") : t("brief.ready")}{actualUsd ? ` ${t("brief.actual")}: ${actualUsd}` : ""}</p> : null}
      {jobState === "submission_unknown" ? <p role="alert" className="text-sm text-red-600">{t("brief.unknownFailure")}{providerHttpStatus ? ` HTTP ${providerHttpStatus}.` : ""}{providerErrorCode ? ` ${providerErrorCode}.` : ""}{providerFailureReason ? ` ${providerFailureReason}.` : ""}</p> : null}
      {jobState === "failed" ? <p role="alert" className="text-sm text-red-600">{t("brief.failed")}{errorCode ? ` ${errorCode}.` : ""}</p> : null}
      {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
      {previewUrl ? <img src={previewUrl} alt={t("brief.preview")} className="max-h-80 rounded-lg border border-border" /> : null}
    </div>
  );
}

export function AdvertisingBriefForm() {
  const { t } = usePreferences();
  const [briefs, setBriefs] = useState<BriefJson[]>([]);
  const [id, setId] = useState<string | null>(null);
  const [productName, setProductName] = useState("");
  const [description, setDescription] = useState("");
  const [facts, setFacts] = useState("");
  const [audience, setAudience] = useState("");
  const [offer, setOffer] = useState("");
  const [price, setPrice] = useState("");
  const [certifications, setCertifications] = useState("");
  const [cta, setCta] = useState("");
  const [disclaimer, setDisclaimer] = useState("");
  const [language, setLanguage] = useState("en");
  const [aspectRatio, setAspectRatio] = useState("1:1");
  const [visualStyle, setVisualStyle] = useState("clean");
  const [productImage, setProductImage] = useState<IdeaGallerySelection>(emptyGallerySelection());
  const [referenceImage, setReferenceImage] = useState<IdeaGallerySelection>(emptyGallerySelection());
  const [kitCta, setKitCta] = useState("");
  const [kitDisclaimer, setKitDisclaimer] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function apply(brief: BriefJson) {
    setId(brief.id);
    setProductName(brief.productName);
    setDescription(brief.description ?? "");
    setFacts(brief.facts ?? "");
    setAudience(brief.audience ?? "");
    setOffer(brief.offer ?? "");
    setPrice(brief.price ?? "");
    setCertifications(brief.certifications ?? "");
    setCta(brief.cta ?? brief.effectiveCta ?? "");
    setDisclaimer(brief.disclaimer ?? brief.effectiveDisclaimer ?? "");
    setLanguage(brief.language);
    setAspectRatio(brief.aspectRatio);
    setVisualStyle(brief.visualStyle);
    setProductImage(selection(brief.productGalleryImageId));
    setReferenceImage(selection(brief.referenceGalleryImageId));
  }

  function blank() {
    setId(null);
    setProductName("");
    setDescription("");
    setFacts("");
    setAudience("");
    setOffer("");
    setPrice("");
    setCertifications("");
    setCta(kitCta);
    setDisclaimer(kitDisclaimer);
    setLanguage("en");
    setAspectRatio("1:1");
    setVisualStyle("clean");
    setProductImage(emptyGallerySelection());
    setReferenceImage(emptyGallerySelection());
    setSaved(false);
    setError(null);
  }

  useEffect(() => {
    void (async () => {
      const [briefResponse, kitResponse] = await Promise.all([
        fetch("/api/briefs", { cache: "no-store" }),
        fetch("/api/brand-kit", { cache: "no-store" }),
      ]);
      const briefJson = await briefResponse.json();
      const kitJson = await kitResponse.json();
      if (briefResponse.ok) setBriefs(briefJson.briefs ?? []);
      if (kitResponse.ok) {
        setKitCta(kitJson.defaultCta ?? "");
        setKitDisclaimer(kitJson.defaultDisclaimer ?? "");
        setCta((current) => current || kitJson.defaultCta || "");
        setDisclaimer((current) => current || kitJson.defaultDisclaimer || "");
      }
    })();
  }, []);

  async function save() {
    setSaved(false);
    setError(null);
    const payload = {
      productName,
      description,
      facts,
      audience,
      offer,
      price,
      certifications,
      cta,
      disclaimer,
      language,
      aspectRatio,
      visualStyle,
      productGalleryImageId: productImage.workspaceId,
      referenceGalleryImageId: referenceImage.workspaceId,
    };
    const response = await fetch(id ? `/api/briefs/${id}` : "/api/briefs", {
      method: id ? "PUT" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await response.json();
    if (!response.ok) {
      setError(typeof json.error === "string" ? json.error : t("brief.saveFailed"));
      return;
    }
    apply(json.brief);
    setSaved(true);
    const list = await fetch("/api/briefs", { cache: "no-store" });
    const listed = await list.json();
    if (list.ok) setBriefs(listed.briefs ?? []);
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardTitle>{t("brief.savedTitle")}</CardTitle>
        <CardDescription>{t("brief.savedDesc")}</CardDescription>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={blank}>{t("brief.new")}</Button>
          {briefs.map((brief) => (
            <Button key={brief.id} type="button" variant="outline" onClick={() => apply(brief)}>
              {brief.productName}
            </Button>
          ))}
        </div>
      </Card>
      <Card>
        <CardTitle>{t("brief.title")}</CardTitle>
        <CardDescription>{t("brief.description")}</CardDescription>
        <form className="mt-4 space-y-4" onSubmit={(event) => { event.preventDefault(); void save(); }}>
          <label className="block space-y-1 text-sm font-medium" htmlFor="brief-name">{t("brief.productName")}
            <input id="brief-name" required value={productName} onChange={(event) => setProductName(event.target.value)} className={fieldClass} />
          </label>
          <label className="block space-y-1 text-sm font-medium" htmlFor="brief-description">{t("brief.productDescription")}
            <textarea id="brief-description" rows={3} value={description} onChange={(event) => setDescription(event.target.value)} className={`${fieldClass} h-auto py-2`} />
          </label>
          <label className="block space-y-1 text-sm font-medium" htmlFor="brief-facts">{t("brief.facts")}
            <textarea id="brief-facts" rows={3} value={facts} onChange={(event) => setFacts(event.target.value)} className={`${fieldClass} h-auto py-2`} />
          </label>
          <label className="block space-y-1 text-sm font-medium" htmlFor="brief-audience">{t("brief.audience")}
            <input id="brief-audience" value={audience} onChange={(event) => setAudience(event.target.value)} className={fieldClass} />
          </label>
          <label className="block space-y-1 text-sm font-medium" htmlFor="brief-offer">{t("brief.offer")}
            <input id="brief-offer" value={offer} onChange={(event) => setOffer(event.target.value)} className={fieldClass} />
          </label>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="block space-y-1 text-sm font-medium" htmlFor="brief-price">{t("brief.price")}
              <input id="brief-price" value={price} onChange={(event) => setPrice(event.target.value)} placeholder={t("brief.priceHint")} className={fieldClass} />
            </label>
            <label className="block space-y-1 text-sm font-medium" htmlFor="brief-certifications">{t("brief.certifications")}
              <input id="brief-certifications" value={certifications} onChange={(event) => setCertifications(event.target.value)} placeholder={t("brief.certificationsHint")} className={fieldClass} />
            </label>
          </div>
          <label className="block space-y-1 text-sm font-medium" htmlFor="brief-cta">{t("brief.cta")}
            <input id="brief-cta" value={cta} onChange={(event) => setCta(event.target.value)} className={fieldClass} />
          </label>
          <label className="block space-y-1 text-sm font-medium" htmlFor="brief-disclaimer">{t("brief.disclaimer")}
            <textarea id="brief-disclaimer" rows={2} value={disclaimer} onChange={(event) => setDisclaimer(event.target.value)} className={`${fieldClass} h-auto py-2`} />
          </label>
          <div className="grid gap-4 md:grid-cols-3">
            <label className="block space-y-1 text-sm font-medium" htmlFor="brief-language">{t("brief.language")}
              <select id="brief-language" value={language} onChange={(event) => setLanguage(event.target.value)} className={fieldClass}>
                <option value="en">{t("appearance.english")}</option>
                <option value="bn">{t("appearance.bangla")}</option>
              </select>
            </label>
            <label className="block space-y-1 text-sm font-medium" htmlFor="brief-ratio">{t("brief.ratio")}
              <select id="brief-ratio" value={aspectRatio} onChange={(event) => setAspectRatio(event.target.value)} className={fieldClass}>
                {["1:1", "4:5", "9:16", "1.91:1"].map((ratio) => <option key={ratio} value={ratio}>{ratio}</option>)}
              </select>
            </label>
            <label className="block space-y-1 text-sm font-medium" htmlFor="brief-style">{t("brief.style")}
              <select id="brief-style" value={visualStyle} onChange={(event) => setVisualStyle(event.target.value)} className={fieldClass}>
                {["clean", "bold", "lifestyle", "product"].map((style) => <option key={style} value={style}>{t(`brief.styles.${style}`)}</option>)}
              </select>
            </label>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{t("brief.productImage")}</legend>
            <IdeaGalleryPicker mode="workspace" selected={productImage} onSelect={setProductImage} />
          </fieldset>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{t("brief.referenceImage")}</legend>
            <IdeaGalleryPicker mode="workspace" selected={referenceImage} onSelect={setReferenceImage} />
          </fieldset>
          {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
          {saved ? <p role="status" className="text-sm text-primary">{t("brief.saved")}</p> : null}
          <Button type="submit">{t("brief.save")}</Button>
        </form>
        {id ? <ImageGeneration briefId={id} aspectRatio={aspectRatio} /> : null}
      </Card>
    </div>
  );
}
