// @vitest-environment jsdom

import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Button } from "../../packages/ui/src/components/primitives/button";

afterEach(() => {
  cleanup();
});

describe("Button", () => {
  it("exposes its accessible name", () => {
    render(<Button type="button">Save draft</Button>);
    expect(screen.getByRole("button", { name: "Save draft" })).toBeTruthy();
  });
});
