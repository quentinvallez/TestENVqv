/** Reads the weekly visiting times, days away and notice from an availability form (owner's link or the listing's Owner tab). */
export function readAvailabilityForm(form: FormData) {
  const toMinutes = (value: FormDataEntryValue | null) => {
    const [h, m] = String(value ?? "").split(":").map(Number);
    return (h ?? 0) * 60 + (m ?? 0);
  };
  const windows = [0, 1, 2, 3, 4, 5, 6]
    .filter((day) => form.get(`on-${day}`) === "on")
    .map((weekday) => ({ weekday, startMinute: toMinutes(form.get(`start-${weekday}`)), endMinute: toMinutes(form.get(`end-${weekday}`)) }));
  const from = form.getAll("away-from").map(String);
  const to = form.getAll("away-to").map(String);
  const away = from.map((f, i) => ({ from: f, to: to[i] || f })).filter((a) => a.from);
  const notice = Number(form.get("notice"));
  return { windows, away, viewingNoticeHours: notice > 0 ? notice : null };
}
