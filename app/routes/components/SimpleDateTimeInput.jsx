import { useState, useCallback, useMemo, useEffect } from 'react';
import {
  Popover,
  TextField,
  Button,
  InlineStack,
  BlockStack,
  Text,
  Box,
  Icon,
  Divider,
  Select,
  Checkbox,
  Card,
  Banner
} from '@shopify/polaris';
import { CalendarIcon, ClockIcon, AlertCircleIcon } from '@shopify/polaris-icons';

// Custom Time Picker Component
function TimePicker({ value, onChange }) {
  const parseTime = useCallback((timeStr) => {
    if (!timeStr) return { hour: 12, minute: 0, period: 'PM' };
    const [hourStr, minuteStr] = timeStr.split(':');
    let hour = parseInt(hourStr);
    const minute = parseInt(minuteStr) || 0;
    const period = hour >= 12 ? 'PM' : 'AM';
    
    if (hour === 0) hour = 12;
    else if (hour > 12) hour = hour - 12;
    
    return { hour, minute, period };
  }, []);

  const timeObj = useMemo(() => parseTime(value), [value, parseTime]);

  const handleChange = useCallback((field, newValue) => {
    const updated = { ...timeObj, [field]: newValue };
    
    let hour24 = parseInt(updated.hour);
    if (updated.period === 'AM' && hour24 === 12) hour24 = 0;
    else if (updated.period === 'PM' && hour24 !== 12) hour24 += 12;
    
    const formatted = `${String(hour24).padStart(2, '0')}:${String(updated.minute).padStart(2, '0')}`;
    onChange(formatted);
  }, [timeObj, onChange]);

  const hourOptions = useMemo(() => {
    return Array.from({ length: 12 }, (_, i) => {
      const val = i + 1;
      return { label: String(val).padStart(2, '0'), value: String(val) };
    });
  }, []);

  const minuteOptions = useMemo(() => {
    return [0, 15, 30, 45].map(min => ({
      label: String(min).padStart(2, '0'),
      value: String(min)
    }));
  }, []);

  return (
    <InlineStack gap="200" blockAlign="center">
      <Box minWidth="80px">
        <Select
          label="Hour"
          labelHidden
          options={hourOptions}
          value={String(timeObj.hour)}
          onChange={(val) => handleChange('hour', val)}
        />
      </Box>
      
      <Text as="span" variant="headingMd">:</Text>
      
      <Box minWidth="80px">
        <Select
          label="Minute"
          labelHidden
          options={minuteOptions}
          value={String(timeObj.minute)}
          onChange={(val) => handleChange('minute', val)}
        />
      </Box>
      
      <Box minWidth="80px">
        <Select
          label="Period"
          labelHidden
          options={[
            { label: 'AM', value: 'AM' },
            { label: 'PM', value: 'PM' }
          ]}
          value={timeObj.period}
          onChange={(val) => handleChange('period', val)}
        />
      </Box>
    </InlineStack>
  );
}

// ✅ UPDATED: Simplified DateTime Input with proper format handling
function SimpleDateTimeInput({ 
  label, 
  value, 
  onChange, 
  disabled = false,
  error,
  name
}) {
  const [popoverActive, setPopoverActive] = useState(false);
  const [tempDate, setTempDate] = useState('');
  const [tempTime, setTempTime] = useState('00:00');

  // ✅ UPDATED: Normalize input value to handle both formats
  const normalizedValue = useMemo(() => {
    if (!value) return '';
    
    try {
      // Handle both "2024-10-09T14:30" and "2024-10-09T14:30:00.000Z"
      const date = new Date(value);
      if (isNaN(date.getTime())) return '';
      
      // Return ISO string for consistency
      return date.toISOString();
    } catch (e) {
      console.warn('Invalid date value:', value);
      return '';
    }
  }, [value]);

  const handlePopoverOpen = useCallback(() => {
    if (normalizedValue) {
      const date = new Date(normalizedValue);
      if (!isNaN(date.getTime())) {
        const dateStr = date.toISOString().split('T')[0];
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');
        setTempDate(dateStr);
        setTempTime(`${hours}:${minutes}`);
      }
    } else {
      const now = new Date();
      setTempDate(now.toISOString().split('T')[0]);
      setTempTime('00:00');
    }
    setPopoverActive(true);
  }, [normalizedValue]);

  const displayValue = useMemo(() => {
    if (!normalizedValue) return '';
    const date = new Date(normalizedValue);
    if (isNaN(date.getTime())) return '';
    
    const options = { 
      month: 'short', 
      day: 'numeric', 
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    };
    return date.toLocaleString('en-US', options);
  }, [normalizedValue]);

  // ✅ UPDATED: Return datetime-local format for form submission
  const handleApply = useCallback(() => {
    if (tempDate && tempTime) {
      // Create datetime-local format: "2024-10-09T14:30"
      const dateTimeStr = `${tempDate}T${tempTime}`;
      const newDate = new Date(dateTimeStr);
      
      if (!isNaN(newDate.getTime())) {
        // Return datetime-local format (not full ISO) for form compatibility
        onChange(dateTimeStr);
      }
    }
    setPopoverActive(false);
  }, [tempDate, tempTime, onChange]);

  const activator = (
    <div onClick={() => !disabled && handlePopoverOpen()}>
      <TextField
        label={label}
        value={displayValue}
        disabled={disabled}
        error={error}
        name={name}
        autoComplete="off"
        readOnly
        prefix={<Icon source={CalendarIcon} />}
        connectedRight={
          <Button 
            onClick={() => !disabled && handlePopoverOpen()}
            disabled={disabled}
          >
            Select
          </Button>
        }
      />
    </div>
  );

  return (
    <Popover
      active={popoverActive}
      activator={activator}
      onClose={() => setPopoverActive(false)}
      preferredAlignment="left"
    >
      <Box padding="400" minWidth="320px">
        <BlockStack gap="400">
          <Text variant="headingMd" as="h3">
            Select Date & Time
          </Text>

          <TextField
            label="Date"
            type="date"
            value={tempDate}
            onChange={setTempDate}
            autoComplete="off"
          />

          <BlockStack gap="200">
            <Text variant="bodyMd" as="label" fontWeight="semibold">
              Time
            </Text>
            <TimePicker
              value={tempTime}
              onChange={setTempTime}
            />
          </BlockStack>

          <Divider />

          <InlineStack gap="200" align="end">
            <Button onClick={() => setPopoverActive(false)}>Cancel</Button>
            <Button 
              variant="primary" 
              onClick={handleApply}
              disabled={!tempDate}
            >
              Apply
            </Button>
          </InlineStack>
        </BlockStack>
      </Box>
    </Popover>
  );
}

// ✅ UPDATED: EditPageDateSection with proper format handling
export function EditPageDateSection({ 
  startsAt, 
  setStartsAt, 
  endsAt, 
  setEndsAt 
}) {
  const [hasEndDate, setHasEndDate] = useState(!!endsAt);
  const [dateWarning, setDateWarning] = useState('');
  const [previousStartDate, setPreviousStartDate] = useState(startsAt);

  // ✅ UPDATED: Normalize dates for comparison (handles both formats)
  const normalizeDate = useCallback((dateValue) => {
    if (!dateValue) return null;
    try {
      const date = new Date(dateValue);
      return isNaN(date.getTime()) ? null : date;
    } catch (e) {
      return null;
    }
  }, []);

  // Check if end date is before start date
  useEffect(() => {
    if (startsAt && endsAt && hasEndDate) {
      const start = normalizeDate(startsAt);
      const end = normalizeDate(endsAt);
      
      if (start && end) {
        if (end < start) {
          setDateWarning('End date must be after start date');
        } else {
          setDateWarning('');
        }
      }
    } else {
      setDateWarning('');
    }
  }, [startsAt, endsAt, hasEndDate, normalizeDate]);

  const handleStartDateChange = useCallback((newStartDate) => {
    const oldStart = normalizeDate(previousStartDate);
    const newStart = normalizeDate(newStartDate);

    if (newStart) {
      // Check if month was pushed
      if (oldStart && endsAt && hasEndDate) {
        const monthDiff = newStart.getMonth() - oldStart.getMonth();
        const yearDiff = newStart.getFullYear() - oldStart.getFullYear();
        const totalMonthDiff = yearDiff * 12 + monthDiff;

        // If month changed, auto-push end date
        if (totalMonthDiff !== 0) {
          const currentEnd = normalizeDate(endsAt);
          if (currentEnd) {
            const newEnd = new Date(currentEnd);
            newEnd.setMonth(newEnd.getMonth() + totalMonthDiff);
            // ✅ Return datetime-local format
            const formatted = newEnd.toISOString().slice(0, 16);
            setEndsAt(formatted);
          }
        }
      }

      setStartsAt(newStartDate);
      setPreviousStartDate(newStartDate);
    }
  }, [previousStartDate, endsAt, hasEndDate, setStartsAt, setEndsAt, normalizeDate]);

  const handleEndDateToggle = useCallback((checked) => {
    setHasEndDate(checked);
    setDateWarning('');
    if (!checked) {
      setEndsAt('');
    } else {
      const baseDate = normalizeDate(startsAt) || new Date();
      const defaultEnd = new Date(baseDate);
      defaultEnd.setDate(defaultEnd.getDate() + 30);
      defaultEnd.setHours(23, 59, 0, 0);
      // ✅ Return datetime-local format
      const formatted = defaultEnd.toISOString().slice(0, 16);
      setEndsAt(formatted);
    }
  }, [startsAt, setEndsAt, normalizeDate]);

  return (
    <Card title="Active Dates" sectioned>
      <BlockStack gap="400">
        <SimpleDateTimeInput
          label="Start Date & Time"
          value={startsAt}
          onChange={handleStartDateChange}
          name="startsAt"
        />

        <Divider />

        <Checkbox
          label="Set end date and time"
          checked={hasEndDate}
          onChange={handleEndDateToggle}
          helpText="Leave unchecked to run the discount indefinitely"
        />

        {hasEndDate && (
          <BlockStack gap="300">
            {dateWarning && (
              <Banner tone="warning">
                <Text as="span" fontWeight="medium">
                  {dateWarning}
                </Text>
              </Banner>
            )}
            
            <Box paddingInlineStart="600">
              <SimpleDateTimeInput
                label="End Date & Time"
                value={endsAt}
                onChange={setEndsAt}
                name="endsAt"
              />
            </Box>
          </BlockStack>
        )}

        <Box
          padding="300"
          background="bg-surface-info-subdued"
          borderRadius="200"
          borderWidth="025"
          borderColor="border-info"
        >
          <InlineStack gap="200" blockAlign="center">
            <div style={{
              display: 'flex',
              alignItems: 'center',
              flexShrink: 0
            }}>
              <Icon source={ClockIcon} tone="info" />
            </div>
            <Text variant="bodySm" fontWeight="semibold">
              Times are displayed in your store's timezone
            </Text>
          </InlineStack>
        </Box>
      </BlockStack>
    </Card>
  );
}

// ✅ UPDATED: NewPageDateSection with proper format handling
export function NewPageDateSection({ startDate, endDate, disabled = false }) {
  const [hasEndDate, setHasEndDate] = useState(!!endDate.value);
  const [dateWarning, setDateWarning] = useState('');
  const [previousStartDate, setPreviousStartDate] = useState(startDate.value);

  // ✅ UPDATED: Normalize dates for comparison
  const normalizeDate = useCallback((dateValue) => {
    if (!dateValue) return null;
    try {
      const date = new Date(dateValue);
      return isNaN(date.getTime()) ? null : date;
    } catch (e) {
      return null;
    }
  }, []);

  // Check if end date is before start date
  useEffect(() => {
    if (startDate.value && endDate.value && hasEndDate) {
      const start = normalizeDate(startDate.value);
      const end = normalizeDate(endDate.value);
      
      if (start && end) {
        if (end < start) {
          setDateWarning('End date must be after start date');
        } else {
          setDateWarning('');
        }
      }
    } else {
      setDateWarning('');
    }
  }, [startDate.value, endDate.value, hasEndDate, normalizeDate]);

  const handleStartDateChange = useCallback((newStartDate) => {
    const oldStart = normalizeDate(previousStartDate);
    const newStart = normalizeDate(newStartDate);

    if (newStart) {
      // Check if month was pushed
      if (oldStart && endDate.value && hasEndDate) {
        const monthDiff = newStart.getMonth() - oldStart.getMonth();
        const yearDiff = newStart.getFullYear() - oldStart.getFullYear();
        const totalMonthDiff = yearDiff * 12 + monthDiff;

        // If month changed, auto-push end date
        if (totalMonthDiff !== 0) {
          const currentEnd = normalizeDate(endDate.value);
          if (currentEnd) {
            const newEnd = new Date(currentEnd);
            newEnd.setMonth(newEnd.getMonth() + totalMonthDiff);
            // ✅ Return datetime-local format
            const formatted = newEnd.toISOString().slice(0, 16);
            endDate.onChange(formatted);
          }
        }
      }

      startDate.onChange(newStartDate);
      setPreviousStartDate(newStartDate);
    }
  }, [previousStartDate, endDate, hasEndDate, startDate, normalizeDate]);

  const handleEndDateToggle = useCallback((checked) => {
    setHasEndDate(checked);
    setDateWarning('');
    if (!checked) {
      endDate.onChange(null);
    } else {
      const baseDate = normalizeDate(startDate.value) || new Date();
      const defaultEnd = new Date(baseDate);
      defaultEnd.setDate(defaultEnd.getDate() + 30);
      defaultEnd.setHours(23, 59, 0, 0);
      // ✅ Return datetime-local format
      const formatted = defaultEnd.toISOString().slice(0, 16);
      endDate.onChange(formatted);
    }
  }, [endDate, startDate.value, normalizeDate]);

  return (
    <Card>
      <BlockStack gap="500">
        <Box>
          <Text variant="headingMd" as="h2">
            Schedule
          </Text>
          <Text as="p" variant="bodySm" tone="subdued">
            Set when your discount will be active
          </Text>
        </Box>

        <SimpleDateTimeInput
          label="Start date and time"
          value={startDate.value}
          onChange={handleStartDateChange}
          name="startsAt"
          disabled={disabled}
        />

        <Checkbox
          label="Set end date and time"
          checked={hasEndDate}
          onChange={handleEndDateToggle}
          helpText="Leave unchecked to run the discount indefinitely"
          disabled={disabled}
        />

        {hasEndDate && (
          <BlockStack gap="300">
            {dateWarning && (
              <Banner tone="warning">
                <Text as="span" fontWeight="medium">
                  {dateWarning}
                </Text>
              </Banner>
            )}
            
            <Box paddingInlineStart="600">
              <SimpleDateTimeInput
                label="End date and time"
                value={endDate.value}
                onChange={endDate.onChange}
                name="endsAt"
                disabled={disabled}
              />
            </Box>
          </BlockStack>
        )}

        <Box
          padding="300"
          background="bg-surface-info-subdued"
          borderRadius="200"
          borderWidth="025"
          borderColor="border-info"
        >
          <InlineStack gap="200" blockAlign="center">
            <div style={{
              display: 'flex',
              alignItems: 'center',
              flexShrink: 0
            }}>
              <Icon source={ClockIcon} tone="info" />
            </div>
            <Text variant="bodySm" fontWeight="semibold">
              Times are displayed in your store's timezone
            </Text>
          </InlineStack>
        </Box>
      </BlockStack>
    </Card>
  );
}

export default SimpleDateTimeInput;