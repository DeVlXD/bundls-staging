// Updated utils/trialUtils.js with secure trial tracking

export const TRIAL_DURATION_DAYS = 28;

export function calculateTrialEndDate(startDate = new Date()) {
  const endDate = new Date(startDate);
  endDate.setDate(endDate.getDate() + TRIAL_DURATION_DAYS);
  return endDate;
}

export function isTrialActive(trialStartDate, trialEndDate) {
  if (!trialStartDate || !trialEndDate) return false;
  
  const now = new Date();
  const start = new Date(trialStartDate);
  const end = new Date(trialEndDate);
  
  return now >= start && now <= end;
}

// Add to trialUtils.js - TEMPORARY FOR TESTING
export async function resetTrialForTesting(session) {
  try {
    // Get the metafield ID
    const response = await fetch(
      `https://${session.shop}/admin/api/2023-10/metafields.json?namespace=app_trial&key=trial_data`,
      {
        headers: { 'X-Shopify-Access-Token': session.accessToken },
      }
    );

    if (response.ok) {
      const data = await response.json();
      const metafield = data.metafields?.[0];
      
      if (metafield) {
        // Delete the metafield
        const deleteResponse = await fetch(
          `https://${session.shop}/admin/api/2023-10/metafields/${metafield.id}.json`,
          {
            method: 'DELETE',
            headers: { 
              'X-Shopify-Access-Token': session.accessToken,
              'Content-Type': 'application/json',
            },
          }
        );

        if (deleteResponse.ok) {
          return { success: true, message: 'Trial reset successfully' };
        } else {
          return { success: false, error: 'Failed to delete metafield' };
        }
      } else {
        return { success: false, error: 'No trial metafield found' };
      }
    }
    
    return { success: false, error: 'Could not fetch metafield' };
  } catch (error) {
    console.error('Error resetting trial:', error);
    return { success: false, error: error.message };
  }
}

export function getTrialDaysRemaining(trialEndDate) {
  if (!trialEndDate) return 0;
  
  const now = new Date();
  const end = new Date(trialEndDate);
  
  if (now > end) return 0;
  
  const diffTime = end - now;
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  
  return Math.max(0, diffDays);
}

// Get trial data from metafields
export async function getTrialData(session) {
  try {
    const response = await fetch(
      `https://${session.shop}/admin/api/2023-10/metafields.json?namespace=app_trial&key=trial_data`,
      {
        headers: {
          'X-Shopify-Access-Token': session.accessToken,
        },
      }
    );

    if (response.ok) {
      const data = await response.json();
      const metafield = data.metafields?.[0];
      
      if (metafield && metafield.value) {
        return JSON.parse(metafield.value);
      }
    }
    
    return null;
  } catch (error) {
    console.error('Error fetching trial data:', error);
    return null;
  }
}

// Check if store has ever used a trial (active, expired, or otherwise)
export async function hasUsedTrial(session) {
  const trialData = await getTrialData(session);
  return trialData !== null; // If any trial data exists, they've used their trial
}

// Start a new trial - ONLY if never used before
export async function startTrial(session) {
  try {
    // CRITICAL: Check if trial was ever used before
    const alreadyUsedTrial = await hasUsedTrial(session);
    if (alreadyUsedTrial) {
      return { 
        success: false, 
        error: 'Trial has already been used for this store',
        reason: 'trial_already_used'
      };
    }

    const trialStartDate = new Date();
    const trialEndDate = calculateTrialEndDate(trialStartDate);
    
    const trialData = {
      trialStartDate: trialStartDate.toISOString(),
      trialEndDate: trialEndDate.toISOString(),
      trialStatus: 'active',
      trialUsed: true, // Mark that this store has used its trial
      shopId: session.shop, // Store the shop domain for extra tracking
      createdAt: trialStartDate.toISOString()
    };

    const response = await fetch(`https://${session.shop}/admin/api/2023-10/metafields.json`, {
      method: 'POST',
      headers: {
        'X-Shopify-Access-Token': session.accessToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        metafield: {
          namespace: 'app_trial',
          key: 'trial_data',
          value: JSON.stringify(trialData),
          type: 'json'
        }
      }),
    });

    if (response.ok) {
      return { success: true, trialData };
    } else {
      throw new Error('Failed to create trial metafield');
    }
  } catch (error) {
    console.error('Error starting trial:', error);
    return { success: false, error: error.message };
  }
}

// Mark trial as expired (called when trial period ends)
export async function expireTrial(session) {
  try {
    const existingTrial = await getTrialData(session);
    if (!existingTrial) return { success: false, error: 'No trial found' };

    // Update trial status to expired but keep the record
    const updatedTrialData = {
      ...existingTrial,
      trialStatus: 'expired',
      expiredAt: new Date().toISOString()
    };

    // Get the metafield ID to update it
    const response = await fetch(
      `https://${session.shop}/admin/api/2023-10/metafields.json?namespace=app_trial&key=trial_data`,
      {
        headers: { 'X-Shopify-Access-Token': session.accessToken },
      }
    );

    if (response.ok) {
      const data = await response.json();
      const metafield = data.metafields?.[0];
      
      if (metafield) {
        // Update the existing metafield
        const updateResponse = await fetch(
          `https://${session.shop}/admin/api/2023-10/metafields/${metafield.id}.json`,
          {
            method: 'PUT',
            headers: {
              'X-Shopify-Access-Token': session.accessToken,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              metafield: {
                value: JSON.stringify(updatedTrialData)
              }
            }),
          }
        );

        return { success: updateResponse.ok };
      }
    }
    
    return { success: false, error: 'Could not update trial status' };
  } catch (error) {
    console.error('Error expiring trial:', error);
    return { success: false, error: error.message };
  }
}