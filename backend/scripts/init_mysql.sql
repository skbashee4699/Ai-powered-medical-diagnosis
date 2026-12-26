-- Run this script in MySQL Workbench or mysql CLI to create the MedVision AI database
CREATE DATABASE IF NOT EXISTS medvision_ai
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

-- Optional dedicated app user (recommended over root in production):
-- CREATE USER 'medvision'@'localhost' IDENTIFIED BY 'StrongPassword123!';
-- GRANT ALL PRIVILEGES ON medvision_ai.* TO 'medvision'@'localhost';
-- FLUSH PRIVILEGES;

USE medvision_ai;
SELECT 'medvision_ai database ready' AS status;
