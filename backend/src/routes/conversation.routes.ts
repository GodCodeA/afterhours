
import { Router } from "express";
import { prisma } from "../prisma";
import { isUuid } from "../validation";
import { getHttpStatus } from "../errors";

const router = Router();

// Создание нового диалога
router.post("/", async (req, res) => {
  try {
    const { userId, characterId } = req.body ?? {};

    if (!isUuid(userId) || !isUuid(characterId)) {
      return res.status(400).json({
        message: "Valid userId and characterId are required",
      });
    }

    const conversation = await prisma.conversation.create({
      data: {
        userId,
        characterId,
      },
    });

    return res.status(201).json(conversation);
  } catch (error) {
    console.error(error);
    const status = getHttpStatus(error);

    return res.status(status).json({
      message:
        status === 404
          ? "User or character not found"
          : "Could not create conversation",
    });
  }
});

// Получение истории диалога
router.get("/:id", async (req, res) => {
  try {
    if (!isUuid(req.params.id)) {
      return res.status(400).json({
        message: "Invalid conversation ID",
      });
    }

    const conversation = await prisma.conversation.findUnique({
      where: {
        id: req.params.id,
      },
      include: {
        messages: {
          orderBy: {
            createdAt: "asc",
          },
        },
      },
    });

    if (!conversation) {
      return res.status(404).json({
        message: "Conversation not found",
      });
    }

    return res.json(conversation);
  } catch (error) {
    console.error(error);
    const status = getHttpStatus(error);

    return res.status(status).json({
      message: "Could not fetch conversation",
    });
  }
});

export default router;
