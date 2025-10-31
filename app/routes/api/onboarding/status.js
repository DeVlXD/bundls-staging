export default function handler(req, res) {
    // For now, just return a simple test response
    console.log('Status API called');
    res.json({ 
      onboardingCompleted: false,
      test: 'status API working' 
    });
  }