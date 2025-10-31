// app/routes/app.start-trial.jsx
import { json } from "@remix-run/node";
import { authenticate } from "../shopify.server";
import { startTrial, getTrialData } from "../utils/trialUtils";

export async function action({ request }) {
  const { session } = await authenticate.admin(request);
  
  try {
    // Check if trial already exists
    const existingTrial = await getTrialData(session);
    if (existingTrial) {
      return json({ 
        success: false, 
        error: "Trial already started for this store" 
      });
    }

    // Start the trial
    const result = await startTrial(session);
    
    if (result.success) {
      return json({ 
        success: true, 
        message: "28-day free trial started successfully!",
        trialData: result.trialData
      });
    } else {
      return json({ 
        success: false, 
        error: result.error 
      });
    }
  } catch (error) {
    console.error("Error starting trial:", error);
    return json({ 
      success: false, 
      error: "Failed to start trial" 
    });
  }
}

// This route can also handle GET requests to check trial status
export async function loader({ request }) {
  const { session } = await authenticate.admin(request);
  
  try {
    const trialData = await getTrialData(session);
    return json({ trialData });
  } catch (error) {
    return json({ trialData: null });
  }
}