import React, { useState, useCallback } from 'react';

const OnboardingSetup = ({ onComplete }) => {
  const [currentStep, setCurrentStep] = useState(0);
  const [completedSteps, setCompletedSteps] = useState(new Set());
  const [showToast, setShowToast] = useState(false);

  const steps = [
    {
      id: 'welcome',
      title: 'Welcome to Your Discount App',
      emoji: '🎯',
      description: 'Let\'s get you set up with powerful discount features to boost your sales',
      image: '/welcome-image.png', // Add your welcome image path
      content: (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div>
            <p style={{ margin: 0, fontSize: '14px', color: '#202223' }}>
              This quick setup will help you configure three powerful features:
            </p>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <span style={{ fontSize: '18px' }}>🎁</span>
              <span style={{ fontWeight: 500, fontSize: '14px' }}>BOGO (Buy One Get One) Offers</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <span style={{ fontSize: '18px' }}>💰</span>
              <span style={{ fontWeight: 500, fontSize: '14px' }}>Volume Discounts</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <span style={{ fontSize: '18px' }}>⏰</span>
              <span style={{ fontWeight: 500, fontSize: '14px' }}>Countdown Timers</span>
            </div>
          </div>
          <div style={{ 
            padding: '12px 16px', 
            backgroundColor: '#f6f6f7', 
            borderRadius: '8px',
            border: '1px solid #e1e3e5'
          }}>
            <p style={{ margin: 0, fontSize: '14px', color: '#202223' }}>
              Don't worry, you can always modify these settings later from your dashboard.
            </p>
          </div>
        </div>
      )
    },
    {
      id: 'bogo',
      title: 'Set Up BOGO Offers',
      emoji: '🎁',
      description: 'Create irresistible buy-one-get-one offers to increase average order value',
      image: '/bogo-setup.png', // Add your BOGO setup image path
      content: (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div>
            <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '16px', fontWeight: 600 }}>How BOGO Offers Work:</h3>
            <ul style={{ marginTop: '0.5rem', paddingLeft: '1.25rem' }}>
              <li>Customer adds a qualifying product to cart</li>
              <li>They automatically get a second item free or discounted</li>
              <li>Perfect for clearing inventory and boosting sales</li>
            </ul>
          </div>
          
          <div style={{ 
            padding: '16px', 
            backgroundColor: '#ffffff', 
            borderRadius: '8px',
            border: '1px solid #e1e3e5',
            boxShadow: '0 1px 0 rgba(22, 29, 37, 0.05)'
          }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>Quick Setup Steps:</h3>
              <ol style={{ paddingLeft: '1.25rem', margin: 0 }}>
                <li><strong>Open the App Dashboard</strong> – From your Shopify admin, click on our app to enter the dashboard.</li>
                <li><strong>Click "Create BOGO Discount"</strong> – This will start the setup wizard.</li>
                <li><strong>Select Products</strong> – Choose which products or collections the offer applies to.</li>
                <li><strong>Set the Quantity Rules</strong> – For example: Buy 1, Get 1 Free or Buy 2, Get 1 Free.</li>
                <li><strong>Save & Activate</strong> – Once saved, your discount will automatically go live for customers.</li>
              </ol>
            </div>
          </div>

          <div style={{ 
            padding: '12px 16px', 
            backgroundColor: '#f3f8f2', 
            borderRadius: '8px',
            border: '1px solid #c9e5c5'
          }}>
            <p style={{ margin: 0, fontSize: '14px', color: '#202223' }}>
              <strong>Pro Tip:</strong> Start with your best-selling products to maximize impact!
            </p>
          </div>
        </div>
      )
    },
    {
      id: 'volume',
      title: 'Configure Volume Discounts',
      emoji: '💰',
      description: 'Reward customers who buy more with tiered pricing discounts',
      image: '/volume-discounts.png', // Add your volume discounts image path
      content: (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div>
            <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '16px', fontWeight: 600 }}>Volume Discounts Benefits:</h3>
            <ul style={{ marginTop: '0.5rem', paddingLeft: '1.25rem' }}>
              <li>Encourage larger purchases with quantity-based discounts</li>
              <li>Increase average order value automatically</li>
              <li>Create customer loyalty with better pricing for bulk buyers</li>
            </ul>
          </div>

          <div style={{ 
            padding: '16px', 
            backgroundColor: '#ffffff', 
            borderRadius: '8px',
            border: '1px solid #e1e3e5',
            boxShadow: '0 1px 0 rgba(22, 29, 37, 0.05)'
          }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>Setup Process:</h3>
              <ol style={{ paddingLeft: '1.25rem', margin: 0 }}>
                <li><strong>Go to the App Dashboard</strong> – Enter through your Shopify admin.</li>
                <li><strong>Click "Create Volume Discount"</strong> – Start setting up your tiered pricing.</li>
                <li><strong>Select the Product</strong> – Pick the item you'd like to offer bulk discounts on.</li>
                <li><strong>Set Thresholds</strong> – Decide at what quantity the discount kicks in (e.g., Buy 3+ and save).</li>
                <li><strong>Define Discount Percentages</strong> – Add the percentage or fixed discount for each tier.</li>
                <li><strong>Save & Activate</strong> – Your bulk pricing will now appear on the product page.</li>
              </ol>
            </div>
          </div>

          <div style={{ 
            padding: '12px 16px', 
            backgroundColor: '#f6f6f7', 
            borderRadius: '8px',
            border: '1px solid #e1e3e5'
          }}>
            <p style={{ margin: 0, fontSize: '14px', color: '#202223' }}>
              Example: Buy 2 items get 10% off, buy 5 items get 20% off, buy 10+ items get 30% off
            </p>
          </div>
        </div>
      )
    },
    {
      id: 'countdown',
      title: 'Add Countdown Timers',
      emoji: '⏰',
      description: 'Create urgency with countdown timers to drive immediate purchases',
      image: '/countdown-timers.png', // Add your countdown timers image path
      content: (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div>
            <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '16px', fontWeight: 600 }}>Why Countdown Timers Work:</h3>
            <ul style={{ marginTop: '0.5rem', paddingLeft: '1.25rem' }}>
              <li>Create psychological urgency and FOMO (Fear of Missing Out)</li>
              <li>Increase conversion rates by encouraging quick decisions</li>
              <li>Perfect for flash sales, limited-time offers, and product launches</li>
            </ul>
          </div>

          <div style={{ 
            padding: '16px', 
            backgroundColor: '#ffffff', 
            borderRadius: '8px',
            border: '1px solid #e1e3e5',
            boxShadow: '0 1px 0 rgba(22, 29, 37, 0.05)'
          }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>Timer Configuration:</h3>
              <ol style={{ paddingLeft: '1.25rem', margin: 0 }}>
                <li><strong>Go to the Timers Page</strong> – Inside the app, navigate to the "Timers" section.</li>
                <li><strong>Click "Create New Timer"</strong> – Choose whether you want a <strong>Product Timer</strong> or a <strong>Countdown Bar</strong>.</li>
                <li><strong>Set the Date & Time</strong> – Pick when the countdown should start and end.</li>
                <li><strong>Customize the Appearance</strong> – Adjust colors, text, and styles to match your brand.</li>
                <li><strong>Publish & Copy the Timer ID</strong> – Once saved, copy the unique ID provided.</li>
                <li><strong>Add the Timer in Theme Editor</strong> - You'll be redirected to the Shopify Theme Editor. Paste the Timer ID into the block settings. Hit <strong>Publish</strong> to make it live on your storefront.</li>
              </ol>
            </div>
          </div>

          <div style={{ 
            padding: '12px 16px', 
            backgroundColor: '#fef7f0', 
            borderRadius: '8px',
            border: '1px solid #f5cc7a'
          }}>
            <p style={{ margin: 0, fontSize: '14px', color: '#202223' }}>
              <strong>Best Practice:</strong> Always honor your countdown timers to maintain customer trust!
            </p>
          </div>
        </div>
      )
    },
    {
      id: 'completion',
      title: 'You\'re All Set!',
      emoji: '✅',
      description: 'Your discount app is ready to start boosting your sales',
      image: '/completion-success.png', // Add your completion success image path
      content: (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div style={{ 
            padding: '12px 16px', 
            backgroundColor: '#f3f8f2', 
            borderRadius: '8px',
            border: '1px solid #c9e5c5'
          }}>
            <p style={{ margin: 0, fontSize: '14px', color: '#202223' }}>
              🎉 Congratulations! Your discount app is now configured and ready to use.
            </p>
          </div>

          <div style={{ 
            padding: '16px', 
            backgroundColor: '#ffffff', 
            borderRadius: '8px',
            border: '1px solid #e1e3e5',
            boxShadow: '0 1px 0 rgba(22, 29, 37, 0.05)'
          }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>What's Next?</h3>
              <ul style={{ paddingLeft: '1.25rem', margin: 0 }}>
                <li>Visit your app dashboard to create your first offers</li>
                <li>Test your discounts with a sample order</li>
                <li>Monitor performance in the analytics section</li>
                <li>Adjust settings based on customer behavior</li>
              </ul>
            </div>
          </div>

          <div style={{ 
            padding: '16px', 
            backgroundColor: '#ffffff', 
            borderRadius: '8px',
            border: '1px solid #e1e3e5',
            boxShadow: '0 1px 0 rgba(22, 29, 37, 0.05)'
          }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>Need Help?</h3>
              <p style={{ margin: 0, fontSize: '14px', color: '#202223' }}>
                Our support team is here to help you succeed:
              </p>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button style={{ 
                  padding: '6px 12px', 
                  border: '1px solid #c9cccf', 
                  borderRadius: '6px', 
                  backgroundColor: '#ffffff',
                  fontSize: '14px',
                  cursor: 'pointer'
                }}>
                  View Documentation
                </button>
                <button style={{ 
                  padding: '6px 12px', 
                  border: '1px solid #c9cccf', 
                  borderRadius: '6px', 
                  backgroundColor: '#ffffff',
                  fontSize: '14px',
                  cursor: 'pointer'
                }}>
                  Contact Support
                </button>
              </div>
            </div>
          </div>
        </div>
      )
    }
  ];

  const currentStepData = steps[currentStep];
  const progress = ((currentStep + 1) / steps.length) * 100;

  const handleNext = useCallback(() => {
    setCompletedSteps(prev => new Set([...prev, currentStep]));
    
    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      // Onboarding complete
      setShowToast(true);
      setTimeout(() => {
        onComplete?.();
      }, 2000);
    }
  }, [currentStep, onComplete]);

  const handlePrevious = useCallback(() => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  }, [currentStep]);

  const handleSkip = useCallback(() => {
    onComplete?.();
  }, [onComplete]);

  return (
    <div style={{ 
      padding: '20px',
      backgroundColor: '#f6f6f7',
      minHeight: '100vh'
    }}>
      {/* Toast */}
      {showToast && (
        <div style={{
          position: 'fixed',
          top: '20px',
          right: '20px',
          backgroundColor: '#008060',
          color: 'white',
          padding: '12px 16px',
          borderRadius: '8px',
          zIndex: 1000
        }}>
          Onboarding completed successfully!
        </div>
      )}

      {/* Main Content */}
      <div style={{ maxWidth: '1000px', margin: '0 auto' }}>
        <div style={{ marginBottom: '24px' }}>
          <h1 style={{ margin: '0 0 8px 0', fontSize: '24px', fontWeight: 600 }}>
            App Setup & Onboarding
          </h1>
          <p style={{ margin: 0, fontSize: '14px', color: '#6d7175' }}>
            Let's configure your discount features
          </p>
        </div>

        <div style={{ 
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e1e3e5',
          boxShadow: '0 1px 0 rgba(22, 29, 37, 0.05)',
          padding: '24px'
        }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {/* Progress Bar */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 500, fontSize: '14px' }}>
                  Step {currentStep + 1} of {steps.length}
                </span>
                <span style={{ fontSize: '14px', color: '#6d7175' }}>
                  {Math.round(progress)}% Complete
                </span>
              </div>
              <div style={{ 
                width: '100%', 
                height: '6px', 
                backgroundColor: '#e1e3e5', 
                borderRadius: '3px',
                overflow: 'hidden'
              }}>
                <div style={{ 
                  width: `${progress}%`, 
                  height: '100%', 
                  backgroundColor: '#008060',
                  transition: 'width 0.3s ease'
                }} />
              </div>
            </div>

            <hr style={{ border: 'none', borderTop: '1px solid #e1e3e5', margin: 0 }} />

            {/* Step Content with Image */}
            <div style={{ display: 'flex', gap: '2rem', minHeight: '400px' }}>
              {/* Left Side - Content */}
              <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <span style={{ fontSize: '24px' }}>{currentStepData.emoji}</span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                    <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 600 }}>
                      {currentStepData.title}
                    </h2>
                    <p style={{ margin: 0, fontSize: '14px', color: '#6d7175' }}>
                      {currentStepData.description}
                    </p>
                  </div>
                </div>

                <div>
                  {currentStepData.content}
                </div>
              </div>

              {/* Right Side - Image */}
              <div style={{ 
                flex: '0 0 300px', 
                display: 'flex', 
                alignItems: 'flex-start',
                justifyContent: 'center'
              }}>
                <div style={{ 
                  width: '100%',
                  maxWidth: '300px',
                  backgroundColor: '#f6f6f7',
                  borderRadius: '12px',
                  border: '1px solid #e1e3e5',
                  overflow: 'hidden',
                  boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)'
                }}>
                  <img 
                    src={currentStepData.image} 
                    alt={`${currentStepData.title} illustration`}
                    style={{ 
                      width: '100%', 
                      height: '200px', 
                      objectFit: 'cover',
                      display: 'block'
                    }}
                    onError={(e) => {
                      // Fallback to a placeholder div if image fails to load
                      e.target.style.display = 'none';
                      e.target.parentNode.innerHTML = `
                        <div style="
                          width: 100%; 
                          height: 200px; 
                          display: flex; 
                          align-items: center; 
                          justify-content: center; 
                          background-color: #f6f6f7;
                          color: #6d7175;
                          font-size: 14px;
                          text-align: center;
                          padding: 20px;
                          box-sizing: border-box;
                        ">
                          <div>
                            <div style="font-size: 48px; margin-bottom: 12px;">${currentStepData.emoji}</div>
                            <div>${currentStepData.title}</div>
                          </div>
                        </div>
                      `;
                    }}
                  />
                </div>
              </div>
            </div>

            <hr style={{ border: 'none', borderTop: '1px solid #e1e3e5', margin: 0 }} />

            {/* Navigation Buttons */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', gap: '0.75rem' }}>
                {currentStep > 0 && (
                  <button 
                    onClick={handlePrevious}
                    style={{ 
                      padding: '8px 16px', 
                      border: '1px solid #c9cccf', 
                      borderRadius: '6px', 
                      backgroundColor: '#ffffff',
                      fontSize: '14px',
                      cursor: 'pointer'
                    }}
                  >
                    Previous
                  </button>
                )}
                <button 
                  onClick={handleSkip}
                  style={{ 
                    padding: '8px 16px', 
                    border: '1px solid #c9cccf', 
                    borderRadius: '6px', 
                    backgroundColor: '#ffffff',
                    fontSize: '14px',
                    cursor: 'pointer'
                  }}
                >
                  Skip Setup
                </button>
              </div>

              <button 
                onClick={handleNext}
                style={{ 
                  padding: '8px 16px', 
                  border: 'none', 
                  borderRadius: '6px', 
                  backgroundColor: '#008060',
                  color: 'white',
                  fontSize: '14px',
                  cursor: 'pointer',
                  fontWeight: 500
                }}
              >
                {currentStep === steps.length - 1 ? 'Complete Setup' : 'Next Step'}
              </button>
            </div>

            {/* Step Indicators */}
            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center', alignItems: 'center' }}>
              {steps.map((step, index) => (
                <div
                  key={step.id}
                  style={{
                    width: '12px',
                    height: '12px',
                    borderRadius: '50%',
                    backgroundColor: 
                      index === currentStep 
                        ? '#008060' 
                        : completedSteps.has(index)
                          ? '#00a047'
                          : '#e1e3e5',
                    transition: 'background-color 0.2s ease'
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OnboardingSetup;