import React, { useState, useRef, useEffect } from 'react';
import {
  TextField,
  Button,
  Popover,
  Text,
  InlineStack,
  BlockStack,
} from '@shopify/polaris';

const ModernColorPicker = ({ 
  value, 
  onChange, 
  label, 
  disabled = false
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [hexValue, setHexValue] = useState(value || 'ff0000');
  const [hue, setHue] = useState(0);
  const [saturation, setSaturation] = useState(100);
  const [brightness, setBrightness] = useState(100);
  const [alpha, setAlpha] = useState(100);
  
  const activatorRef = useRef(null);
  const saturationRef = useRef(null);
  const hueRef = useRef(null);
  const alphaRef = useRef(null);
  const isDraggingRef = useRef(null);

  useEffect(() => {
    if (value) {
      setHexValue(value);
      const hsv = hexToHsv(value);
      setHue(hsv.h);
      setSaturation(hsv.s);
      setBrightness(hsv.v);
    }
  }, [value]);

  // HSV to Hex conversion
  const hsvToHex = (h, s, v) => {
    s = s / 100;
    v = v / 100;
    const c = v * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = v - c;
    let r = 0, g = 0, b = 0;

    if (h >= 0 && h < 60) { r = c; g = x; b = 0; }
    else if (h >= 60 && h < 120) { r = x; g = c; b = 0; }
    else if (h >= 120 && h < 180) { r = 0; g = c; b = x; }
    else if (h >= 180 && h < 240) { r = 0; g = x; b = c; }
    else if (h >= 240 && h < 300) { r = x; g = 0; b = c; }
    else if (h >= 300 && h < 360) { r = c; g = 0; b = x; }

    r = Math.round((r + m) * 255);
    g = Math.round((g + m) * 255);
    b = Math.round((b + m) * 255);

    return ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
  };

  // Hex to HSV conversion
  const hexToHsv = (hex) => {
    const r = parseInt(hex.substr(0, 2), 16) / 255;
    const g = parseInt(hex.substr(2, 2), 16) / 255;
    const b = parseInt(hex.substr(4, 2), 16) / 255;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    
    let h = 0;
    const s = max === 0 ? 0 : (d / max) * 100;
    const v = max * 100;

    if (max !== min) {
      switch (max) {
        case r: h = ((g - b) / d + (g < b ? 6 : 0)) * 60; break;
        case g: h = ((b - r) / d + 2) * 60; break;
        case b: h = ((r - g) / d + 4) * 60; break;
      }
    }

    return { h, s, v };
  };

  const updateColor = (h, s, v) => {
    const newHex = hsvToHex(h, s, v);
    setHue(h);
    setSaturation(s);
    setBrightness(v);
    setHexValue(newHex);
    onChange(newHex);
  };

  const handleSaturationMouseDown = (e) => {
    isDraggingRef.current = 'saturation';
    handleSaturationMove(e);
  };

  const handleSaturationMove = (e) => {
    if (!saturationRef.current) return;
    const rect = saturationRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    const y = Math.max(0, Math.min(e.clientY - rect.top, rect.height));
    const newS = (x / rect.width) * 100;
    const newV = 100 - (y / rect.height) * 100;
    updateColor(hue, newS, newV);
  };

  const handleHueMouseDown = (e) => {
    isDraggingRef.current = 'hue';
    handleHueMove(e);
  };

  const handleHueMove = (e) => {
    if (!hueRef.current) return;
    const rect = hueRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    const newH = (x / rect.width) * 360;
    updateColor(newH, saturation, brightness);
  };

  const handleAlphaMouseDown = (e) => {
    isDraggingRef.current = 'alpha';
    handleAlphaMove(e);
  };

  const handleAlphaMove = (e) => {
    if (!alphaRef.current) return;
    const rect = alphaRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    const newAlpha = (x / rect.width) * 100;
    setAlpha(newAlpha);
  };

  useEffect(() => {
    const handleMouseMove = (e) => {
      if (isDraggingRef.current === 'saturation') handleSaturationMove(e);
      else if (isDraggingRef.current === 'hue') handleHueMove(e);
      else if (isDraggingRef.current === 'alpha') handleAlphaMove(e);
    };

    const handleMouseUp = () => {
      isDraggingRef.current = null;
    };

    if (isDraggingRef.current) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      return () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [hue, saturation, brightness]);

  const handleHexChange = (newHex) => {
    const cleanHex = newHex.replace('#', '').toLowerCase();
    if (/^[0-9a-f]{0,6}$/i.test(cleanHex)) {
      setHexValue(cleanHex);
      if (cleanHex.length === 6) {
        const hsv = hexToHsv(cleanHex);
        setHue(hsv.h);
        setSaturation(hsv.s);
        setBrightness(hsv.v);
        onChange(cleanHex);
      }
    }
  };

  const presetColors = [
    'ff0000', 'ff7f00', 'ffff00', '00ff00', '0000ff', '4b0082', '9400d3',
    'ffffff', 'c0c0c0', '808080', '000000', 'ff69b4', '00ffff', 'ffa500'
  ];

  const currentColor = `#${hexValue}`;
  const hueColor = hsvToHex(hue, 100, 100);

  const activator = (
    <div
      ref={activatorRef}
      onClick={() => !disabled && setIsOpen(!isOpen)}
      style={{
        width: '36px',
        height: '36px',
        borderRadius: '50%',
        border: '2px solid #e1e3e5',
        cursor: disabled ? 'not-allowed' : 'pointer',
        boxShadow: '0 1px 3px rgba(0,0,0,0.12)',
        transition: 'all 0.15s ease',
        opacity: disabled ? 0.5 : 1,
        position: 'relative',
        background: `
          linear-gradient(45deg, #ccc 25%, transparent 25%, transparent 75%, #ccc 75%, #ccc),
          linear-gradient(45deg, #ccc 25%, transparent 25%, transparent 75%, #ccc 75%, #ccc)
        `,
        backgroundSize: '8px 8px',
        backgroundPosition: '0 0, 4px 4px',
      }}
      title={label}
    >
      <div style={{
        position: 'absolute',
        inset: 0,
        borderRadius: '50%',
        backgroundColor: currentColor,
        opacity: alpha / 100,
      }} />
    </div>
  );

  return (
    <Popover
      active={isOpen}
      activator={activator}
      onClose={() => setIsOpen(false)}
      preferredAlignment="left"
      preferredPosition="below"
    >
      <div style={{ padding: '16px', width: '280px' }}>
        <BlockStack gap="300">
          {/* Saturation/Brightness Picker */}
          <div
            ref={saturationRef}
            onMouseDown={handleSaturationMouseDown}
            style={{
              width: '100%',
              height: '160px',
              borderRadius: '8px',
              position: 'relative',
              cursor: 'crosshair',
              background: `
                linear-gradient(to top, #000, transparent),
                linear-gradient(to right, #fff, #${hueColor})
              `,
              boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.1)',
            }}
          >
            <div style={{
              position: 'absolute',
              left: `${saturation}%`,
              top: `${100 - brightness}%`,
              width: '14px',
              height: '14px',
              border: '2px solid white',
              borderRadius: '50%',
              boxShadow: '0 0 0 1px rgba(0,0,0,0.3), 0 2px 4px rgba(0,0,0,0.3)',
              transform: 'translate(-50%, -50%)',
              pointerEvents: 'none',
            }} />
          </div>

          {/* Controls Row */}
          <InlineStack gap="200" align="space-between">
            {/* Color Preview */}
            <div style={{
              width: '48px',
              height: '48px',
              borderRadius: '6px',
              position: 'relative',
              background: `
                linear-gradient(45deg, #ccc 25%, transparent 25%, transparent 75%, #ccc 75%, #ccc),
                linear-gradient(45deg, #ccc 25%, transparent 25%, transparent 75%, #ccc 75%, #ccc)
              `,
              backgroundSize: '8px 8px',
              backgroundPosition: '0 0, 4px 4px',
              boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.1)',
            }}>
              <div style={{
                position: 'absolute',
                inset: 0,
                borderRadius: '6px',
                backgroundColor: currentColor,
                opacity: alpha / 100,
              }} />
            </div>

            {/* Sliders */}
            <div style={{ flex: 1 }}>
              <BlockStack gap="200">
                {/* Hue Slider */}
                <div style={{ position: 'relative' }}>
                  <div
                    ref={hueRef}
                    onMouseDown={handleHueMouseDown}
                    style={{
                      width: '100%',
                      height: '12px',
                      borderRadius: '6px',
                      background: 'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)',
                      cursor: 'pointer',
                      position: 'relative',
                      boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.1)',
                    }}
                  >
                    <div style={{
                      position: 'absolute',
                      left: `${(hue / 360) * 100}%`,
                      top: '50%',
                      width: '16px',
                      height: '16px',
                      border: '2px solid white',
                      borderRadius: '50%',
                      boxShadow: '0 0 0 1px rgba(0,0,0,0.3), 0 1px 3px rgba(0,0,0,0.4)',
                      transform: 'translate(-50%, -50%)',
                      pointerEvents: 'none',
                      backgroundColor: `#${hueColor}`,
                    }} />
                  </div>
                </div>

                {/* Alpha Slider */}
                <div style={{ position: 'relative' }}>
                  <div
                    ref={alphaRef}
                    onMouseDown={handleAlphaMouseDown}
                    style={{
                      width: '100%',
                      height: '12px',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      position: 'relative',
                      background: `
                        linear-gradient(45deg, #ccc 25%, transparent 25%, transparent 75%, #ccc 75%, #ccc),
                        linear-gradient(45deg, #ccc 25%, transparent 25%, transparent 75%, #ccc 75%, #ccc)
                      `,
                      backgroundSize: '8px 8px',
                      backgroundPosition: '0 0, 4px 4px',
                      boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.1)',
                    }}
                  >
                    <div style={{
                      position: 'absolute',
                      inset: 0,
                      borderRadius: '6px',
                      background: `linear-gradient(to right, transparent, ${currentColor})`,
                    }} />
                    <div style={{
                      position: 'absolute',
                      left: `${alpha}%`,
                      top: '50%',
                      width: '16px',
                      height: '16px',
                      border: '2px solid white',
                      borderRadius: '50%',
                      boxShadow: '0 0 0 1px rgba(0,0,0,0.3), 0 1px 3px rgba(0,0,0,0.4)',
                      transform: 'translate(-50%, -50%)',
                      pointerEvents: 'none',
                      backgroundColor: currentColor,
                      opacity: alpha / 100,
                    }} />
                  </div>
                </div>
              </BlockStack>
            </div>
          </InlineStack>

          {/* Hex Input */}
          <TextField
            value={hexValue}
            onChange={handleHexChange}
            prefix="#"
            autoComplete="off"
            maxLength={6}
            monospaced
          />

          {/* Preset Colors */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, 1fr)',
            gap: '6px',
          }}>
            {presetColors.map((color) => (
              <div
                key={color}
                onClick={() => {
                  setHexValue(color);
                  const hsv = hexToHsv(color);
                  setHue(hsv.h);
                  setSaturation(hsv.s);
                  setBrightness(hsv.v);
                  onChange(color);
                }}
                style={{
                  width: '100%',
                  aspectRatio: '1',
                  backgroundColor: `#${color}`,
                  borderRadius: '4px',
                  cursor: 'pointer',
                  border: hexValue === color ? '2px solid #008060' : '1px solid #e1e3e5',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.1)',
                  transition: 'all 0.15s ease',
                }}
                onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.1)'}
                onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
              />
            ))}
          </div>

          {/* Actions */}
          <InlineStack gap="200" align="end">
            <Button size="slim" onClick={() => setIsOpen(false)}>
              Cancel
            </Button>
            <Button 
              size="slim" 
              variant="primary" 
              onClick={() => setIsOpen(false)}
            >
              Done
            </Button>
          </InlineStack>
        </BlockStack>
      </div>
    </Popover>
  );
};

export { ModernColorPicker };