import { Router } from "express";
import { generateInitiativeMessage } from "../services/initiative.service";
import { isUuid } from "../validation";
import { getHttpStatus } from "../errors";

const router = Router();

router.post("/:conversationId", async (req, res) => {
  try {
    const { conversationId } = req.params;

    if (!isUuid(conversationId)) {
      return res.status(400).json({
        message: "Invalid conversation ID",
      });
    }

    const message = await generateInitiativeMessage(conversationId);

    if (!message) {
      return res.status(200).json({
        message: "Initiative is disabled",
      });
    }

    return res.status(201).json(message);
  } catch (error) {
    console.error("Initiative error:", error);
    const status = getHttpStatus(error);

    return res.status(status).json({
      error:
        status === 503
          ? "AI service temporarily unavailable"
          : status === 404
            ? "Conversation not found"
            : "Failed to generate initiative message",
    });
  }
});

export default router;