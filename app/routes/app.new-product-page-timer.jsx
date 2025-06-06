import {
  Page,
  Card,
  Layout,
  Button,
  Text,
  BlockStack,
  TextField,
  InlineStack,
  RadioButton,
  Badge,
  Select,
  ColorPicker
} from '@shopify/polaris';
import { useState, useCallback, useEffect } from 'react';
import { useNavigate } from '@remix-run/react';
import { useMemo } from 'react';
import React from 'react';

export default function ProductPageTimer() {
  const navigate = useNavigate();
  const [selectedTab, setSelectedTab] = useState('content');
  const [timerName, setTimerName] = useState('Timer name');
  const [title, setTitle] = useState('Hurry up!');
  const [subheading, setSubheading] = useState('Sale ends in:');
  const [timerLabels, setTimerLabels] = useState({
    days: 'Days',
    hrs: 'Hrs',
    mins: 'Mins',
    secs: 'Secs'
  });
  const [timerType, setTimerType] = useState('countdown');
  const [timerStarts, setTimerStarts] = useState('rightnow');
  const [endDate, setEndDate] = useState('Jun 5, 2025');
  const [endTime, setEndTime] = useState({ hour: '12', minute: '35', period: 'PM' });
  const [duration, setDuration] = useState({ hours: '0', minutes: '30' });
  const [onceEnds, setOnceEnds] = useState('unpublish');

  // Design tab states
  const [template, setTemplate] = useState('custom');
  const [cardType, setCardType] = useState('single');
  const [backgroundColor, setBackgroundColor] = useState('#000000');
  const [gradientColors, setGradientColors] = useState(['#DDDDDD', '#FFFFFF']);
  const [borderRadius, setBorderRadius] = useState('8');
  const [borderSize, setBorderSize] = useState('0');
  const [borderColor, setBorderColor] = useState('#c5c8d1');
  const [spacing, setSpacing] = useState({
    insideTop: '30',
    insideBottom: '30',
    outsideTop: '20',
    outsideBottom: '20'
  });
  const [typography, setTypography] = useState({
    font: 'theme',
    titleSize: '28',
    titleColor: '#FFFFFF',
    subheadingSize: '16',
    subheadingColor: '#e6e6e6',
    timerSize: '40',
    timerColor: '#FFFFFF',
    legendSize: '14',
    legendColor: '#f0f0f0'
  });

  // Color picker states
  const [showColorPicker, setShowColorPicker] = useState({});

  // Placement tab states
  const [targetPages, setTargetPages] = useState('allproducts');
  const [specificProducts, setSpecificProducts] = useState('');
  const [position, setPosition] = useState('abovebutton');
  const [deviceDisplay, setDeviceDisplay] = useState('all');

  // Preset themes
  const presetThemes = [
    {
      value: 'custom',
      label: 'Custom',
      data: null
    },
    {
      value: 'modern_dark',
      label: 'Modern Dark',
      data: {
        cardType: 'single',
        backgroundColor: '#1a1a1a',
        borderRadius: '12',
        borderSize: '0',
        typography: {
          font: 'inter',
          titleSize: '32',
          titleColor: '#ffffff',
          subheadingSize: '18',
          subheadingColor: '#a0a0a0',
          timerSize: '48',
          timerColor: '#00ff88',
          legendSize: '14',
          legendColor: '#888888'
        }
      }
    },
    {
      value: 'vibrant_gradient',
      label: 'Vibrant Gradient',
      data: {
        cardType: 'gradient',
        gradientColors: ['#ff6b6b', '#4ecdc4'],
        borderRadius: '16',
        borderSize: '0',
        typography: {
          font: 'poppins',
          titleSize: '30',
          titleColor: '#ffffff',
          subheadingSize: '16',
          subheadingColor: '#ffffff',
          timerSize: '44',
          timerColor: '#ffffff',
          legendSize: '12',
          legendColor: '#f0f0f0'
        }
      }
    },
    {
      value: 'minimal_clean',
      label: 'Minimal Clean',
      data: {
        cardType: 'single',
        backgroundColor: '#f8f9fa',
        borderRadius: '8',
        borderSize: '1',
        borderColor: '#e9ecef',
        typography: {
          font: 'roboto',
          titleSize: '24',
          titleColor: '#212529',
          subheadingSize: '14',
          subheadingColor: '#6c757d',
          timerSize: '36',
          timerColor: '#495057',
          legendSize: '12',
          legendColor: '#868e96'
        }
      }
    },
    {
      value: 'luxury_gold',
      label: 'Luxury Gold',
      data: {
        cardType: 'single',
        backgroundColor: '#2c2c2c',
        borderRadius: '10',
        borderSize: '2',
        borderColor: '#d4af37',
        typography: {
          font: 'playfair',
          titleSize: '28',
          titleColor: '#d4af37',
          subheadingSize: '16',
          subheadingColor: '#ffffff',
          timerSize: '42',
          timerColor: '#d4af37',
          legendSize: '13',
          legendColor: '#cccccc'
        }
      }
    }
  ];

  // Font options
  const fontOptions = [
    { label: 'Use your theme fonts', value: 'theme' },
    { label: 'Inter (Modern Sans-serif)', value: 'inter' },
    { label: 'Poppins (Friendly Sans-serif)', value: 'poppins' },
    { label: 'Roboto (Clean Sans-serif)', value: 'roboto' },
    { label: 'Playfair Display (Elegant Serif)', value: 'playfair' },
    { label: 'Montserrat (Professional Sans-serif)', value: 'montserrat' }
  ];

  // Color conversion helpers
  const hexToHsb = (hex) => {
    let r = parseInt(hex.slice(1, 3), 16);
    let g = parseInt(hex.slice(3, 5), 16);
    let b = parseInt(hex.slice(5, 7), 16);

    r /= 255, g /= 255, b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h, s, v = max;

    const d = max - min;
    s = max === 0 ? 0 : d / max;

    if (max === min) {
      h = 0;
    } else {
      switch (max) {
        case r: h = (g - b) / d + (g < b ? 6 : 0); break;
        case g: h = (b - r) / d + 2; break;
        case b: h = (r - g) / d + 4; break;
      }
      h /= 6;
    }

    return {
      hue: Math.round(h * 360),
      saturation: Math.round(s * 100),
      brightness: Math.round(v * 100)
    };
  };

  const hsbToHex = (hsb) => {
    let r, g, b;
    const h = hsb.hue / 360;
    const s = hsb.saturation / 100;
    const v = hsb.brightness / 100;

    const i = Math.floor(h * 6);
    const f = h * 6 - i;
    const p = v * (1 - s);
    const q = v * (1 - f * s);
    const t = v * (1 - (1 - f) * s);

    switch (i % 6) {
      case 0: r = v, g = t, b = p; break;
      case 1: r = q, g = v, b = p; break;
      case 2: r = p, g = v, b = t; break;
      case 3: r = p, g = q, b = v; break;
      case 4: r = t, g = p, b = v; break;
      case 5: r = v, g = p, b = q; break;
    }

    const toHex = (x) => {
      const hex = Math.round(x * 255).toString(16);
      return hex.length === 1 ? '0' + hex : hex;
    };

    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  };

  // Apply preset theme
  const applyPresetTheme = useCallback((themeValue) => {
    const theme = presetThemes.find(t => t.value === themeValue);
    if (theme && theme.data) {
      setCardType(theme.data.cardType);
      if (theme.data.backgroundColor) setBackgroundColor(theme.data.backgroundColor);
      if (theme.data.gradientColors) setGradientColors(theme.data.gradientColors);
      if (theme.data.borderRadius) setBorderRadius(theme.data.borderRadius);
      if (theme.data.borderSize) setBorderSize(theme.data.borderSize);
      if (theme.data.borderColor) setBorderColor(theme.data.borderColor);
      if (theme.data.typography) {
        setTypography(prev => ({
          ...prev,
          ...theme.data.typography
        }));
      }
    }
    setTemplate(themeValue);
  }, []);

  // Color picker toggle helper
  const toggleColorPicker = (key) => {
    setShowColorPicker(prev => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  // Color picker component
  const ColorPickerField = ({ label, value, onChange, pickerKey }) => (
    <BlockStack gap="200">
      <Text variant="bodyMd">{label}</Text>
      <InlineStack gap="200">
        <div
          style={{
            width: '32px',
            height: '32px',
            backgroundColor: value,
            border: '1px solid #ccc',
            borderRadius: '4px',
            cursor: 'pointer'
          }}
          onClick={() => toggleColorPicker(pickerKey)}
        ></div>
        <TextField
          value={value}
          onChange={onChange}
          placeholder={value}
        />
      </InlineStack>
      {showColorPicker[pickerKey] && (
        <div style={{ position: 'relative', zIndex: 1000 }}>
          <ColorPicker
            color={hexToHsb(value)}
            onChange={(color) => {
              const hex = hsbToHex(color);
              onChange(hex);
            }}
          />
          <Button size="micro" onClick={() => toggleColorPicker(pickerKey)}>Done</Button>
        </div>
      )}
    </BlockStack>
  );

  const TimerPreview = () => (
    <Card>
      <div style={{
        padding: `${spacing.insideTop}px ${spacing.insideTop}px ${spacing.insideBottom}px ${spacing.insideTop}px`,
        textAlign: 'center',
        background: cardType === 'single'
          ? backgroundColor
          : `linear-gradient(135deg, ${gradientColors[0]}, ${gradientColors[1]})`,
        borderRadius: `${borderRadius}px`,
        border: borderSize !== '0' ? `${borderSize}px solid ${borderColor}` : 'none',
        margin: `${spacing.outsideTop}px 0 ${spacing.outsideBottom}px 0`,
        fontFamily: typography.font !== 'theme' ? getFontFamily(typography.font) : 'inherit'
      }}>
        <Text variant="headingLg" as="h2" alignment="center">
          <span style={{ fontSize: `${typography.titleSize}px`, color: typography.titleColor }}>
            {title}
          </span>
        </Text>
        <Text variant="bodyMd" as="p" alignment="center" tone="subdued">
          <span style={{ fontSize: `${typography.subheadingSize}px`, color: typography.subheadingColor }}>
            {subheading}
          </span>
        </Text>
        <div style={{
          fontSize: `${typography.timerSize}px`,
          fontWeight: 'bold',
          margin: '16px 0',
          fontFamily: 'monospace',
          color: typography.timerColor
        }}>
          00:22:04:17
        </div>
        <InlineStack gap="400" align="center">
          <Text variant="bodySm" alignment="center">
            <span style={{ fontSize: `${typography.legendSize}px`, color: typography.legendColor }}>
              {timerLabels.days}
            </span>
          </Text>
          <Text variant="bodySm" alignment="center">
            <span style={{ fontSize: `${typography.legendSize}px`, color: typography.legendColor }}>
              {timerLabels.hrs}
            </span>
          </Text>
          <Text variant="bodySm" alignment="center">
            <span style={{ fontSize: `${typography.legendSize}px`, color: typography.legendColor }}>
              {timerLabels.mins}
            </span>
          </Text>
          <Text variant="bodySm" alignment="center">
            <span style={{ fontSize: `${typography.legendSize}px`, color: typography.legendColor }}>
              {timerLabels.secs}
            </span>
          </Text>
        </InlineStack>
      </div>
    </Card>
  );

  const timerPreview = useMemo(() => (
    <TimerPreview />
  ), [
    title, subheading, timerLabels, spacing, cardType,
    backgroundColor, gradientColors, borderRadius,
    borderSize, borderColor, typography
  ]);

  // Helper function to get font family
  const getFontFamily = (font) => {
    const fontMap = {
      inter: "'Inter', sans-serif",
      poppins: "'Poppins', sans-serif",
      roboto: "'Roboto', sans-serif",
      playfair: "'Playfair Display', serif",
      montserrat: "'Montserrat', sans-serif"
    };
    return fontMap[font] || 'inherit';
  };

  const ContentPanel = ({ hidden }) => {
    if (hidden) return null;
    useEffect(() => {
      console.log('ContentPanel mounted');
    }, []);

    return (
      <BlockStack gap="400">
        <Card>
          <BlockStack gap="400">
            <Text variant="headingMd" as="h3">Countdown name</Text>
            <TextField
              value={timerName}
              onChange={(value) => setTimerName(value)}
              placeholder="Timer name"
              helpText="Only visible to you. For your own internal reference."
            />
          </BlockStack>
        </Card>

        <Card>
          <BlockStack gap="400">
            <Text variant="headingMd" as="h3">Title</Text>
            <TextField
              value={title}
              onChange={(value) => {
                console.log('TextField re-rendered');
                setTitle(value);
              }}
              placeholder="Hurry up!"
            />
          </BlockStack>
        </Card>

        <Card>
          <BlockStack gap="400">
            <Text variant="headingMd" as="h3">Subheading</Text>
            <TextField
              value={subheading}
              onChange={setSubheading}
              placeholder="Sale ends in:"
            />
          </BlockStack>
        </Card>

        <Card>
          <BlockStack gap="400">
            <Text variant="headingMd" as="h3">Timer labels</Text>
            <InlineStack gap="200">
              <TimerLabelField
                label="Days"
                value={timerLabels.days}
                onChange={(value) =>
                  setTimerLabels((prev) => ({ ...prev, days: value }))
                }
              />
              <TextField
                value={timerLabels.hrs}
                onChange={(value) => setTimerLabels({ ...timerLabels, hrs: value })}
                placeholder="Hrs"
              />
              <TextField
                value={timerLabels.mins}
                onChange={(value) => setTimerLabels({ ...timerLabels, mins: value })}
                placeholder="Mins"
              />
              <TextField
                value={timerLabels.secs}
                onChange={(value) => setTimerLabels({ ...timerLabels, secs: value })}
                placeholder="Secs"
              />
            </InlineStack>
          </BlockStack>
        </Card>

        <Card>
          <BlockStack gap="400">
            <Text variant="headingMd" as="h3">Timer Type</Text>
            <BlockStack gap="200">
              <RadioButton
                label="Countdown to a date"
                checked={timerType === 'countdown'}
                id="countdown"
                name="timerType"
                onChange={() => setTimerType('countdown')}
              />
              <Text variant="bodySm" tone="subdued">
                Timer that ends at the specific date.
              </Text>
              <RadioButton
                label="Fixed minutes"
                checked={timerType === 'fixed'}
                id="fixed"
                name="timerType"
                onChange={() => setTimerType('fixed')}
              />
              <Text variant="bodySm" tone="subdued">
                Individual fixed minutes countdown for each buyer session.
              </Text>
              <RadioButton
                label="Daily recurring timer"
                checked={timerType === 'daily'}
                id="daily"
                name="timerType"
                onChange={() => setTimerType('daily')}
                disabled
              />
              <Text variant="bodySm" tone="subdued">
                E.g. every weekday from 9 am to 11 am
              </Text>
              <Text variant="bodySm" tone="subdued">
                Available with Starter plan. <Button variant="plain" size="micro">Upgrade now</Button>
              </Text>
            </BlockStack>
          </BlockStack>
        </Card>

        <Card>
          <BlockStack gap="400">
            <Text variant="headingMd" as="h3">Timer starts</Text>
            <BlockStack gap="200">
              <RadioButton
                label="Right now"
                checked={timerStarts === 'rightnow'}
                id="rightnow"
                name="timerStarts"
                onChange={() => setTimerStarts('rightnow')}
              />
              <RadioButton
                label="Schedule to start later"
                checked={timerStarts === 'scheduled'}
                id="scheduled"
                name="timerStarts"
                onChange={() => setTimerStarts('scheduled')}
                disabled
              />
              <Text variant="bodySm" tone="subdued">
                Available with Starter plan. <Button variant="plain" size="micro">Upgrade now</Button>
              </Text>
            </BlockStack>
          </BlockStack>
        </Card>

        {timerType === 'countdown' ? (
          <Card>
            <BlockStack gap="400">
              <Text variant="headingMd" as="h3">End date</Text>
              <TextField
                value={endDate}
                onChange={setEndDate}
                placeholder="Jun 5, 2025"
              />
              <InlineStack gap="200">
                <TextField
                  value={endTime.hour}
                  onChange={(value) => setEndTime({ ...endTime, hour: value })}
                  placeholder="12"
                />
                <TextField
                  value={endTime.minute}
                  onChange={(value) => setEndTime({ ...endTime, minute: value })}
                  placeholder="35"
                />
                <Select
                  options={[
                    { label: 'AM', value: 'AM' },
                    { label: 'PM', value: 'PM' }
                  ]}
                  value={endTime.period}
                  onChange={(value) => setEndTime({ ...endTime, period: value })}
                />
              </InlineStack>
            </BlockStack>
          </Card>
        ) : (
          <Card>
            <BlockStack gap="400">
              <Text variant="headingMd" as="h3">Duration</Text>
              <InlineStack gap="200">
                <TextField
                  value={duration.hours}
                  onChange={(value) => setDuration({ ...duration, hours: value })}
                  placeholder="0"
                  label="Hours"
                />
                <TextField
                  value={duration.minutes}
                  onChange={(value) => setDuration({ ...duration, minutes: value })}
                  placeholder="30"
                  label="Minutes"
                />
              </InlineStack>
            </BlockStack>
          </Card>
        )}

        <Card>
          <BlockStack gap="400">
            <Text variant="headingMd" as="h3">Once it ends</Text>
            <Select
              options={[
                { label: 'Unpublish timer', value: 'unpublish' },
                { label: 'Hide timer', value: 'hide' },
                { label: 'Show message', value: 'message' }
              ]}
              value={onceEnds}
              onChange={setOnceEnds}
            />
          </BlockStack>
        </Card>

        <div style={{ marginBottom: '2rem' }}>
          <Button variant="primary" fullWidth>
            Continue to Design
          </Button>
        </div>
      </BlockStack>
    );
  };

  const DesignPanel = ({ hidden }) => {
    if (hidden) return null;
    return (
      <BlockStack gap="400">
        <Card>
          <BlockStack gap="400">
            <Text variant="headingMd" as="h3">Template</Text>
            <Select
              options={presetThemes}
              value={template}
              onChange={applyPresetTheme}
            />
          </BlockStack>
        </Card>

        <Card>
          <BlockStack gap="400">
            <Text variant="headingMd" as="h3">Card</Text>
            <BlockStack gap="200">
              <RadioButton
                label="Single color background"
                checked={cardType === 'single'}
                id="single"
                name="cardType"
                onChange={() => setCardType('single')}
              />
              {cardType === 'single' && (
                <ColorPickerField
                  label="Background Color"
                  value={backgroundColor}
                  onChange={setBackgroundColor}
                  pickerKey="backgroundColor"
                />
              )}
              <RadioButton
                label="Gradient background"
                checked={cardType === 'gradient'}
                id="gradient"
                name="cardType"
                onChange={() => setCardType('gradient')}
              />
            </BlockStack>

            {cardType === 'gradient' && (
              <BlockStack gap="200">
                <Text variant="bodyMd">Gradient colors</Text>
                <ColorPickerField
                  label="First Color"
                  value={gradientColors[0]}
                  onChange={(value) => setGradientColors([value, gradientColors[1]])}
                  pickerKey="gradient1"
                />
                <ColorPickerField
                  label="Second Color"
                  value={gradientColors[1]}
                  onChange={(value) => setGradientColors([gradientColors[0], value])}
                  pickerKey="gradient2"
                />
              </BlockStack>
            )}
          </BlockStack>
        </Card>

        <Card>
          <BlockStack gap="400">
            <Text variant="headingMd" as="h3">Border radius</Text>
            <InlineStack gap="200">
              <TextField
                value={borderRadius}
                onChange={setBorderRadius}
                placeholder="8"
                suffix="px"
              />
            </InlineStack>
          </BlockStack>
        </Card>

        <Card>
          <BlockStack gap="400">
            <InlineStack gap="400">
              <div style={{ flex: 1 }}>
                <Text variant="headingMd" as="h3">Border size</Text>
                <InlineStack gap="200">
                  <TextField
                    value={borderSize}
                    onChange={setBorderSize}
                    placeholder="0"
                    suffix="px"
                  />
                </InlineStack>
              </div>
              <div style={{ flex: 1 }}>
                <ColorPickerField
                  label="Border color"
                  value={borderColor}
                  onChange={setBorderColor}
                  pickerKey="borderColor"
                />
              </div>
            </InlineStack>
          </BlockStack>
        </Card>

        <Card>
          <BlockStack gap="400">
            <Text variant="headingMd" as="h3">Spacing</Text>
            <InlineStack gap="200">
              <div style={{ flex: 1 }}>
                <TextField
                  value={spacing.insideTop}
                  onChange={(value) => setSpacing({ ...spacing, insideTop: value })}
                  placeholder="30"
                  suffix="px"
                />
                <Text variant="bodySm" tone="subdued">Inside top</Text>
              </div>
              <div style={{ flex: 1 }}>
                <TextField
                  value={spacing.insideBottom}
                  onChange={(value) => setSpacing({ ...spacing, insideBottom: value })}
                  placeholder="30"
                  suffix="px"
                />
                <Text variant="bodySm" tone="subdued">Inside bottom</Text>
              </div>
            </InlineStack>
            <InlineStack gap="200">
              <div style={{ flex: 1 }}>
                <TextField
                  value={spacing.outsideTop}
                  onChange={(value) => setSpacing({ ...spacing, outsideTop: value })}
                  placeholder="20"
                  suffix="px"
                />
                <Text variant="bodySm" tone="subdued">Outside top</Text>
              </div>
              <div style={{ flex: 1 }}>
                <TextField
                  value={spacing.outsideBottom}
                  onChange={(value) => setSpacing({ ...spacing, outsideBottom: value })}
                  placeholder="20"
                  suffix="px"
                />
                <Text variant="bodySm" tone="subdued">Outside bottom</Text>
              </div>
            </InlineStack>
          </BlockStack>
        </Card>

        <Card>
          <BlockStack gap="400">
            <Text variant="headingMd" as="h3">Typography</Text>
            <Text variant="bodyMd">Font</Text>
            <Select
              options={fontOptions}
              value={typography.font}
              onChange={(value) => setTypography({ ...typography, font: value })}
            />
            <Text variant="bodySm" tone="subdued">
              Theme fonts are not available in the preview mode. Publish timer to preview it in store
            </Text>

            <Text variant="bodyMd">Title size and color</Text>
            <InlineStack gap="200">
              <TextField
                value={typography.titleSize}
                onChange={handleTitleSizeChange}
                placeholder="28"
                suffix="px"
              />
              <ColorPickerField
                label=""
                value={typography.titleColor}
                onChange={handleTitleColorChange}
                pickerKey="titleColor"
              />
            </InlineStack>

            <Text variant="bodyMd">Subheading size and color</Text>
            <InlineStack gap="200">
              <TextField
                value={typography.subheadingSize}
                onChange={(value) => setTypography({ ...typography, subheadingSize: value })}
                placeholder="16"
                suffix="px"
              />
              <ColorPickerField
                label=""
                value={typography.subheadingColor}
                onChange={(value) => setTypography({ ...typography, subheadingColor: value })}
                pickerKey="subheadingColor"
              />
            </InlineStack>

            <Text variant="bodyMd">Timer size and color</Text>
            <InlineStack gap="200">
              <TextField
                value={typography.timerSize}
                onChange={(value) => setTypography({ ...typography, timerSize: value })}
                placeholder="40"
                suffix="px"
              />
              <ColorPickerField
                label=""
                value={typography.timerColor}
                onChange={(value) => setTypography({ ...typography, timerColor: value })}
                pickerKey="timerColor"
              />
            </InlineStack>

            <Text variant="bodyMd">Legend size and color</Text>
            <InlineStack gap="200">
              <TextField
                value={typography.legendSize}
                onChange={(value) => setTypography({ ...typography, legendSize: value })}
                placeholder="14"
                suffix="px"
              />
              <ColorPickerField
                label=""
                value={typography.legendColor}
                onChange={(value) => setTypography({ ...typography, legendColor: value })}
                pickerKey="legendColor"
              />
            </InlineStack>
          </BlockStack>
        </Card>

        <div style={{ marginBottom: '2rem' }}>
          <Button variant="primary" fullWidth>
            Continue to Placement
          </Button>
        </div>
      </BlockStack>
    );
  };

  const PlacementPanel = ({ hidden }) => {
    if (hidden) return null;
    return (
      <BlockStack gap="400">
        <Card>
          <BlockStack gap="400">
            <Text variant="headingMd" as="h3">Target pages</Text>
            <BlockStack gap="200">
              <RadioButton
                label="All product pages"
                checked={targetPages === 'allproducts'}
                id="allproducts"
                name="targetPages"
                onChange={() => setTargetPages('allproducts')}
              />
              <RadioButton
                label="Specific products"
                checked={targetPages === 'specific'}
                id="specific"
                name="targetPages"
                onChange={() => setTargetPages('specific')}
              />
              {targetPages === 'specific' && (
                <TextField
                  value={specificProducts}
                  onChange={setSpecificProducts}
                  placeholder="Search for products..."
                />
              )}
              <RadioButton
                label="All collection pages"
                checked={targetPages === 'collections'}
                id="collections"
                name="targetPages"
                onChange={() => setTargetPages('collections')}
              />
              <RadioButton
                label="Specific collections"
                checked={targetPages === 'specificcollections'}
                id="specificcollections"
                name="targetPages"
                onChange={() => setTargetPages('specificcollections')}
              />
            </BlockStack>
          </BlockStack>
        </Card>

        <Card>
          <BlockStack gap="400">
            <Text variant="headingMd" as="h3">Position</Text>
            <Select
              options={[
                { label: 'Above add to cart button', value: 'abovebutton' },
                { label: 'Below add to cart button', value: 'belowbutton' },
                { label: 'Above product description', value: 'abovedescription' },
                { label: 'Below product description', value: 'belowdescription' }
              ]}
              value={position}
              onChange={setPosition}
            />
          </BlockStack>
        </Card>

        <Card>
          <BlockStack gap="400">
            <Text variant="headingMd" as="h3">Device display</Text>
            <BlockStack gap="200">
              <RadioButton
                label="All devices"
                checked={deviceDisplay === 'all'}
                id="all"
                name="deviceDisplay"
                onChange={() => setDeviceDisplay('all')}
              />
              <RadioButton
                label="Desktop only"
                checked={deviceDisplay === 'desktop'}
                id="desktop"
                name="deviceDisplay"
                onChange={() => setDeviceDisplay('desktop')}
              />
              <RadioButton
                label="Mobile only"
                checked={deviceDisplay === 'mobile'}
                id="mobile"
                name="deviceDisplay"
                onChange={() => setDeviceDisplay('mobile')}
              />
            </BlockStack>
          </BlockStack>
        </Card>

        <div style={{ marginBottom: '2rem' }}>
          <Button variant="primary" fullWidth>
            Save and Publish
          </Button>
        </div>
      </BlockStack>
    );
  };

  // Custom tab navigation
  const TabNavigation = () => (
    <Card>
      <InlineStack gap="200">
        <Button
          pressed={selectedTab === 'content'}
          onClick={() => setSelectedTab('content')}
          variant={selectedTab === 'content' ? 'primary' : 'secondary'}
        >
          Content
        </Button>
        <Button
          pressed={selectedTab === 'design'}
          onClick={() => setSelectedTab('design')}
          variant={selectedTab === 'design' ? 'primary' : 'secondary'}
        >
          Design
        </Button>
        <Button
          pressed={selectedTab === 'placement'}
          onClick={() => setSelectedTab('placement')}
          variant={selectedTab === 'placement' ? 'primary' : 'secondary'}
        >
          Placement
        </Button>
      </InlineStack>
    </Card>
  );

  const TimerLabelField = React.memo(function TimerLabelField({ label, value, onChange }) {
    return (
      <TextField
        label={label}
        value={value}
        onChange={onChange}
        placeholder={label}
        autoComplete="off"
      />
    );
  });

  const handleTitleSizeChange = useCallback(
    (value) => setTypography((prev) => ({ ...prev, titleSize: value })),
    []
  );
  const handleTitleColorChange = useCallback(
    (value, _id) => {
      setTypography((prev) => ({ ...prev, titleColor: value }));
    },
    []
  );


  return (

    <Page
      title={
        <InlineStack gap="200" align="start">
          <Text variant="headingLg" as="h1">Timer name</Text>
          <Badge tone="info">Not published</Badge>
        </InlineStack>
      }
      subtitle="Timer ID: Save or Publish to show timer ID"
      backAction={{ content: 'Back', onAction: () => navigate('/timers/choose-type') }}
      primaryAction={{ content: 'Publish', onAction: () => { } }}
    >
      <TextField
        label="Test input"
        value={title}
        onChange={setTitle}
        autoComplete="off"
      />

      <Layout>
        <Layout.Section variant="oneHalf">
          <BlockStack gap="400">
            <TabNavigation />
            {selectedTab === 'content' && MemoizedContentPanel}
            {selectedTab === 'design' && MemoizedDesignPanel}
            {selectedTab === 'placement' && MemoizedPlacementPanel}

          </BlockStack>
        </Layout.Section>

        <Layout.Section variant="oneHalf">
          {/* {timerPreview} */}
          <Card>
            <Text>Preview here</Text>
          </Card>
        </Layout.Section>
      </Layout>
    </Page>
  );
}