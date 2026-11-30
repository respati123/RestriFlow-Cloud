-- Phase S. Every user has a name. The column is nullable: accounts made before this change, and clients that do not send
-- a name yet, stay valid. Registration and the name change check the length (1 to 80 characters).
ALTER TABLE users ADD COLUMN IF NOT EXISTS name TEXT;
