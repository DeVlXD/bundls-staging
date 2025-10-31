import React, { useState } from 'react';

export default function ApiTesting() {
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);

  const addResult = (message, type = 'info') => {
    const timestamp = new Date().toLocaleTimeString();
    setResults(prev => [...prev, { message, type, timestamp }]);
  };

  const clearResults = () => {
    setResults([]);
  };

  const testStatusAPI = async () => {
    setLoading(true);
    addResult('🧪 Testing Status API...', 'info');
    
    try {
      const response = await fetch('/api/onboarding/status');
      
      addResult(`📊 Status Code: ${response.status}`, response.ok ? 'success' : 'error');
      
      if (response.ok) {
        const data = await response.json();
        addResult(`✅ Status Response: ${JSON.stringify(data)}`, 'success');
      } else {
        const errorText = await response.text();
        addResult(`❌ Status Error: ${errorText}`, 'error');
      }
    } catch (error) {
      addResult(`❌ Status Failed: ${error.message}`, 'error');
    }
    
    setLoading(false);
  };

  const testCompleteAPI = async () => {
    setLoading(true);
    addResult('🧪 Testing Complete API...', 'info');
    
    try {
      const response = await fetch('/api/onboarding/complete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        }
      });
      
      addResult(`📊 Status Code: ${response.status}`, response.ok ? 'success' : 'error');
      
      if (response.ok) {
        const data = await response.json();
        addResult(`✅ Complete Response: ${JSON.stringify(data)}`, 'success');
      } else {
        const errorText = await response.text();
        addResult(`❌ Complete Error: ${errorText}`, 'error');
      }
    } catch (error) {
      addResult(`❌ Complete Failed: ${error.message}`, 'error');
    }
    
    setLoading(false);
  };

  const testBothAPIs = async () => {
    clearResults();
    addResult('🚀 Testing Both APIs...', 'info');
    await testStatusAPI();
    await new Promise(resolve => setTimeout(resolve, 1000)); // 1 second delay
    await testCompleteAPI();
    addResult('🎯 API Testing Complete!', 'success');
  };

  const getResultColor = (type) => {
    switch (type) {
      case 'success': return '#00a047';
      case 'error': return '#d72c0d';
      case 'info': return '#006fbb';
      default: return '#202223';
    }
  };

  return (
    <div style={{
      padding: '40px',
      backgroundColor: '#f6f6f7',
      minHeight: '100vh'
    }}>
      <div style={{
        maxWidth: '800px',
        margin: '0 auto',
        backgroundColor: '#ffffff',
        borderRadius: '12px',
        border: '1px solid #e1e3e5',
        boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
        padding: '32px'
      }}>
        {/* Header */}
        <div style={{ marginBottom: '32px' }}>
          <h1 style={{ 
            margin: '0 0 8px 0', 
            fontSize: '28px', 
            fontWeight: 600, 
            color: '#202223' 
          }}>
            🧪 API Tester
          </h1>
          <p style={{ 
            margin: 0, 
            fontSize: '16px', 
            color: '#6d7175' 
          }}>
            Test your Remix onboarding API endpoints
          </p>
        </div>

        {/* Test Buttons */}
        <div style={{ 
          display: 'flex', 
          gap: '12px', 
          marginBottom: '24px',
          flexWrap: 'wrap'
        }}>
          <button
            onClick={testStatusAPI}
            disabled={loading}
            style={{
              padding: '12px 20px',
              backgroundColor: '#006fbb',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              fontSize: '14px',
              fontWeight: 500,
              cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? 0.6 : 1,
              transition: 'all 0.2s ease'
            }}
          >
            Test Status API (GET)
          </button>
          
          <button
            onClick={testCompleteAPI}
            disabled={loading}
            style={{
              padding: '12px 20px',
              backgroundColor: '#00a047',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              fontSize: '14px',
              fontWeight: 500,
              cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? 0.6 : 1,
              transition: 'all 0.2s ease'
            }}
          >
            Test Complete API (POST)
          </button>
          
          <button
            onClick={testBothAPIs}
            disabled={loading}
            style={{
              padding: '12px 20px',
              backgroundColor: '#8b5cf6',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              fontSize: '14px',
              fontWeight: 500,
              cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? 0.6 : 1,
              transition: 'all 0.2s ease'
            }}
          >
            Test Both APIs
          </button>
          
          <button
            onClick={clearResults}
            style={{
              padding: '12px 20px',
              backgroundColor: '#ffffff',
              color: '#6d7175',
              border: '1px solid #c9cccf',
              borderRadius: '8px',
              fontSize: '14px',
              cursor: 'pointer',
              transition: 'all 0.2s ease'
            }}
          >
            Clear Results
          </button>
        </div>

        {/* Loading Indicator */}
        {loading && (
          <div style={{
            padding: '16px',
            backgroundColor: '#f0f8ff',
            borderRadius: '8px',
            marginBottom: '16px',
            border: '1px solid #b3d7ff'
          }}>
            <div style={{ color: '#006fbb', fontWeight: 500 }}>
              ⏳ Testing APIs...
            </div>
          </div>
        )}

        {/* Results */}
        <div>
          <h2>Test Results:</h2>
          <div style={{
            minHeight: '200px',
            maxHeight: '500px',
            overflowY: 'auto',
            backgroundColor: '#f6f6f7',
            borderRadius: '8px',
            padding: '16px',
            border: '1px solid #e1e3e5'
          }}>
            {results.length === 0 ? (
              <div style={{ 
                color: '#6d7175', 
                fontStyle: 'italic',
                textAlign: 'center',
                paddingTop: '60px'
              }}>
                No tests run yet. Click a button above to start testing!
              </div>
            ) : (
              results.map((result, index) => (
                <div
                  key={index}
                  style={{
                    margin: '8px 0',
                    padding: '12px',
                    borderRadius: '6px',
                    borderLeft: `4px solid ${getResultColor(result.type)}`,
                    backgroundColor: 
                      result.type === 'success' ? '#f3f8f2' :
                      result.type === 'error' ? '#fef2f2' : '#f0f8ff'
                  }}
                >
                  <div style={{ 
                    color: getResultColor(result.type), 
                    fontWeight: 500,
                    marginBottom: '4px'
                  }}>
                    {result.message}
                  </div>
                  <div style={{ 
                    color: '#6d7175', 
                    fontSize: '12px' 
                  }}>
                    {result.timestamp}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* API Info */}
        <div style={{ 
          marginTop: '32px',
          padding: '16px',
          backgroundColor: '#f6f6f7',
          borderRadius: '8px',
          border: '1px solid #e1e3e5'
        }}>
          <h3 style={{ margin: '0 0 12px 0', fontSize: '16px', color: '#202223' }}>
            API Endpoints Being Tested:
          </h3>
          <div style={{ fontSize: '14px', color: '#6d7175' }}>
            <div style={{ marginBottom: '4px' }}>
              <strong>GET</strong> /api/onboarding/status
            </div>
            <div>
              <strong>POST</strong> /api/onboarding/complete
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}