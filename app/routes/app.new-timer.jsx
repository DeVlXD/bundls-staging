import { Page, Card, Layout, Button, Text, BlockStack, Box, InlineStack, Badge } from '@shopify/polaris';
import { useNavigate } from '@remix-run/react';

export default function ChooseTimerType() {
  const navigate = useNavigate();

  const timerTypes = [
    {
      title: 'Product Page Timer',
      description: 'Create urgency on specific products with professional countdown blocks that display below the add-to-cart button.',
      route: '/app/new-product-page-timer',
      features: ['Product-specific targeting', 'Multiple design themes', 'Countdown & fixed timers', 'Mobile responsive'],
      bestFor: 'Product launches, flash sales, limited editions',
      preview: 'product'
    },
    {
      title: 'Top Bar Timer',
      description: 'Site-wide countdown banner with maximum visibility that stays fixed at the top of all pages.',
      route: '/app/new-countdown-bar-timer',
      features: ['Store-wide visibility', 'Fixed positioning', 'Call-to-action button', 'Dismissible option'],
      bestFor: 'Store-wide sales, holiday promotions, free shipping offers',
      preview: 'bar'
    },
  ];

  const ProductTimerPreview = () => (
    <div style={{
      backgroundColor: '#f8f9fa',
      borderRadius: '12px',
      padding: '24px',
      border: '1px solid #e5e7eb',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '220px'
    }}>
      <div style={{
        background: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
        color: 'white',
        padding: '20px 28px',
        borderRadius: '12px',
        textAlign: 'center',
        boxShadow: '0 4px 12px rgba(99, 102, 241, 0.2)',
        width: '100%',
        maxWidth: '320px'
      }}>
        <div style={{ 
          fontSize: '20px', 
          fontWeight: '600', 
          marginBottom: '8px',
          letterSpacing: '-0.025em'
        }}>
          Limited Time Offer!
        </div>
        <div style={{ 
          fontSize: '14px', 
          opacity: '0.9', 
          marginBottom: '16px',
          fontWeight: '400'
        }}>
          Sale ends in:
        </div>
        <div style={{
          fontSize: '28px',
          fontWeight: '700',
          letterSpacing: '1px',
          fontFamily: 'ui-monospace, SFMono-Regular, "SF Mono", Consolas, "Liberation Mono", Menlo, monospace',
          marginBottom: '12px'
        }}>
          02:14:35:22
        </div>
        <div style={{
          fontSize: '11px',
          opacity: '0.8',
          display: 'flex',
          justifyContent: 'space-between',
          maxWidth: '180px',
          margin: '0 auto',
          fontWeight: '500',
          letterSpacing: '0.5px'
        }}>
          <span>DAYS</span>
          <span>HRS</span>
          <span>MINS</span>
          <span>SECS</span>
        </div>
      </div>
    </div>
  );

  const BarTimerPreview = () => (
    <div style={{
      backgroundColor: '#f8f9fa',
      borderRadius: '12px',
      padding: '24px',
      border: '1px solid #e5e7eb',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '220px'
    }}>
      <div style={{ width: '100%', maxWidth: '400px' }}>
        <div style={{
          background: 'linear-gradient(135deg, #dc2626 0%, #ef4444 100%)',
          color: 'white',
          padding: '14px 20px',
          borderRadius: '8px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '16px',
          position: 'relative',
          boxShadow: '0 4px 12px rgba(220, 38, 38, 0.25)',
          fontSize: '14px'
        }}>
          <button style={{
            position: 'absolute',
            right: '8px',
            background: 'rgba(255,255,255,0.2)',
            border: '1px solid rgba(255,255,255,0.3)',
            borderRadius: '50%',
            width: '28px',
            height: '28px',
            color: 'white',
            fontSize: '16px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: '400'
          }}>×</button>
          
          <span style={{ 
            fontSize: '15px', 
            fontWeight: '600',
            whiteSpace: 'nowrap'
          }}>
            Flash Sale! 50% off!
          </span>
          
          <span style={{
            fontSize: '16px',
            fontWeight: '700',
            fontFamily: 'ui-monospace, SFMono-Regular, "SF Mono", Consolas, "Liberation Mono", Menlo, monospace',
            background: 'rgba(255,255,255,0.15)',
            padding: '6px 10px',
            borderRadius: '6px',
            border: '1px solid rgba(255,255,255,0.2)'
          }}>
            23:14:35
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <Page
      title="Choose timer type"
      subtitle="Select the countdown timer that best fits your marketing strategy"
      backAction={{ content: 'Back', onAction: () => navigate('/app/timers') }}
    >
      <Layout>
        {timerTypes.map((type, index) => (
          <Layout.Section variant="oneHalf" key={type.title}>
            <div style={{ height: '100%' }}>
              <Card>
                <div style={{ padding: '24px', height: '100%', display: 'flex', flexDirection: 'column' }}>
                  <BlockStack gap="600">
                    {/* Preview */}
                    {type.preview === 'product' ? <ProductTimerPreview /> : <BarTimerPreview />}

                    {/* Header */}
                    <BlockStack gap="300">
                      <InlineStack gap="200" align="start" blockAlign="center">
                        <Text variant="headingLg" as="h3" fontWeight="semibold">
                          {type.title}
                        </Text>
                        <Badge tone="success" size="small">Popular</Badge>
                      </InlineStack>
                      
                      <Text as="p" color="subdued" variant="bodyMd">
                        {type.description}
                      </Text>
                    </BlockStack>

                    {/* Features */}
                    <BlockStack gap="300">
                      <Text variant="headingSm" as="h4" fontWeight="medium">
                        Key Features
                      </Text>
                      <div style={{ 
                        display: 'grid', 
                        gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', 
                        gap: '12px' 
                      }}>
                        {type.features.map((feature, featureIndex) => (
                          <InlineStack gap="200" align="start" key={featureIndex}>
                            <div style={{
                              width: '6px',
                              height: '6px',
                              backgroundColor: '#10b981',
                              borderRadius: '50%',
                              marginTop: '8px',
                              flexShrink: 0
                            }}></div>
                            <Text variant="bodySm" color="subdued">{feature}</Text>
                          </InlineStack>
                        ))}
                      </div>
                    </BlockStack>

                    {/* Best For */}
                    <BlockStack gap="200">
                      <Text variant="headingSm" as="h4" fontWeight="medium">
                        Best for
                      </Text>
                      <Text variant="bodySm" color="subdued">
                        {type.bestFor}
                      </Text>
                    </BlockStack>

                    {/* Action Button */}
                    <div style={{ marginTop: 'auto', paddingTop: '8px' }}>
                      <Button
                        fullWidth
                        variant="primary"
                        size="large"
                        onClick={() => navigate(type.route)}
                      >
                        Create {type.title}
                      </Button>
                    </div>
                  </BlockStack>
                </div>
              </Card>
            </div>
          </Layout.Section>
        ))}
      </Layout>

      {/* Guidance Section */}
      <div style={{ marginTop: '20px', marginBottom: '20px' }}>
        <Card >
          <div style={{ padding: '32px' }}>
            <BlockStack gap="500">
              <Text variant="headingLg" as="h3" alignment="center">
                Need help choosing?
              </Text>
              
              <div style={{ 
                display: 'grid', 
                gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', 
                gap: '32px',
                marginTop: '8px'
              }}>
                <BlockStack gap="300">
                  <InlineStack gap="200" align="start">
                    <div style={{
                      backgroundColor: '#eff6ff',
                      border: '1px solid #bfdbfe',
                      borderRadius: '8px',
                      padding: '8px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: '40px',
                      height: '40px',
                      flexShrink: 0
                    }}>
                      <span style={{ fontSize: '18px' }}>🎯</span>
                    </div>
                    <BlockStack gap="200">
                      <Text variant="headingMd" as="h4" fontWeight="medium">
                        Choose Product Page Timer for:
                      </Text>
                      <BlockStack gap="100">
                        {[
                          'Creating urgency for specific products',
                          'Promoting limited-time product deals',
                          'Increasing conversion rates on key items',
                          'A/B testing different timer designs'
                        ].map((item, index) => (
                          <InlineStack gap="200" align="start" key={index}>
                            <div style={{
                              width: '4px',
                              height: '4px',
                              backgroundColor: '#6b7280',
                              borderRadius: '50%',
                              marginTop: '8px',
                              flexShrink: 0
                            }}></div>
                            <Text variant="bodySm" color="subdued">{item}</Text>
                          </InlineStack>
                        ))}
                      </BlockStack>
                    </BlockStack>
                  </InlineStack>
                </BlockStack>
                
                <BlockStack gap="300">
                  <InlineStack gap="200" align="start">
                    <div style={{
                      backgroundColor: '#fef2f2',
                      border: '1px solid #fecaca',
                      borderRadius: '8px',
                      padding: '8px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: '40px',
                      height: '40px',
                      flexShrink: 0
                    }}>
                      <span style={{ fontSize: '18px' }}>📢</span>
                    </div>
                    <BlockStack gap="200">
                      <Text variant="headingMd" as="h4" fontWeight="medium">
                        Choose Top Bar Timer for:
                      </Text>
                      <BlockStack gap="100">
                        {[
                          'Promoting store-wide sales and offers',
                          'Ensuring maximum visibility across all pages',
                          'Driving traffic to specific collections',
                          'Announcing limited-time free shipping'
                        ].map((item, index) => (
                          <InlineStack gap="200" align="start" key={index}>
                            <div style={{
                              width: '4px',
                              height: '4px',
                              backgroundColor: '#6b7280',
                              borderRadius: '50%',
                              marginTop: '8px',
                              flexShrink: 0
                            }}></div>
                            <Text variant="bodySm" color="subdued">{item}</Text>
                          </InlineStack>
                        ))}
                      </BlockStack>
                    </BlockStack>
                  </InlineStack>
                </BlockStack>
              </div>
            </BlockStack>
          </div>
        </Card>
      </div>
    </Page>
  );
}