"use server";

import { runTool, tools } from "@viewing/core";
import { occupantAgency, publicContext } from "@viewing/core/public";
import { revalidatePath } from "next/cache";
import { readAvailabilityForm } from "@/lib/availability-form";

export type OccupantFormState = { saved?: boolean; conflicts?: number; error?: boolean } | undefined;

/** The owner or tenant saves the weekly times their home can be visited, the days they're away and their notice. */
export async function saveOccupantAvailabilityAction(token: string, _state: OccupantFormState, form: FormData): Promise<OccupantFormState> {
  const found = await occupantAgency(token);
  if (!found) return { error: true };
  try {
    const result = await runTool(tools.setOccupantAvailability, publicContext(found.agencyId), { token, ...readAvailabilityForm(form) });
    revalidatePath(`/s/${token}`);
    return { saved: true, conflicts: result.conflicts };
  } catch (error) {
    console.error(error);
    return { error: true };
  }
}

export type ProblemState = { sent?: boolean; error?: boolean } | undefined;

/** "I can't make this time": the agent gets an urgent draft; the viewing stays until the visitor moves it. */
export async function reportProblemAction(token: string, appointmentId: string, _state: ProblemState, form: FormData): Promise<ProblemState> {
  const found = await occupantAgency(token);
  if (!found) return { error: true };
  try {
    await runTool(tools.reportOccupantProblem, publicContext(found.agencyId), { token, appointmentId, note: String(form.get("note") ?? "").trim() || undefined });
    return { sent: true };
  } catch (error) {
    console.error(error);
    return { error: true };
  }
}
