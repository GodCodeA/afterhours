CREATE INDEX "Friend_characterId_idx" ON "Friend"("characterId");

CREATE INDEX "LifeEvent_characterId_eventDate_idx" ON "LifeEvent"("characterId", "eventDate");
