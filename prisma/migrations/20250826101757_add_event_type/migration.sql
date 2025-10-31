/*
  Warnings:

  - You are about to drop the `DiscountAnalytics` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "DiscountAnalytics";
PRAGMA foreign_keys=on;

-- CreateTable
CREATE TABLE "discount_analytics" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shopId" TEXT NOT NULL,
    "discountId" TEXT NOT NULL,
    "discountType" TEXT NOT NULL,
    "discountCode" TEXT,
    "discountAmount" REAL NOT NULL,
    "originalPrice" REAL NOT NULL,
    "finalPrice" REAL NOT NULL,
    "cartValue" REAL NOT NULL,
    "cartSize" INTEGER NOT NULL,
    "productIds" TEXT NOT NULL,
    "purchasedProductIds" TEXT,
    "customerId" TEXT,
    "customerEmail" TEXT,
    "deviceType" TEXT,
    "userAgent" TEXT,
    "ipAddress" TEXT,
    "country" TEXT,
    "conversionRate" REAL,
    "eventType" TEXT,
    "appliedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "error_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shopId" TEXT NOT NULL,
    "errorType" TEXT NOT NULL,
    "errorMessage" TEXT,
    "discountId" TEXT,
    "customerId" TEXT,
    "metadata" JSONB,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
