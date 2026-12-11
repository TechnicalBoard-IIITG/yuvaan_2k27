import { Router, type RequestHandler } from "express";
import { request } from "node:http";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { prisma } from "../../lib/prisma.js";

const root = resolve(process.env.PREVIEW_ROOT || fileURLToPath(new URL("../../../.preview", import.meta.url)));

function control(path: "/status" | "/publish" | "/rollback"): RequestHandler {
  return async (_req, res) => {
    const upstream = await new Promise<{ code: number; body: Record<string, unknown> }>((resolve, reject) => {
      const call = request({ socketPath: join(root, "publish.sock"), path, method: path === "/status" ? "GET" : "POST" }, async response => {
        try {
          let body = "";
          for await (const chunk of response) body += chunk;
          resolve({ code: response.statusCode ?? 502, body: JSON.parse(body) });
        } catch (error) { reject(error); }
      });
      call.once("error", reject);
      call.end();
    }).catch(() => null);
    res.set("Cache-Control", "no-store");
    if (!upstream || upstream.code >= 400) {
      res.status(upstream?.code ?? 503).json({ error: { message: upstream?.body.message ?? "The local publication gateway is unavailable." } });
      return;
    }
    const version = await prisma.publicContentRevision.findUniqueOrThrow({ where: { singleton: true } });
    const saved = String(version.revision);
    res.status(upstream.code).json({ success: true, data: { ...upstream.body, saved, pending: saved !== upstream.body.active } });
  };
}

export const publicationApi = Router();
publicationApi.get("/", control("/status"));
publicationApi.post("/publish", control("/publish"));
publicationApi.post("/rollback", control("/rollback"));
