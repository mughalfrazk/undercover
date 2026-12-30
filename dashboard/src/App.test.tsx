import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "./App";
import { preferDark } from "./setupTests";
import { Refusal, claim, history, policy, stubApi, summary } from "./testing";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

it("shows the queue with counts by state", async () => {
  stubApi({
    "GET /api/claims": [
      summary,
      {
        ...summary,
        claim_id: "CLM-1003",
        status: "decided",
        decision: "approve",
        payout: 420,
      },
      {
        ...summary,
        claim_id: "CLM-1004",
        customer_name: "Aiko Tanaka",
        submitted_on: "2026-07-06",
        status: "waiting_for_sign_off",
        decision: "approve",
        payout: 1100,
      },
    ],
  });
  renderAt("/");
  const link = await screen.findByRole("link", { name: "CLM-1002" });
  expect(link.getAttribute("href")).toBe("/claims/CLM-1002");
  expect(screen.getByRole("button", { name: "All 3" })).toBeDefined();
  expect(screen.getByRole("button", { name: "Waiting 1" })).toBeDefined();
  expect(screen.getByRole("button", { name: "Decided 1" })).toBeDefined();
  expect(screen.getByRole("button", { name: "In progress 0" })).toBeDefined();
  expect(
    screen.getByRole("button", { name: "Waiting for sign-off 1" }),
  ).toBeDefined();

  const rows = screen.getAllByRole("row").slice(1);
  expect(
    rows.map((r) => within(r).getAllByRole("link")[0]?.textContent),
  ).toEqual(["CLM-1004", "CLM-1002", "CLM-1003"]);
  const held = within(screen.getByRole("row", { name: /CLM-1004/ }));
  expect(held.getByText("Jul 6")).toBeDefined();
  expect(held.getByText("$1,100.00")).toBeDefined();
  expect(held.getByText("$50.00 less")).toBeDefined();
  expect(
    held.getByRole("link", { name: "Review and sign" }).getAttribute("href"),
  ).toBe("/claims/CLM-1004");

  const row = screen.getByRole("row", { name: /CLM-1003/ });
  expect(within(row).getByText("Approved")).toBeDefined();
  expect(within(row).getByText("$420.00")).toBeDefined();
  expect(within(row).getByText("$730.00 less")).toBeDefined();
  expect(within(row).getByText("Baggage")).toBeDefined();
  expect(screen.getAllByText("$1,150.00")).toHaveLength(3);
  expect(screen.getByText("Showing 3 of 3")).toBeDefined();
});

it("filters the queue by state", async () => {
  stubApi({
    "GET /api/claims": [
      summary,
      { ...summary, claim_id: "CLM-1003", status: "in_progress" },
    ],
  });
  renderAt("/");
  fireEvent.click(await screen.findByRole("button", { name: "In progress 1" }));
  expect(screen.queryByRole("link", { name: "CLM-1002" })).toBeNull();
  const row = screen.getByRole("row", { name: /CLM-1003/ });
  expect(within(row).getByText("In progress")).toBeDefined();
  expect(screen.getByText("Showing 1 of 1")).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "All 2" }));
  expect(screen.getByRole("link", { name: "CLM-1002" })).toBeDefined();
});

it("shows twelve claims, then the rest", async () => {
  stubApi({
    "GET /api/claims": Array.from({ length: 25 }, (_, i) => ({
      ...summary,
      claim_id: `CLM-${String(1001 + i)}`,
    })),
  });
  renderAt("/");
  await screen.findByRole("link", { name: "CLM-1001" });
  expect(screen.getAllByRole("row")).toHaveLength(13);
  expect(screen.getByText("Showing 12 of 25")).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Show 13 more" }));
  expect(screen.getAllByRole("row")).toHaveLength(26);
  expect(screen.queryByRole("button", { name: /more/ })).toBeNull();
});

it("switches between light and dark and remembers it", () => {
  stubApi({});
  renderAt("/nowhere");
  const toggle = screen.getByRole("button", { name: "Dark mode" });
  expect(document.documentElement.dataset.theme).toBe("light");
  expect(toggle.getAttribute("aria-pressed")).toBe("false");
  fireEvent.click(toggle);
  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(toggle.getAttribute("aria-pressed")).toBe("true");
  cleanup();
  renderAt("/nowhere");
  expect(document.documentElement.dataset.theme).toBe("dark");
  fireEvent.click(screen.getByRole("button", { name: "Dark mode" }));
  expect(document.documentElement.dataset.theme).toBe("light");
});

it("starts from the system's color scheme", () => {
  preferDark(true);
  stubApi({});
  renderAt("/nowhere");
  expect(document.documentElement.dataset.theme).toBe("dark");
});

it("shows an error when the queue can't load", async () => {
  stubApi({ "GET /api/claims": new Refusal(500, "The backend is down") });
  renderAt("/");
  expect((await screen.findByRole("alert")).textContent).toBe(
    "The backend is down",
  );
});

it("shows a claim in full", async () => {
  stubApi({
    "GET /api/claims/CLM-1002": claim,
    "GET /api/policies/POL-2002": policy,
    "GET /api/customers/CUS-3002/claims": history,
  });
  renderAt("/claims/CLM-1002");
  expect(await screen.findByText(claim.story)).toBeDefined();
  expect(
    screen.getByRole("heading", { name: claim.summary, level: 1 }),
  ).toBeDefined();
  expect(screen.getByText("Wool suit")).toBeDefined();
  const total = screen.getByRole("rowheader", { name: "Total" }).closest("tr");
  expect(total?.textContent).toContain("$1,150.00");
  expect(screen.getByText("One checked bag not delivered.")).toBeDefined();
  expect(screen.getByText("Carrier report")).toBeDefined();
  expect(await screen.findByText("Premium")).toBeDefined();
  expect(screen.getByText("Electronics Plus")).toBeDefined();
  expect(
    screen.getByText("Prague, Czech Republic, Jun 20, 2026 to Jun 30, 2026"),
  ).toBeDefined();
  expect(
    await screen.findByText("Checked bag arrived 30 hours late in Lisbon"),
  ).toBeDefined();
  expect(screen.getByText("Waiting")).toBeDefined();
});

it("shows a policy without add-ons and a customer with no earlier claims", async () => {
  stubApi({
    "GET /api/claims/CLM-1002": claim,
    "GET /api/policies/POL-2002": { ...policy, add_ons: [] },
    "GET /api/customers/CUS-3002/claims": [],
  });
  renderAt("/claims/CLM-1002");
  expect(await screen.findByText("None")).toBeDefined();
  expect(await screen.findByText("No earlier claims")).toBeDefined();
});

it("says when a claim doesn't exist, and stops asking for it", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const fetchMock = stubApi({});
  renderAt("/claims/CLM-9999");
  expect(await screen.findByText("Claim not found")).toBeDefined();
  await vi.advanceTimersByTimeAsync(5000);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  vi.useRealTimers();
});

it("shows other errors loading a claim", async () => {
  stubApi({ "GET /api/claims/CLM-1002": new Refusal(500, "Server error") });
  renderAt("/claims/CLM-1002");
  expect((await screen.findByRole("alert")).textContent).toBe("Server error");
});

it("shows the agent's instructions read only", async () => {
  stubApi({ "GET /api/instructions": { text: "# UnderCover Agent" } });
  renderAt("/instructions");
  expect(await screen.findByText("# UnderCover Agent")).toBeDefined();
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(within(screen.getByRole("main")).queryByRole("button")).toBeNull();
});

it("says when a page doesn't exist", () => {
  stubApi({});
  renderAt("/nowhere");
  expect(screen.getByText("Page not found")).toBeDefined();
});
