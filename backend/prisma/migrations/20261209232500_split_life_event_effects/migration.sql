ALTER TABLE "LifeEvent" RENAME COLUMN "moodEffect" TO "energyEffect";
ALTER TABLE "LifeEvent" ADD COLUMN "moodEffect" "MoodType";
