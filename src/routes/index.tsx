import { lazy, Suspense } from "react";
import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { rpc } from "@/workos/rpc.functions";
import type { ManagedService } from "@/workos/lib/services";
import type { ManagedPlan } from "@/workos/lib/plans";
import { loadChunk } from "@/workos/legacy/lib/chunk-reload";

const WorkOSApp = lazy(() => loadChunk(() => import("@/workos/WorkOSApp")));

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AI Studio — Studio sáng tạo AI cho doanh nghiệp nhỏ" },
      { name: "description", content: "Đặt logo, post, video và landing page; review từng bản nháp và theo dõi tiến độ đến từng bước." },
      { property: "og:title", content: "AI Studio — Studio sáng tạo AI cho doanh nghiệp nhỏ" },
      { property: "og:description", content: "Đặt logo, post, video và landing page; review từng bản nháp và theo dõi tiến độ đến từng bước." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: () => rpc<{ services: ManagedService[]; plans: ManagedPlan[] }>("catalog", "getCatalog", []),
  component: Index,
});

function Index() {
  const { services, plans } = Route.useLoaderData();
  return (
    <ClientOnly fallback={<div className="min-h-screen" />}>
      <Suspense fallback={<div className="min-h-screen" />}>
        <WorkOSApp services={services} plans={plans} />
      </Suspense>
    </ClientOnly>
  );
}
