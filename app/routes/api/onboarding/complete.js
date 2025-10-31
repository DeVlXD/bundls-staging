export default function handler(req, res) {
    console.log('Complete API called');
    res.json({ 
      success: true,
      test: 'complete API working' 
    });
  }