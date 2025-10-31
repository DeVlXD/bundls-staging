import React, { useState } from 'react';
import { BlockStack, Text, InlineGrid, Button, Card, Popover } from '@shopify/polaris';

const GRADIENT_PRESETS = [
  { 
    name: 'Ocean Breeze', 
    angle: 45, 
    color1: '667eea', 
    color2: 'ff6b9d' 
  },
  { 
    name: 'Sunset Vibes', 
    angle: 135, 
    color1: 'ff6b95', 
    color2: 'ffd93d' 
  },
  { 
    name: 'Purple Fantasy', 
    angle: 45, 
    color1: '8e2de2', 
    color2: '4a00e0' 
  },
  { 
    name: 'Mint Magic', 
    angle: 135, 
    color1: '11998e', 
    color2: '38ef7d' 
  },
  { 
    name: 'Peachy Keen', 
    angle: 45, 
    color1: 'ff9a56', 
    color2: 'ff5e62' 
  },
  { 
    name: 'Berry Blast', 
    angle: 135, 
    color1: 'f093fb', 
    color2: 'f5576c' 
  },
  { 
    name: 'Emerald Dream', 
    angle: 45, 
    color1: '11998e', 
    color2: '06d6a0' 
  },
  { 
    name: 'Flame On', 
    angle: 135, 
    color1: 'ff0844', 
    color2: 'ffb199' 
  },
  { 
    name: 'Sky High', 
    angle: 45, 
    color1: '0099ff', 
    color2: '00ffff' 
  },
  { 
    name: 'Royal Purple', 
    angle: 135, 
    color1: '360033', 
    color2: '0b8793' 
  },
  { 
    name: 'Cotton Candy', 
    angle: 45, 
    color1: 'ffa6d5', 
    color2: '9d4edd' 
  },
  { 
    name: 'Lavender Sky', 
    angle: 135, 
    color1: 'c471f5', 
    color2: 'fa71cd' 
  },
  { 
    name: 'Golden Hour', 
    angle: 45, 
    color1: 'f83600', 
    color2: 'fe8c00' 
  },
  { 
    name: 'Deep Ocean', 
    angle: 135, 
    color1: '000046', 
    color2: '1cb5e0' 
  },
  { 
    name: 'Neon Nights', 
    angle: 45, 
    color1: '00f260', 
    color2: '0575e6' 
  },
  { 
    name: 'Rose Sunset', 
    angle: 135, 
    color1: 'ed4264', 
    color2: 'ffedbc' 
  },
  { 
    name: 'Tropical Paradise', 
    angle: 45, 
    color1: '00c6ff', 
    color2: '0072ff' 
  },
  { 
    name: 'Cosmic Fusion', 
    angle: 135, 
    color1: 'ff00cc', 
    color2: '333399' 
  },
  { 
    name: 'Cherry Pop', 
    angle: 45, 
    color1: 'eb3349', 
    color2: 'f45c43' 
  },
  { 
    name: 'Electric Teal', 
    angle: 135, 
    color1: '00d2ff', 
    color2: '3a47d5' 
  }
];

export function GradientPresetPicker({ onSelect, selectedGradient }) {
  const [popoverActive, setPopoverActive] = useState(false);

  const togglePopover = () => setPopoverActive((active) => !active);

  const handleSwatchClick = (preset) => {
    onSelect({
      angle: preset.angle.toString(),
      firstColor: preset.color1,
      secondColor: preset.color2
    });
    setPopoverActive(false);
  };

  const isSelected = (preset) => {
    if (!selectedGradient) return false;
    return (
      selectedGradient.angle === preset.angle.toString() &&
      selectedGradient.firstColor.toLowerCase() === preset.color1.toLowerCase() &&
      selectedGradient.secondColor.toLowerCase() === preset.color2.toLowerCase()
    );
  };

  // Find currently selected preset for preview
  const currentPreset = GRADIENT_PRESETS.find(preset => isSelected(preset));
  const currentGradientStyle = selectedGradient 
    ? `linear-gradient(${selectedGradient.angle}deg, #${selectedGradient.firstColor}, #${selectedGradient.secondColor})`
    : 'linear-gradient(45deg, #667eea, #764ba2)';

  const activator = (
    <Button onClick={togglePopover} disclosure>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <div
          style={{
            width: '24px',
            height: '24px',
            borderRadius: '50%',
            background: currentGradientStyle,
            border: '2px solid #e1e1e1'
          }}
        />
        <span>{currentPreset ? currentPreset.name : 'Choose gradient preset'}</span>
      </div>
    </Button>
  );

  return (
    <Popover
      active={popoverActive}
      activator={activator}
      onClose={togglePopover}
      preferredAlignment="left"
    >
      <div style={{ width: '380px' }}>
        <Card>
          <BlockStack gap="400">
            <div style={{ padding: '16px 16px 0 16px' }}>
              <Text variant="headingMd" as="h3">Gradient Presets</Text>
              <div style={{ marginTop: '4px' }}>
                <Text variant="bodySm" tone="subdued">
                  Choose from beautiful pre-made gradients
                </Text>
              </div>
            </div>
            
            <div style={{ padding: '0 16px 16px 16px' }}>
              <InlineGrid columns={5} gap="300">
                {GRADIENT_PRESETS.map((preset, index) => (
                  <div key={index} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
                    <div
                      onClick={() => handleSwatchClick(preset)}
                      style={{
                        cursor: 'pointer',
                        position: 'relative',
                        width: '56px',
                        height: '56px',
                        borderRadius: '50%',
                        background: `linear-gradient(${preset.angle}deg, #${preset.color1}, #${preset.color2})`,
                        border: isSelected(preset) ? '3px solid #303030' : '2px solid #e1e1e1',
                        boxShadow: isSelected(preset) 
                          ? '0 0 0 3px rgba(48, 48, 48, 0.1), 0 2px 8px rgba(0,0,0,0.15)' 
                          : '0 1px 3px rgba(0,0,0,0.1)',
                        transition: 'all 0.2s ease'
                      }}
                      onMouseEnter={(e) => {
                        if (!isSelected(preset)) {
                          e.currentTarget.style.transform = 'scale(1.1)';
                          e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.2)';
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (!isSelected(preset)) {
                          e.currentTarget.style.transform = 'scale(1)';
                          e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.1)';
                        }
                      }}
                      title={preset.name}
                    >
                      {isSelected(preset) && (
                        <div
                          style={{
                            position: 'absolute',
                            top: '50%',
                            left: '50%',
                            transform: 'translate(-50%, -50%)',
                            width: '24px',
                            height: '24px',
                            borderRadius: '50%',
                            background: 'white',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            boxShadow: '0 2px 6px rgba(0,0,0,0.25)'
                          }}
                        >
                          <svg width="14" height="11" viewBox="0 0 12 10" fill="none">
                            <path
                              d="M1 5L4.5 8.5L11 1"
                              stroke="#303030"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </div>
                      )}
                    </div>
                    <Text variant="bodySm" tone="subdued" alignment="center" as="span">
                      <div style={{ 
                        fontSize: '11px', 
                        maxWidth: '56px', 
                        overflow: 'hidden', 
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap'
                      }}>
                        {preset.name}
                      </div>
                    </Text>
                  </div>
                ))}
              </InlineGrid>
            </div>
          </BlockStack>
        </Card>
      </div>
    </Popover>
  );
}