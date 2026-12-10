import { Router } from "express";
import { prisma } from "../prisma";
import { normalizeEmail } from "../validation";
import { getHttpStatus } from "../errors";

const router = Router();

router.post("/", async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);

    if (!email) {
      return res.status(400).json({
        message: "A valid email is required",
      });
    }

    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      return res.status(409).json({
        message: "User already exists",
      });
    }

    const user = await prisma.user.create({
      data: { email },
    });

    return res.status(201).json(user);
  } catch (error) {
    console.error(error);

    const status = getHttpStatus(error);
    return res.status(status).json({
      message: status === 409 ? "User already exists" : "Internal server error",
    });
  }
});

export default router;