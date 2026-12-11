"use client";

import { useEffect, useMemo, useState } from "react";
import { Button, Card, CardDescription, CardTitle } from "@socialbd/ui";

import { usePreferences } from "@/components/preferences/preferences-provider";
import { getPlatformLabel } from "@/lib/platform-labels";

type AgentTemplate = {
  id: string;
  name: string;
  nameBn: string;
  description: string;
  descriptionBn: string;
  category: string;
  systemPromptEn: string;
  systemPromptBn: string;
};

type Channel = {
  id: string;
  platform: string;
  displayName: string;
  username: string | null;
  providerAccountId: string;
  pictureUrl: string | null;
};

type Agent = {
  id: string;
  connectedAccountId: string;
  name: string;
  templateId: string | null;
  systemPrompt: string;
  language: string;
  tone: string;
  replyMessenger: boolean;
  replyComments: boolean;
  requireMention: boolean;
  enabled: boolean;
  channelName: string;
  platform: string;
};

type InboxEvent = {
  id: string;
  eventType: string;
  platform: string;
  status: string;
  incomingText: string | null;
  replyText: string | null;
  error: string | null;
  createdAt: string;
};

type AgentsPayload = {
  agents: Agent[];
  events: InboxEvent[];
  channels: Channel[];
  templates: AgentTemplate[];
};

const TONES = ["friendly", "professional", "concise"] as const;

export function AgentsWorkspace({
  initialData = null,
  canManage = false,
}: {
  initialData?: AgentsPayload | null;
  canManage?: boolean;
}) {
  const { t, locale } = usePreferences();
  const [data, setData] = useState<AgentsPayload | null>(initialData);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const [connectedAccountId, setConnectedAccountId] = useState(
    () => initialData?.channels[0]?.id ?? "",
  );
  const [templateId, setTemplateId] = useState("customer-support");
  const [name, setName] = useState("");
  const [language, setLanguage] = useState<"en" | "bn">("en");
  const [tone, setTone] = useState<(typeof TONES)[number]>("friendly");
  const [systemPrompt, setSystemPrompt] = useState(() => {
    const tpl = initialData?.templates.find((item) => item.id === "customer-support");
    return tpl?.systemPromptEn ?? "";
  });
  const [replyMessenger, setReplyMessenger] = useState(true);
  const [replyComments, setReplyComments] = useState(true);
  const [requireMention, setRequireMention] = useState(true);
  const [enabled, setEnabled] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);

  async function load() {
    setError(null);
    const response = await fetch("/api/agents");
    if (!response.ok) {
      const json = (await response.json().catch(() => null)) as { error?: string } | null;
      setError(json?.error ?? t("agents.loadError"));
      return;
    }
    const json = (await response.json()) as AgentsPayload;
    setData(json);
    if (!connectedAccountId && json.channels[0]) {
      setConnectedAccountId(json.channels[0].id);
    }
    if (!systemPrompt && json.templates[0]) {
      const tpl = json.templates.find((item) => item.id === templateId) ?? json.templates[0];
      setSystemPrompt(language === "bn" ? tpl.systemPromptBn : tpl.systemPromptEn);
    }
  }

  useEffect(() => {
    if (!initialData) {
      void load();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialData]);

  useEffect(() => {
    const hasLiveWork =
      Boolean(data?.agents.some((a) => a.enabled)) ||
      Boolean(data?.events.some((e) => e.status === "pending" || e.status === "processing"));
    if (!hasLiveWork) return;

    const timer = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      void load();
    }, 30_000);

    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.agents, data?.events]);

  function statusLabel(status: string) {
    const key = `agents.activityStatus.${status}`;
    const translated = t(key);
    return translated === key ? status : translated;
  }

  function typeLabel(eventType: string) {
    const key = `agents.activityType.${eventType}`;
    const translated = t(key);
    return translated === key ? eventType : translated;
  }

  function formatWhen(value: string) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(date);
  }

  const selectedTemplate = useMemo(
    () => data?.templates.find((item) => item.id === templateId) ?? null,
    [data, templateId],
  );

  function applyTemplate(nextTemplateId: string, nextLanguage: "en" | "bn" = language) {
    setTemplateId(nextTemplateId);
    const tpl = data?.templates.find((item) => item.id === nextTemplateId);
    if (!tpl) return;
    setSystemPrompt(nextLanguage === "bn" ? tpl.systemPromptBn : tpl.systemPromptEn);
    if (!name.trim()) {
      setName(nextLanguage === "bn" ? tpl.nameBn : tpl.name);
    }
  }

  function editAgent(agent: Agent) {
    setConnectedAccountId(agent.connectedAccountId);
    setTemplateId(agent.templateId ?? "customer-support");
    setName(agent.name);
    setLanguage(agent.language === "bn" ? "bn" : "en");
    setTone((TONES.includes(agent.tone as (typeof TONES)[number])
      ? agent.tone
      : "friendly") as (typeof TONES)[number]);
    setSystemPrompt(agent.systemPrompt);
    setReplyMessenger(agent.replyMessenger);
    setReplyComments(agent.replyComments);
    setRequireMention(agent.requireMention);
    setEnabled(agent.enabled);
    setMessage(null);
    setError(null);
  }

  async function setAgentEnabled(agent: Agent, nextEnabled: boolean) {
    if (!canManage) return;
    setActionId(agent.id);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/agents/${agent.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      const json = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setError(json?.error ?? t("agents.actionError"));
        return;
      }
      if (connectedAccountId === agent.connectedAccountId) {
        setEnabled(nextEnabled);
      }
      setMessage(nextEnabled ? t("agents.enabledNow") : t("agents.disabled"));
      await load();
    } finally {
      setActionId(null);
    }
  }

  async function deleteAgent(agent: Agent) {
    if (!canManage) return;
    if (!window.confirm(t("agents.deleteConfirm"))) return;
    setActionId(agent.id);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/agents/${agent.id}`, { method: "DELETE" });
      const json = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setError(json?.error ?? t("agents.actionError"));
        return;
      }
      if (connectedAccountId === agent.connectedAccountId) {
        setEnabled(false);
        setName("");
      }
      setMessage(t("agents.deleted"));
      await load();
    } finally {
      setActionId(null);
    }
  }

  async function save() {
    if (!canManage) return;
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const response = await fetch("/api/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          connectedAccountId,
          name: name.trim() || undefined,
          templateId,
          systemPrompt,
          language,
          tone,
          replyMessenger,
          replyComments,
          requireMention,
          enabled,
        }),
      });
      const json = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setError(json?.error ?? t("agents.saveError"));
        return;
      }
      setMessage(enabled ? t("agents.savedEnabled") : t("agents.savedDraft"));
      await load();
    } finally {
      setSaving(false);
    }
  }

  if (error && !data) {
    return (
      <Card>
        <CardTitle>{t("agents.title")}</CardTitle>
        <CardDescription>{error}</CardDescription>
      </Card>
    );
  }

  if (!data) {
    return (
      <Card>
        <CardTitle>{t("agents.title")}</CardTitle>
        <CardDescription>{t("auth.loading")}</CardDescription>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardTitle>{t("agents.title")}</CardTitle>
        <CardDescription>{t("agents.subtitle")}</CardDescription>
        <p className="mt-3 text-sm text-muted">{t("agents.setupHint")}</p>
        {canManage ? null : (
          <p className="mt-3 text-sm text-muted" role="status">
            {t("agents.readOnly")}
          </p>
        )}
        {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
        {message ? <p className="mt-3 text-sm text-emerald-700">{message}</p> : null}
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <Card>
          <CardTitle>{t("agents.deployTitle")}</CardTitle>
          <CardDescription>{t("agents.deployDesc")}</CardDescription>

          <fieldset className="mt-4 space-y-4" disabled={!canManage}>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">{t("agents.channel")}</span>
              <select
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
                value={connectedAccountId}
                onChange={(event) => setConnectedAccountId(event.target.value)}
              >
                {data.channels.length === 0 ? (
                  <option value="">{t("agents.noChannels")}</option>
                ) : (
                  data.channels.map((channel) => (
                    <option key={channel.id} value={channel.id}>
                      {getPlatformLabel(channel.platform, t)} — {channel.displayName}
                    </option>
                  ))
                )}
              </select>
            </label>
            {data.channels.length === 0 ? (
              <a
                href="/dashboard/accounts"
                className="inline-flex h-11 items-center text-sm font-medium text-primary hover:underline"
              >
                {t("agents.connectChannels")} →
              </a>
            ) : null}

            <div>
              <p className="mb-2 text-sm font-medium">{t("agents.templates")}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {data.templates.map((template) => {
                  const active = template.id === templateId;
                  const label = locale === "bn" ? template.nameBn : template.name;
                  const desc = locale === "bn" ? template.descriptionBn : template.description;
                  return (
                    <button
                      key={template.id}
                      type="button"
                      onClick={() => applyTemplate(template.id)}
                      className={[
                        "rounded-xl border px-3 py-3 text-left transition-colors",
                        active
                          ? "border-primary bg-primary/10"
                          : "border-border hover:bg-background",
                      ].join(" ")}
                    >
                      <span className="block text-sm font-medium">{label}</span>
                      <span className="mt-1 block text-xs text-muted">{desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="block space-y-1.5">
              <span className="text-sm font-medium">{t("agents.name")}</span>
              <input
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={selectedTemplate ? (locale === "bn" ? selectedTemplate.nameBn : selectedTemplate.name) : ""}
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-sm font-medium">{t("agents.language")}</span>
                <select
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
                  value={language}
                  onChange={(event) => {
                    const next = event.target.value === "bn" ? "bn" : "en";
                    setLanguage(next);
                    applyTemplate(templateId, next);
                  }}
                >
                  <option value="en">{t("appearance.english")}</option>
                  <option value="bn">{t("appearance.bangla")}</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-sm font-medium">{t("agents.toneLabel")}</span>
                <select
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
                  value={tone}
                  onChange={(event) => setTone(event.target.value as (typeof TONES)[number])}
                >
                  {TONES.map((item) => (
                    <option key={item} value={item}>
                      {t(`agents.tones.${item}`)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block space-y-1.5">
              <span className="text-sm font-medium">{t("agents.prompt")}</span>
              <textarea
                className="min-h-40 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
                value={systemPrompt}
                onChange={(event) => setSystemPrompt(event.target.value)}
              />
            </label>

            <div className="space-y-2 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={replyMessenger}
                  onChange={(event) => setReplyMessenger(event.target.checked)}
                />
                {t("agents.replyMessenger")}
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={replyComments}
                  onChange={(event) => setReplyComments(event.target.checked)}
                />
                {t("agents.replyComments")}
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={requireMention}
                  onChange={(event) => setRequireMention(event.target.checked)}
                />
                {t("agents.requireMention")}
              </label>
              <label className="flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(event) => setEnabled(event.target.checked)}
                />
                {t("agents.enabled")}
              </label>
            </div>

            {error ? <p className="text-sm text-red-700">{error}</p> : null}
            {message ? <p className="text-sm text-emerald-700">{message}</p> : null}

            <Button
              type="button"
              disabled={!canManage || saving || !connectedAccountId || !systemPrompt.trim()}
              onClick={() => void save()}
            >
              {saving ? t("common.working") : t("agents.save")}
            </Button>
          </fieldset>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardTitle>{t("agents.deployedTitle")}</CardTitle>
            <CardDescription>{t("agents.deployedDesc")}</CardDescription>
            <ul className="mt-4 space-y-3">
              {data.agents.length === 0 ? (
                <li className="text-sm text-muted">{t("agents.noneDeployed")}</li>
              ) : (
                data.agents.map((agent) => (
                  <li key={agent.id} className="rounded-xl border border-border px-3 py-3">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <p className="text-sm font-medium">{agent.name}</p>
                        <p className="text-xs text-muted">
                          {getPlatformLabel(agent.platform, t)} · {agent.channelName}
                        </p>
                        <p className="mt-1 text-xs text-muted">
                          {agent.enabled ? t("agents.statusOn") : t("agents.statusOff")}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" variant="secondary" size="sm" disabled={!canManage} onClick={() => editAgent(agent)}>
                          {t("agents.edit")}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={!canManage || actionId === agent.id}
                          onClick={() => void setAgentEnabled(agent, !agent.enabled)}
                        >
                          {agent.enabled ? t("agents.disable") : t("agents.enable")}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={!canManage || actionId === agent.id}
                          onClick={() => void deleteAgent(agent)}
                          className="text-red-700 hover:text-red-800"
                        >
                          {t("agents.delete")}
                        </Button>
                      </div>
                    </div>
                  </li>
                ))
              )}
            </ul>
          </Card>

          <Card>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle>{t("agents.activityTitle")}</CardTitle>
                <CardDescription>{t("agents.activityDesc")}</CardDescription>
              </div>
              <Button type="button" variant="secondary" onClick={() => void load()}>
                {t("agents.activityRefresh")}
              </Button>
            </div>
            <ul className="mt-4 max-h-96 space-y-3 overflow-y-auto">
              {data.events.length === 0 ? (
                <li className="text-sm text-muted">{t("agents.noActivity")}</li>
              ) : (
                data.events.map((event) => (
                  <li key={event.id} className="rounded-xl border border-border px-3 py-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium">
                        {typeLabel(event.eventType)} · {statusLabel(event.status)}
                      </p>
                      <span className="text-xs text-muted">{formatWhen(event.createdAt)}</span>
                    </div>
                    {event.incomingText ? (
                      <p className="mt-2 text-muted">
                        <span className="font-medium text-foreground">{t("agents.activityIncoming")}: </span>
                        <span className="line-clamp-3 whitespace-pre-wrap">{event.incomingText}</span>
                      </p>
                    ) : null}
                    {event.replyText ? (
                      <p className="mt-1 text-foreground">
                        <span className="font-medium">{t("agents.activityReply")}: </span>
                        <span className="line-clamp-3 whitespace-pre-wrap">{event.replyText}</span>
                      </p>
                    ) : null}
                    {event.error ? <p className="mt-1 text-xs text-red-700">{event.error}</p> : null}
                  </li>
                ))
              )}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
