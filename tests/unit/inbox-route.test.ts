import { describe, expect, it } from "vitest";

import { assessInboxRoute } from "../../packages/db/src/reply-agents";

const agent = {
  organizationId: "org-a",
  connectedAccountId: "account-a",
  enabled: true,
  replyMessenger: true,
  replyComments: true,
};

const account = {
  id: "account-a",
  organizationId: "org-a",
  platform: "facebook_page",
  providerAccountId: "page-1",
  status: "active",
  username: null,
};

const event = {
  organizationId: "org-a",
  connectedAccountId: "account-a",
  platform: "facebook_page",
  eventType: "messenger",
  pageId: "page-1",
  incomingText: "hello",
};

describe("inbox route checks", () => {
  it("accepts a matching Facebook messenger event", () => {
    expect(assessInboxRoute({ event, agent, account })).toEqual({ ok: true });
  });

  it("rejects a foreign organization, a disabled agent, and a changed flag", () => {
    expect(
      assessInboxRoute({
        event: { ...event, organizationId: "org-b" },
        agent,
        account,
      }).ok,
    ).toBe(false);
    expect(assessInboxRoute({ event, agent: { ...agent, enabled: false }, account })).toEqual({
      ok: false,
      reason: "agent_disabled",
    });
    expect(
      assessInboxRoute({
        event: { ...event, eventType: "comment" },
        agent: { ...agent, replyComments: false },
        account,
      }),
    ).toEqual({ ok: false, reason: "event_flag_disabled" });
  });

  it("does not treat a Facebook page id as an Instagram account", () => {
    expect(
      assessInboxRoute({
        event,
        agent,
        account: { ...account, platform: "instagram", username: "page:page-1" },
      }),
    ).toEqual({ ok: false, reason: "provider_identity_mismatch" });
  });

  it("accepts an Instagram account linked by page marker", () => {
    expect(
      assessInboxRoute({
        event: { ...event, platform: "instagram", pageId: "page-1" },
        agent,
        account: {
          ...account,
          platform: "instagram",
          providerAccountId: "ig-user",
          username: "shop|page:page-1",
        },
      }),
    ).toEqual({ ok: true });
  });
});
