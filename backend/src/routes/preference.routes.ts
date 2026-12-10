import { Router } from "express";
import {
  getUserPreferences,
  updateUserPreferences,
  resetUserPreferences,
} from "../services/preference.service";
import { isUuid, parsePreferencePatch } from "../validation";
import { getHttpStatus } from "../errors";

const router = Router();

// Get preferences
router.get("/:userId", async (req, res) => {
  try {
    if (!isUuid(req.params.userId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const preferences = await getUserPreferences(req.params.userId);
    return res.json(preferences);
  } catch (error) {
    console.error(error);
    const status = getHttpStatus(error);
    return res.status(status).json({ message: "Could not get preferences" });
  }
});

// Update preferences
router.patch("/:userId", async (req, res) => {
  try {
    if (!isUuid(req.params.userId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const patch = parsePreferencePatch(req.body);

    if (!patch) {
      return res.status(400).json({ message: "Invalid preferences" });
    }

    const preferences = await updateUserPreferences(req.params.userId, patch);

    return res.json(preferences);
  } catch (error) {
    console.error(error);
    const status = getHttpStatus(error);
    return res.status(status).json({ message: "Could not update preferences" });
  }
});

// Reset preferences
router.post("/:userId/reset", async (req, res) => {
  try {
    if (!isUuid(req.params.userId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const preferences = await resetUserPreferences(req.params.userId);
    return res.json(preferences);
  } catch (error) {
    console.error(error);
    const status = getHttpStatus(error);
    return res.status(status).json({ message: "Could not reset preferences" });
  }
});

export default router;