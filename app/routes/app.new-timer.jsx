import { Page, Card, Layout, Button, Text, BlockStack } from '@shopify/polaris';
import { useNavigate } from '@remix-run/react';

export default function ChooseTimerType() {
  const navigate = useNavigate();

  const timerTypes = [
    {
      title: 'Product page',
      description: 'Block in product page below add to cart button.',
      route: '/app/new-product-page-timer',
    },
    {
      title: 'Top/bottom bar',
      description: 'Fixed or sticky bar on the top or the bottom of any page.',
      route: '/timers/new/top-bottom-bar',
    },
    {
      title: 'Landing page',
      description: 'Block in home, collection, password, or any other page.',
      locked: true,
    },
    {
      title: 'Cart page',
      description: 'Block in cart page below checkout button.',
      locked: true,
    },
    {
      title: 'Email timer',
      description: 'Add countdown timer to your email marketing campaigns.',
      locked: true,
    },
  ];

  return (
    <Page
      title="Choose timer type"
      backAction={{ content: 'Back', onAction: () => navigate('/timers') }}
    >
      <Layout>
        {timerTypes.map((type) => (
          <Layout.Section variant="oneThird" key={type.title}>
            <Card>
              <BlockStack gap="400">
                <BlockStack gap="200">
                  <Text variant="headingSm" as="h3">
                    {type.title}
                  </Text>
                  <Text as="p">{type.description}</Text>
                </BlockStack>
                <Button
                  fullWidth
                  onClick={() => {
                    if (type.external) {
                      window.open(type.route, '_blank');
                    } else if (!type.locked) {
                      navigate(type.route);
                    }
                  }}
                  disabled={type.locked}
                >
                  {type.external
                    ? 'View app'
                    : type.locked
                    ? 'Upgrade now'
                    : 'Select this timer type'}
                </Button>
              </BlockStack>
            </Card>
          </Layout.Section>
        ))}
      </Layout>
    </Page>
  );
}