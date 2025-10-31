import { useEffect } from "react";

export default function ViewDiscounts() {
  useEffect(() => {
    // Redirect to Shopify admin discounts page
    window.open("shopify://admin/discounts", "_top");
  }, []);

  return (
    <div style={{ 
      display: 'flex', 
      justifyContent: 'center', 
      alignItems: 'center', 
      height: '200px',
      flexDirection: 'column',
      gap: '16px'
    }}>
      <p>Redirecting to Shopify Discounts...</p>
      <button 
        onClick={() => window.open("shopify://admin/discounts", "_top")}
        style={{
          padding: '8px 16px',
          backgroundColor: '#007ace',
          color: 'white',
          border: 'none',
          borderRadius: '4px',
          cursor: 'pointer'
        }}
      >
        Click here if not redirected automatically
      </button>
    </div>
  );
}