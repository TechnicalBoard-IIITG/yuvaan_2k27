import type { Request, RequestHandler } from "express";
import type { SessionData } from "express-session";
import { prisma } from "../../lib/prisma.js";

const connections = new Set<() => void>();

export function closeDashboardStreams() {
  for (const end of connections) end();
}

async function staffSessionValid(req: Request) {
  const session = await new Promise<SessionData | null | undefined>(
    (resolve, reject) =>
      req.sessionStore.get(req.sessionID, (error, data) =>
        error ? reject(error) : resolve(data),
      ),
  );
  if (
    !session?.userId ||
    session.userId !== req.authUser?.id ||
    (session.cookie.expires &&
      new Date(session.cookie.expires).getTime() <= Date.now())
  )
    return false;
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { role: true, sessionVersion: true, emailVerifiedAt: true },
  });
  return (
    user?.role === req.authUser.role &&
    !!user.emailVerifiedAt &&
    user.sessionVersion === session.sessionVersion
  );
}

export const streamDashboardChanges: RequestHandler = async (req, res) => {
  const header = req.get("Last-Event-ID");
  let cursor = header && /^\d{1,19}$/.test(header) ? BigInt(header) : null;
  let timer: NodeJS.Timeout | undefined;
  let closed = false;
  let first = true;
  let lastWrite = Date.now();
  const close = () => {
    closed = true;
    clearTimeout(timer);
    connections.delete(close);
    if (!res.writableEnded) res.end();
  };
  connections.add(close);
  res.once("close", close);
  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-store, no-transform",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();

  async function poll() {
    try {
      const last = cursor;
      const batch = await prisma.$transaction(
        async (tx) => {
          const { _min, _max } = await tx.dashboardChange.aggregate({
            _min: { id: true },
            _max: { id: true },
          });
          const head = _max.id ?? 0n;
          if (last === null || last > head || last < (_min.id ?? 1n) - 1n) {
            return { type: "snapshot", id: head, data: [] };
          }
          if (last === head) return { type: "ready", id: head, data: [] };
          const rows = await tx.dashboardChange.findMany({
            where: { id: { gt: last } },
            orderBy: { id: "asc" },
            take: 128,
          });
          return {
            type: "changes",
            id: rows.at(-1)!.id,
            data: rows.map(({ resource, recordId }) => ({
              resource,
              recordId,
            })),
          };
        },
        { isolationLevel: "RepeatableRead" },
      );
      if (closed) return;
      if (!(await staffSessionValid(req))) {
        if (!closed) res.write("event: access-ended\ndata: {}\n\n");
        close();
        return;
      }
      if (closed) return;
      if (batch.type !== "ready" || first || Date.now() - lastWrite > 15000) {
        const frame =
          batch.type === "ready" && !first
            ? ": heartbeat\n\n"
            : `id: ${batch.id}\nevent: ${batch.type}\ndata: ${JSON.stringify(batch.data)}\n\n`;
        if (!res.write(frame)) {
          close();
          return;
        }
        lastWrite = Date.now();
      }
      first = false;
      cursor = batch.id;
      timer = setTimeout(poll, batch.data.length === 128 ? 0 : 1000);
    } catch {
      // EventSource reconnects with its last received ID.
      close();
    }
  }
  await poll();
};
