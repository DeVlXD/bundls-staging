// middleware/trialChecker.js
import { PrismaClient } from '@prisma/client';
import { isTrialExpired } from '../utils/trialManager';

const prisma = new PrismaClient();

export async function checkAndExpireTrials() {
  try {
    // Find all active trials
    const activeTrials = await prisma.subscription.findMany({
      where: {
        isOnTrial: true,
        status: "TRIAL"
      },
      include: {
        shop: true
      }
    });

    // Check each trial for expiration
    const expiredTrials = [];
    for (const subscription of activeTrials) {
      if (isTrialExpired(subscription.trialStartDate)) {
        // Expire this trial
        await prisma.subscription.update({
          where: { id: subscription.id },
          data: {
            isOnTrial: false,
            status: "TRIAL_EXPIRED",
            name: "Free"
          }
        });
        
        expiredTrials.push({
          shopDomain: subscription.shop.domain,
          subscriptionId: subscription.id
        });
      }
    }

    console.log(`Expired ${expiredTrials.length} trials`);
    return expiredTrials;
  } catch (error) {
    console.error('Error checking trial expirations:', error);
    return [];
  }
}

// Optional: Run this as a daily cron job or on app startup
export async function scheduleTrialExpiration() {
  // Run every 6 hours
  setInterval(async () => {
    await checkAndExpireTrials();
  }, 6 * 60 * 60 * 1000);
}