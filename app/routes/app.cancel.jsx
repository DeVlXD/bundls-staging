import { json, redirect } from "@remix-run/node";
import { useLoaderData, useSubmit } from "@remix-run/react";
import { useState } from "react";
import { authenticate, MONTHLY_PLAN } from "../shopify.server";

// New action function to handle the actual cancellation
export const action = async ({ request }) => {
  const { billing } = await authenticate.admin(request);
  const formData = await request.formData();
  const subscriptionId = formData.get("subscriptionId");
  
  if (!subscriptionId) {
    return json({ error: "Subscription ID is required" }, { status: 400 });
  }

  const cancelledSubscription = await billing.cancel({
    subscriptionId,
    isTest: true,
    prorate: true,
  });

  return redirect("/app");
};

// Modified loader to just provide the subscription data
export const loader = async ({ request }) => {
  const { billing, session } = await authenticate.admin(request);
  const billingCheck = await billing.require({
    plans: [MONTHLY_PLAN],
    onFailure: async () => billing.request({ plan: MONTHLY_PLAN }),
  });

  const subscription = billingCheck.appSubscriptions[0];
  
  return json({ subscription });
};

// Client component with the confirmation modal using standard React
export default function CancelSubscription() {
  const { subscription } = useLoaderData();
  const [showModal, setShowModal] = useState(false);
  const submit = useSubmit();

  const handleCancel = () => {
    setShowModal(true);
  };

  const handleConfirmCancel = () => {
    const formData = new FormData();
    formData.append("subscriptionId", subscription.id);
    submit(formData, { method: "post" });
  };

  const handleCloseModal = () => {
    setShowModal(false);
  };

  // Modal styles
  const modalOverlayStyle = {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    display: showModal ? 'flex' : 'none',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000
  };

  const modalStyle = {
    backgroundColor: 'white',
    borderRadius: '8px',
    padding: '24px',
    maxWidth: '500px',
    width: '100%',
    boxShadow: '0 4px 8px rgba(0, 0, 0, 0.1)'
  };

  const buttonContainerStyle = {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '12px',
    marginTop: '24px'
  };

  const cancelButtonStyle = {
    padding: '8px 16px',
    border: '1px solid #d3d3d3',
    borderRadius: '4px',
    backgroundColor: 'white',
    cursor: 'pointer'
  };

  const confirmButtonStyle = {
    padding: '8px 16px',
    border: 'none',
    borderRadius: '4px',
    backgroundColor: '#d82c0d',
    color: 'white',
    cursor: 'pointer'
  };

  const destructiveButtonStyle = {
    padding: '8px 16px',
    backgroundColor: '#d82c0d',
    color: 'white',
    border: 'none',
    borderRadius: '4px',
    cursor: 'pointer'
  };

  const cardStyle = {
    border: '1px solid #e6e6e6',
    borderRadius: '8px',
    padding: '16px',
    marginBottom: '24px'
  };

  return (
    <div style={{ padding: '24px' }}>
      <h1 style={{ fontSize: '24px', fontWeight: 'bold', marginBottom: '24px' }}>
        Manage Subscription
      </h1>
      
      <div style={cardStyle}>
        <div style={{ marginBottom: '16px' }}>
          <p style={{ fontWeight: 'bold', marginBottom: '8px' }}>
            Current plan: {subscription.name}
          </p>
          <p>
            Status: <span style={{ 
              backgroundColor: subscription.status === "active" ? '#e3f1df' : '#f4f6f8', 
              color: subscription.status === "active" ? '#108043' : '#454f5b',
              padding: '2px 8px',
              borderRadius: '12px',
              fontSize: '14px'
            }}>
              {subscription.status}
            </span>
          </p>
        </div>
        
        <button
          onClick={handleCancel}
          style={destructiveButtonStyle}
        >
          Cancel Subscription
        </button>
      </div>
      
      {/* Modal */}
      <div style={modalOverlayStyle}>
        <div style={modalStyle}>
          <h2 style={{ fontSize: '20px', fontWeight: 'bold', marginBottom: '16px' }}>
            Confirm Cancellation
          </h2>
          
          <p style={{ marginBottom: '16px' }}>
            Are you sure you want to cancel your subscription? This action cannot be undone.
          </p>
          
          <div style={buttonContainerStyle}>
            <button
              onClick={handleCloseModal}
              style={cancelButtonStyle}
            >
              No, Keep Subscription
            </button>
            
            <button
              onClick={handleConfirmCancel}
              style={confirmButtonStyle}
            >
              Yes, Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}