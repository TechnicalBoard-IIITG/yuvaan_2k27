"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";

type Draft = { name: string; email: string; college: string; category: string; message: string };

export function InquiryForm({ draft, onAccepted, children }: {
  draft: Draft;
  onAccepted: () => void;
  children: ReactNode;
}) {
  const attempt = useRef<{ body: string; id: string } | null>(null);
  const inFlight = useRef(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    setError("");
    try {
      const body = JSON.stringify(draft);
      if (attempt.current?.body !== body) attempt.current = { body, id: crypto.randomUUID() };
      const { id } = attempt.current;
      const token = await fetch("/api/v1/auth/csrf-token", { cache: "no-store", signal: AbortSignal.timeout(15000) });
      if (!token.ok) throw new Error();
      const { data } = await token.json();
      const response = await fetch("/api/v1/contact-inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": data.csrfToken, "Idempotency-Key": id },
        body,
        signal: AbortSignal.timeout(15000),
      });
      const result = await response.json();
      if (!response.ok || result.success !== true || result.data?.id !== id) {
        setError(result.error?.message || "Could not confirm receipt. Please try again.");
        return;
      }
      onAccepted();
    } catch {
      setError("Could not confirm receipt. Your message is still here. Please try again.");
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }

  return (
    <form onSubmit={submit} aria-busy={sending}>
      <fieldset className="min-w-0 space-y-5" disabled={sending}>{children}</fieldset>
      {sending && <p role="status">Sending your message…</p>}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
