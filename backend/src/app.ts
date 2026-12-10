import express from "express";
import cors from "cors";
import { prisma } from "./prisma";
import userRoutes from "./routes/user.routes";
import conversationRoutes from "./routes/conversation.routes";
import messageRoutes from "./routes/message.routes";
import newsRoutes from "./routes/news.routes";
import preferenceRoutes from "./routes/preference.routes";
import initiativeRoutes from "./routes/initiative.routes";
import { getHttpStatus } from "./errors";

export const app = express();

const allowedOrigin = process.env.CORS_ORIGIN?.trim();
app.use(cors(allowedOrigin ? { origin: allowedOrigin } : undefined));
app.use(express.json());
app.use("/api/users", userRoutes);
app.use("/api/conversations", conversationRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/news", newsRoutes);
app.use("/api/preferences", preferenceRoutes);
app.use("/api/initiative", initiativeRoutes);

app.get("/", (_req, res) => {
  res.json({
    message: "AfterHours API is running!",
  });
});

app.get("/api/character", async (_req, res) => {
  try {
    const character = await prisma.character.findFirst({
      where: {
        name: "Alex",
        city: "Tokyo",
      },
      include: {
        friends: true,
        moodHistory: {
          orderBy: {
            createdAt: "desc",
          },
          take: 5,
        },
        lifeEvents: {
          orderBy: {
            eventDate: "desc",
          },
          take: 5,
        },
      },
    });

    if (!character) {
      return res.status(404).json({
        message: "Character not found",
      });
    }

    return res.json(character);
  } catch (error) {
    console.error("Error fetching character:", error);

    return res.status(getHttpStatus(error)).json({
      message: "Could not fetch character",
    });
  }
});

app.use(
  (
    error: unknown,
    _req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) => {
    if (res.headersSent) {
      return next(error);
    }

    const status = getHttpStatus(error);
    return res.status(status).json({
      message: status === 400 ? "Invalid request body" : "Internal server error",
    });
  },
);
