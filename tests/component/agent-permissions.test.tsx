// @vitest-environment jsdom

import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

let locale: "en" | "bn" = "en";
let theme: "light" | "dark" = "light";

vi.mock("@/components/preferences/preferences-provider", () => ({
  usePreferences: () => ({
    locale,
    theme,
    t: (key: string) => {
      const table =
        locale === "bn"
          ? { "agents.readOnly": "আপনি এজেন্ট দেখতে পারেন। শুধু মালিক বা অ্যাডমিন পরিবর্তন করতে পারেন।", "agents.save": "এজেন্ট সেভ", "agents.edit": "এডিট", "agents.enable": "চালু করুন", "agents.delete": "মুছুন", "agents.title": "এজেন্ট", "agents.subtitle": "s", "agents.setupHint": "h", "agents.deployTitle": "d", "agents.deployDesc": "d", "agents.channel": "c", "agents.noChannels": "n", "agents.templates": "t", "agents.name": "n", "agents.language": "l", "agents.toneLabel": "t", "agents.tones.friendly": "f", "agents.tones.professional": "p", "agents.tones.concise": "c", "agents.prompt": "p", "agents.replyMessenger": "m", "agents.replyComments": "c", "agents.requireMention": "r", "agents.enabled": "e", "agents.deployedTitle": "d", "agents.deployedDesc": "d", "agents.statusOff": "off", "agents.activityTitle": "a", "agents.activityDesc": "a", "agents.activityRefresh": "r", "agents.noActivity": "n" }
          : { "agents.readOnly": "You can view agents. Only an owner or admin can change them.", "agents.save": "Save agent", "agents.edit": "Edit", "agents.enable": "Enable", "agents.delete": "Delete", "agents.title": "Agents", "agents.subtitle": "s", "agents.setupHint": "h", "agents.deployTitle": "d", "agents.deployDesc": "d", "agents.channel": "c", "agents.noChannels": "n", "agents.templates": "t", "agents.name": "n", "agents.language": "l", "agents.toneLabel": "t", "agents.tones.friendly": "Friendly", "agents.tones.professional": "Professional", "agents.tones.concise": "Concise", "agents.prompt": "p", "agents.replyMessenger": "m", "agents.replyComments": "c", "agents.requireMention": "r", "agents.enabled": "e", "agents.deployedTitle": "d", "agents.deployedDesc": "d", "agents.statusOff": "off", "agents.activityTitle": "a", "agents.activityDesc": "a", "agents.activityRefresh": "r", "agents.noActivity": "n" };
      return table[key as keyof typeof table] ?? key;
    },
  }),
}));

import { AgentsWorkspace } from "../../apps/web/src/components/agents/agents-workspace";

const data = {
  agents: [
    {
      id: "agent-1",
      connectedAccountId: "account-1",
      name: "Support",
      templateId: null,
      systemPrompt: "prompt",
      language: "en",
      tone: "friendly",
      replyMessenger: true,
      replyComments: true,
      requireMention: false,
      enabled: false,
      channelName: "Page",
      platform: "facebook_page",
      providerAccountId: "page-1",
    },
  ],
  events: [],
  channels: [
    {
      id: "account-1",
      platform: "facebook_page",
      displayName: "Page",
      username: null,
      providerAccountId: "page-1",
      pictureUrl: null,
    },
  ],
  templates: [
    {
      id: "customer-support",
      name: "Support",
      nameBn: "সহায়তা",
      description: "Help",
      descriptionBn: "সাহায্য",
      category: "support",
      systemPromptEn: "prompt",
      systemPromptBn: "প্রম্পট",
    },
  ],
};

afterEach(() => {
  cleanup();
  locale = "en";
  theme = "light";
});

describe("agent permission presentation", () => {
  it("keeps owner controls available in English light and Bangla dark", () => {
    const { unmount } = render(<AgentsWorkspace initialData={data} canManage />);
    expect(screen.getByRole("button", { name: "Save agent" }).hasAttribute("disabled")).toBe(false);
    expect(screen.queryByRole("status")).toBeNull();
    unmount();
    locale = "bn";
    theme = "dark";
    render(<AgentsWorkspace initialData={data} canManage />);
    expect(screen.getByRole("button", { name: "এজেন্ট সেভ" }).hasAttribute("disabled")).toBe(false);
  });

  it("shows a read-only member state without mutation controls on narrow and wide layouts", () => {
    window.innerWidth = 390;
    locale = "bn";
    const narrow = render(<AgentsWorkspace initialData={data} canManage={false} />);
    expect(screen.getByRole("status").textContent).toContain("মালিক বা অ্যাডমিন");
    expect(screen.getByRole("button", { name: "এজেন্ট সেভ" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "মুছুন" }).hasAttribute("disabled")).toBe(true);
    expect(document.querySelector("fieldset")?.hasAttribute("disabled")).toBe(true);
    narrow.unmount();
    window.innerWidth = 1280;
    locale = "en";
    theme = "dark";
    render(<AgentsWorkspace initialData={data} canManage={false} />);
    expect(screen.getByRole("status").textContent).toBe(
      "You can view agents. Only an owner or admin can change them.",
    );
    expect(screen.getByRole("button", { name: "Edit" }).hasAttribute("disabled")).toBe(false);
    expect(screen.getByRole("button", { name: "Enable" }).hasAttribute("disabled")).toBe(true);
  });
});
