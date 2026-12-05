import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it("matches a page for / instead of falling back to not found", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/");

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });
});

// Legacy screen routing remains inside the root page.
describe("Legacy route compatibility", () => {
  it("keeps approval identifiers while selecting the canonical hub tab", async () => {
    const { resolveAlias, ADMIN_NAV } = await import("@/workos/legacy/nav")
    const route = resolveAlias(["admin", "duyet", "AIS-1"])
    expect(route).toEqual(["admin", "hop-thu", "duyet", "AIS-1"])
    expect(ADMIN_NAV.find(section => section.id === route?.[1])?.tabs.find(tab => tab.slug === route?.[2])?.component).toBe("Approvals")
  })
})
