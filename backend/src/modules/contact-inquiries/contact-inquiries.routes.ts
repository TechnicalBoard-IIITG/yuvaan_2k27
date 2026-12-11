import { Router } from "express";
import { z } from "zod";
import { Prisma } from "../../generated/client.js";
import { prisma } from "../../lib/prisma.js";
import { csrfProtection } from "../../middleware/csrf.middleware.js";

const fields = z.strictObject({
  name: z.string().trim().min(1).max(100),
  email: z.email().max(254),
  college: z.string().trim().max(200).optional(),
  category: z.string().trim().min(1).max(100),
  message: z.string().trim().min(1).max(5000),
});

export const contactInquiriesRouter = Router();

contactInquiriesRouter.post("/", csrfProtection, async (req, res, next) => {
  const key = z.uuid().safeParse(req.get("Idempotency-Key"));
  const input = fields.safeParse(req.body);
  if (!key.success || !input.success) {
    res.status(400).json({ success: false, error: {
      code: "INVALID_INQUIRY",
      message: input.success ? "The submission reference is invalid." :
        "Check the " + String(input.error.issues[0]?.path[0] ?? "inquiry") + " field and try again.",
    } });
    return;
  }

  const { name, email, category, message, college } = input.data;
  const data = { id: key.data, name, email, categoryId: category, message, college: college || null };
  try {
    const { count } = await prisma.contactInquiry.createMany({ data: [data], skipDuplicates: true });
    if (!count) {
      const prior = await prisma.contactInquiry.findUniqueOrThrow({ where: { id: data.id } });
      if (prior.name !== name || prior.email !== email || prior.categoryId !== category ||
          prior.college !== data.college || prior.message !== message) {
        res.status(409).json({ success: false, error: {
          code: "INQUIRY_KEY_REUSED", message: "This submission reference already belongs to another inquiry.",
        } });
        return;
      }
    }
    res.status(count ? 201 : 200).json({ success: true, data: { id: data.id } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      res.status(400).json({ success: false, error: {
        code: "UNKNOWN_CATEGORY", message: "Choose a current inquiry type and try again.",
      } });
      return;
    }
    next(error);
  }
});
