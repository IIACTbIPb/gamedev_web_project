-- Боец стал Воином. Герои прежнего, тестового Воина остаются в базе под именем Swordsman.
UPDATE "characters" SET "class_id" = CASE "class_id" WHEN 'Warrior' THEN 'Swordsman' ELSE 'Warrior' END WHERE "class_id" IN ('Warrior', 'Brawler');
