"use client";

"use client";

import { Check } from "lucide-react";
import { useT } from "@/lib/i18n";
import type { Job, JobStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const STEP_ORDER: JobStatus[] = ["REQUESTED", "ACCEPTED", "EN_ROUTE", "ARRIVED", "IN_PROGRESS", "COMPLETED"];

export const STATUS_LABEL: Record<JobStatus, string> = {
  REQUESTED: "Waiting for provider to accept",
  ACCEPTED: "Provider accepted",
  EN_ROUTE: "Provider is on the way",
  ARRIVED: "Provider has arrived",
  IN_PROGRESS: "Work in progress",
  COMPLETED: "Job completed",
  CANCELLED: "Job cancelled",
};

export function JobSteps({ status }: { status: JobStatus }) {
  const { t } = useT();
  const idx = STEP_ORDER.indexOf(status);
  return (
    <ol className="flex items-center gap-1">
      {STEP_ORDER.map((s, i) => (
        <li key={s} className="flex flex-1 flex-col items-center gap-1">
          <span
            className={cn(
              "flex size-6 items-center justify-center rounded-full border-2 text-[10px] font-bold",
              i < idx && "border-success bg-success text-white",
              i === idx && "border-primary bg-primary text-primary-foreground",
              i > idx && "border-muted-foreground/30 text-muted-foreground"
            )}
          >
            {i < idx ? <Check className="size-3.5" /> : i + 1}
          </span>
          <span className={cn("text-center text-[10px] leading-tight", i === idx ? "font-semibold" : "text-muted-foreground")}>
            {t(`step_${s}` as Parameters<typeof t>[0])}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function jobTotal(job: Job) {
  const quote = job.quote?.status === "APPROVED" ? job.quote.items.reduce((a, i) => a + i.amount, 0) : 0;
  return job.price.total + quote;
}
