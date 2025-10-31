import React, { useState, useCallback } from 'react';
import {
  Card,
  BlockStack,
  InlineStack,
  Text,
  TextField,
  Button,
  Icon,
  Banner,
  Box,
  Divider,
  Badge,
} from '@shopify/polaris';
import {
  PlusIcon,
  DeleteIcon,
} from '@shopify/polaris-icons';

export function MultiTierConfiguration({ value = [], onChange, disabled = false }) {
  // Initialize with default tiers if empty
  const [tiers, setTiers] = useState(() => {
    if (value.length === 0) {
      return [
        { id: 1, minQuantity: 2, maxQuantity: 4, percentage: 10 },
        { id: 2, minQuantity: 5, maxQuantity: 9, percentage: 15 },
        { id: 3, minQuantity: 10, maxQuantity: null, percentage: 20 }
      ];
    }
    return value.map((tier, index) => ({
      ...tier,
      id: tier.id || index + 1
    }));
  });

  const [nextId, setNextId] = useState(() => Math.max(...tiers.map(t => t.id || 0)) + 1);
  const [validationErrors, setValidationErrors] = useState([]);

  // Validate tiers for overlaps and logical errors
  const validateTiers = useCallback((tierList) => {
    const errors = [];
    const sortedTiers = [...tierList].sort((a, b) => a.minQuantity - b.minQuantity);

    sortedTiers.forEach((tier, index) => {
      const { minQuantity, maxQuantity, percentage } = tier;

      if (!minQuantity || minQuantity < 1) {
        errors.push(`Tier ${index + 1}: Minimum quantity must be at least 1`);
      }

      if (maxQuantity && maxQuantity < minQuantity) {
        errors.push(`Tier ${index + 1}: Maximum quantity must be greater than minimum quantity`);
      }

      if (!percentage || percentage < 0 || percentage > 100) {
        errors.push(`Tier ${index + 1}: Discount percentage must be between 0 and 100`);
      }

      if (index < sortedTiers.length - 1) {
        const nextTier = sortedTiers[index + 1];
        if (maxQuantity && maxQuantity >= nextTier.minQuantity) {
          errors.push(`Tier ${index + 1} and ${index + 2}: Quantity ranges overlap`);
        }
      }
    });

    return errors;
  }, []);

  // Update tiers and notify parent component
  const updateTiers = useCallback((newTiers) => {
    setTiers(newTiers);
    const errors = validateTiers(newTiers);
    setValidationErrors(errors);
    
    if (errors.length === 0) {
      onChange(newTiers.map(tier => ({
        minQuantity: tier.minQuantity,
        maxQuantity: tier.maxQuantity,
        percentage: tier.percentage
      })));
    }
  }, [onChange, validateTiers]);

  // Add new tier
  const addTier = useCallback(() => {
    const lastTier = tiers[tiers.length - 1];
    const newMinQuantity = lastTier?.maxQuantity ? lastTier.maxQuantity + 1 : 1;
    
    const newTier = {
      id: nextId,
      minQuantity: newMinQuantity,
      maxQuantity: newMinQuantity + 4,
      percentage: 5
    };

    setNextId(nextId + 1);
    updateTiers([...tiers, newTier]);
  }, [tiers, nextId, updateTiers]);

  // Remove tier
  const removeTier = useCallback((tierId) => {
    const newTiers = tiers.filter(tier => tier.id !== tierId);
    updateTiers(newTiers);
  }, [tiers, updateTiers]);

  // Update individual tier field
  const updateTierField = useCallback((tierId, field, value) => {
    const newTiers = tiers.map(tier => {
      if (tier.id === tierId) {
        let processedValue = value;
        
        if (field === 'minQuantity' || field === 'maxQuantity' || field === 'percentage') {
          processedValue = value === '' ? '' : parseInt(value) || 0;
          
          if (field === 'maxQuantity' && (value === '' || value === 'unlimited')) {
            processedValue = null;
          }
        }
        
        return { ...tier, [field]: processedValue };
      }
      return tier;
    });

    updateTiers(newTiers);
  }, [tiers, updateTiers]);

  // Set unlimited quantity for a tier
  const setUnlimitedQuantity = useCallback((tierId) => {
    updateTierField(tierId, 'maxQuantity', null);
  }, [updateTierField]);

  return (
    <Card>
      <BlockStack gap="500">
        <InlineStack alignment="space-between" blockAlignment="center">
          <BlockStack gap="200">
            <Text variant="headingMd" as="h2">
              Volume Discount Tiers
            </Text>
            <Text as="p" variant="bodySm" tone="subdued">
              Create quantity ranges with increasing discounts. Customers automatically get the best deal.
            </Text>
          </BlockStack>
          <Button
            onClick={addTier}
            disabled={disabled || tiers.length >= 8}
            icon={PlusIcon}
            variant="primary"
          >
            Add Tier
          </Button>
        </InlineStack>

        {validationErrors.length > 0 && (
          <Banner tone="critical">
            <BlockStack gap="200">
              <Text as="p">Please fix the following issues:</Text>
              <ul style={{ paddingLeft: '20px' }}>
                {validationErrors.map((error, index) => (
                  <li key={index}>{error}</li>
                ))}
              </ul>
            </BlockStack>
          </Banner>
        )}

        <BlockStack gap="400">
          {tiers.map((tier, index) => (
            <Card key={tier.id} background="surface-subdued">
              <BlockStack gap="400">
                {/* Tier Header */}
                <InlineStack alignment="space-between" blockAlignment="center">
                  <InlineStack gap="300" blockAlignment="center">
                    <Badge tone="info">Tier {index + 1}</Badge>
                    {tier.minQuantity && tier.percentage && (
                      <Text variant="bodySm" tone="subdued">
                        {tier.minQuantity}{tier.maxQuantity ? `–${tier.maxQuantity}` : '+'} items → {tier.percentage}% off
                      </Text>
                    )}
                  </InlineStack>
                  {tiers.length > 1 && (
                    <Button
                      onClick={() => removeTier(tier.id)}
                      disabled={disabled}
                      icon={DeleteIcon}
                      variant="plain"
                      tone="critical"
                    />
                  )}
                </InlineStack>

                {/* Tier Configuration */}
                <InlineStack gap="400" alignment="fill">
                  {/* Quantity Range */}
                  <Box minWidth="200px">
                    <Text variant="labelMd" as="label" color="subdued">
                      Quantity Range
                    </Text>
                    <Box paddingBlockStart="100">
                      <InlineStack gap="200" alignment="center">
                        <TextField
                          value={tier.minQuantity?.toString() || ''}
                          onChange={(value) => updateTierField(tier.id, 'minQuantity', value)}
                          disabled={disabled}
                          type="number"
                          min={1}
                          placeholder="Min"
                          autoComplete="off"
                        />
                        <Text as="span" variant="bodySm" tone="subdued">to</Text>
                        <TextField
                          value={tier.maxQuantity?.toString() || ''}
                          onChange={(value) => updateTierField(tier.id, 'maxQuantity', value)}
                          disabled={disabled}
                          type="number"
                          min={tier.minQuantity || 1}
                          placeholder="Max"
                          autoComplete="off"
                        />
                      </InlineStack>
                    </Box>
                  </Box>

                  {/* Discount Percentage */}
                  <Box minWidth="140px">
                    <Text variant="labelMd" as="label" color="subdued">
                      Discount
                    </Text>
                    <Box paddingBlockStart="100">
                      <TextField
                        value={tier.percentage?.toString() || ''}
                        onChange={(value) => updateTierField(tier.id, 'percentage', value)}
                        disabled={disabled}
                        type="number"
                        min={0}
                        max={100}
                        suffix="%"
                        autoComplete="off"
                      />
                    </Box>
                  </Box>

                  {/* Unlimited Button */}
                  <Box minWidth="100px">
                    <Text variant="labelMd" as="label" color="subdued">
                      Actions
                    </Text>
                    <Box paddingBlockStart="100">
                      <Button
                        onClick={() => setUnlimitedQuantity(tier.id)}
                        disabled={disabled || tier.maxQuantity === null}
                        variant="plain"
                        size="slim"
                      >
                        {tier.maxQuantity === null ? 'Unlimited ✓' : 'Set Unlimited'}
                      </Button>
                    </Box>
                  </Box>
                </InlineStack>
              </BlockStack>
            </Card>
          ))}
        </BlockStack>

        {/* Add Another Tier Button */}
        {tiers.length < 8 && (
          <Box paddingBlockStart="200">
            <InlineStack alignment="center">
              <Button
                onClick={addTier}
                disabled={disabled}
                variant="plain"
                icon={PlusIcon}
              >
                Add Another Tier
              </Button>
            </InlineStack>
          </Box>
        )}

        {/* Preview Section */}
        {tiers.length > 0 && validationErrors.length === 0 && (
          <Box paddingBlockStart="400">
            <Divider />
            <Box paddingBlockStart="400">
              <BlockStack gap="300">
                <Text variant="headingSm" as="h3">
                  Customer Preview
                </Text>
                <Text as="p" variant="bodySm" tone="subdued">
                  This is what customers will see on your product pages:
                </Text>
                
                {/* Mock Customer Preview */}
                <Box 
                  padding="400" 
                  background="surface-neutral" 
                  borderRadius="200"
                  borderWidth="025"
                  borderColor="border-subdued"
                >
                  <BlockStack gap="300">
                    <Text variant="headingSm" as="h4">
                      🎯 Volume Discounts Available
                    </Text>
                    <BlockStack gap="200">
                      {tiers
                        .filter(tier => tier.minQuantity && tier.percentage)
                        .sort((a, b) => a.minQuantity - b.minQuantity)
                        .map((tier, index) => (
                          <InlineStack key={tier.id} gap="200" alignment="space-between">
                            <Text as="span" variant="bodySm">
                              Buy {tier.minQuantity}{tier.maxQuantity ? `–${tier.maxQuantity}` : '+'} items:
                            </Text>
                            <Text as="span" variant="bodySm" fontWeight="semibold" color="success">
                              {tier.percentage}% off
                            </Text>
                          </InlineStack>
                        ))}
                    </BlockStack>
                  </BlockStack>
                </Box>
              </BlockStack>
            </Box>
          </Box>
        )}
      </BlockStack>
    </Card>
  );
}