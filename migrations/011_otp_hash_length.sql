/*
  Migration 011: Widen dbo.otp.OTP column so SHA-256 hashed OTP digests
  (64 hex characters) can be stored securely instead of plaintext OTP codes.
*/

USE [MMRDA_Life_Certificate];
GO

IF COL_LENGTH('dbo.otp', 'OTP') IS NOT NULL
BEGIN
    ALTER TABLE dbo.otp ALTER COLUMN OTP VARCHAR(128) NOT NULL;
END
GO
