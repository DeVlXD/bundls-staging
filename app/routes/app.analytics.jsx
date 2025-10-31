import {
  Page,
  Card,
  Text,
  BlockStack,
  InlineStack,
  Grid,
  Select,
  DatePicker,
  Popover,
  Button,
  Badge,
  Divider,
} from "@shopify/polaris";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
  LineChart,
  Line,
  Area,
  AreaChart,
} from "recharts";
import { useState, useCallback } from "react";

// Modern color palette
const COLORS = {
  primary: "#2563eb",     // Blue
  secondary: "#06b6d4",   // Cyan
  accent: "#8b5cf6",      // Purple
  success: "#10b981",     // Green
  warning: "#f59e0b",     // Amber
  danger: "#ef4444",      // Red
  neutral: "#6b7280",     // Gray
  light: "#f8fafc",       // Light gray
};

const CHART_COLORS = [
  COLORS.primary,
  COLORS.secondary,
  COLORS.accent,
  COLORS.success,
  COLORS.warning,
  COLORS.danger,
];

// Mock data for demonstration
const mockAnalytics = [
  { appliedAt: "2025-06-15", discountType: "volume", discountAmount: 25.50, cartValue: 150, cartSize: 3, conversionRate: 8.5, deviceType: "desktop", shopId: "shop1", discountId: "VOL001", productIds: "1,2,3", purchasedProductIds: "1,2" },
  { appliedAt: "2025-06-14", discountType: "bogo", discountAmount: 45.00, cartValue: 200, cartSize: 4, conversionRate: 12.3, deviceType: "mobile", shopId: "shop1", discountId: "BOGO001", productIds: "2,3,4", purchasedProductIds: "2,3" },
  { appliedAt: "2025-06-13", discountType: "volume", discountAmount: 35.75, cartValue: 175, cartSize: 2, conversionRate: 9.8, deviceType: "desktop", shopId: "shop2", discountId: "VOL002", productIds: "1,3,5", purchasedProductIds: "1,3" },
  { appliedAt: "2025-06-12", discountType: "bogo", discountAmount: 55.25, cartValue: 250, cartSize: 5, conversionRate: 15.2, deviceType: "tablet", shopId: "shop1", discountId: "BOGO001", productIds: "3,4,5", purchasedProductIds: "3,4" },
];

const mockCountries = [
  { name: "United States", value: 45 },
  { name: "Canada", value: 25 },
  { name: "United Kingdom", value: 15 },
  { name: "Australia", value: 8 },
  { name: "Germany", value: 7 }
];

const errorLogsData = [
  { date: '2025-06-15', error: 'Invalid customer', count: 12 },
  { date: '2025-06-14', error: 'Invalid customer', count: 8 },
  { date: '2025-06-13', error: 'Invalid customer', count: 6 },
  { date: '2025-06-15', error: 'Product not eligible', count: 23 },
  { date: '2025-06-14', error: 'Product not eligible', count: 19 },
  { date: '2025-06-13', error: 'Product not eligible', count: 21 },
  { date: '2025-06-15', error: 'Discount expired', count: 5 },
  { date: '2025-06-14', error: 'Discount expired', count: 8 },
  { date: '2025-06-13', error: 'Discount expired', count: 14 },
];

export default function ModernAnalyticsDashboard() {
  const analytics = mockAnalytics;
  const countries = mockCountries;
  
  // State
  const [discountType, setDiscountType] = useState("all");
  const [dateRange, setDateRange] = useState("last30");
  const [datePickerActive, setDatePickerActive] = useState(false);
  const [customRange, setCustomRange] = useState({
    start: new Date(new Date().setDate(new Date().getDate() - 30)),
    end: new Date(),
  });
  
  // Handlers
  const toggleDatePicker = useCallback(() => setDatePickerActive((active) => !active), []);
  const handleDiscountTypeChange = useCallback((value) => setDiscountType(value), []);
  const handleDateRangeChange = useCallback((value) => {
    setDateRange(value);
    if (value === "custom") setDatePickerActive(true);
  }, []);
  const handleDatePickerChange = useCallback(({ start, end }) => setCustomRange({ start, end }), []);
  const applyCustomDate = useCallback(() => setDatePickerActive(false), []);
  
  // Data processing with proper date filtering
  const filteredData = analytics.filter(record => {
    const typeMatch = discountType === "all" || record.discountType.toLowerCase() === discountType.toLowerCase();
    
    let dateMatch = true;
    const recordDate = new Date(record.appliedAt);
    
    if (dateRange === "last7") {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      dateMatch = recordDate >= sevenDaysAgo;
    } else if (dateRange === "last30") {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      dateMatch = recordDate >= thirtyDaysAgo;
    } else if (dateRange === "last90") {
      const ninetyDaysAgo = new Date();
      ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);
      dateMatch = recordDate >= ninetyDaysAgo;
    } else if (dateRange === "custom") {
      dateMatch = recordDate >= customRange.start && recordDate <= customRange.end;
    }
    
    return typeMatch && dateMatch;
  });
  
  const volumeDiscounts = filteredData.filter(r => r.discountType.toLowerCase() === "volume");
  const bogoDiscounts = filteredData.filter(r => r.discountType.toLowerCase() === "bogo");
  
  // Chart data
  const chartData = filteredData.reduce((acc, cur) => {
    const date = new Date(cur.appliedAt).toLocaleDateString();
    let existing = acc.find(item => item.date === date);
    
    if (!existing) {
      existing = { date, volume: 0, bogo: 0, total: 0 };
      acc.push(existing);
    }
    
    if (cur.discountType.toLowerCase() === "volume") {
      existing.volume += cur.discountAmount;
    } else if (cur.discountType.toLowerCase() === "bogo") {
      existing.bogo += cur.discountAmount;
    }
    existing.total = existing.volume + existing.bogo;
    
    return acc;
  }, []).sort((a, b) => new Date(a.date) - new Date(b.date));

  // Time of day data
  const timeOfDayData = filteredData.reduce((acc, cur) => {
    const hour = new Date(cur.appliedAt).getHours();
    const existing = acc.find((d) => d.hour === hour);
    if (existing) existing.count++;
    else acc.push({ hour, count: 1 });
    return acc;
  }, []).sort((a, b) => a.hour - b.hour);

  const deviceStats = filteredData.reduce((acc, cur) => {
    acc[cur.deviceType] = (acc[cur.deviceType] || 0) + 1;
    return acc;
  }, {});

  const deviceChartData = Object.entries(deviceStats).map(([type, value]) => ({
    name: type.charAt(0).toUpperCase() + type.slice(1),
    value,
  }));
  
  // Calculations
  const average = (arr) => arr.length === 0 ? 0 : arr.reduce((a, b) => a + b, 0) / arr.length;
  
  const totalOrderValue = {
    volume: volumeDiscounts.reduce((sum, item) => sum + (item.cartValue || 0), 0),
    bogo: bogoDiscounts.reduce((sum, item) => sum + (item.cartValue || 0), 0),
  };
  
  const avgOrderValue = {
    volume: average(volumeDiscounts.map(r => r.cartValue || 0)),
    bogo: average(bogoDiscounts.map(r => r.cartValue || 0)),
  };

  const avgCartSize = {
    volume: average(volumeDiscounts.map(r => r.cartSize || 0)),
    bogo: average(bogoDiscounts.map(r => r.cartSize || 0)),
  };

  const conversionRate = {
    volume: average(volumeDiscounts.map(r => r.conversionRate || 0)),
    bogo: average(bogoDiscounts.map(r => r.conversionRate || 0)),
  };

  // Product data for lists
  const mostDiscountedProducts = filteredData.reduce((acc, cur) => {
    cur.productIds.split(",").forEach((id) => {
      acc[id] = (acc[id] || 0) + 1;
    });
    return acc;
  }, {});

  const mostPurchasedProducts = filteredData.reduce((acc, cur) => {
    cur.purchasedProductIds?.split(",").forEach((id) => {
      acc[id] = (acc[id] || 0) + 1;
    });
    return acc;
  }, {});

  const topDiscountedProducts = Object.entries(mostDiscountedProducts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([id, count]) => ({ id, count }));

  const topPurchasedProducts = Object.entries(mostPurchasedProducts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([id, count]) => ({ id, count }));

  // Find top performing discount
  const allDiscounts = [...volumeDiscounts, ...bogoDiscounts];
  const topDiscount = allDiscounts.length > 0 ? 
    allDiscounts.reduce((top, current) => 
      (current.discountAmount > top.discountAmount) ? current : top
    ) : null;
  
  const topDiscountCount = allDiscounts.filter(
    d => d.discountId === topDiscount?.discountId
  ).length;
  
  // Error processing
  const processedErrorLogs = errorLogsData.reduce((acc, { date, error, count }) => {
    const existingDate = acc.find(item => item.date === date);
    if (existingDate) {
      existingDate[error] = count;
    } else {
      const newEntry = { date };
      newEntry[error] = count;
      acc.push(newEntry);
    }
    return acc;
  }, []);

  const errorTypeCounts = errorLogsData.reduce((acc, { error, count }) => {
    acc[error] = (acc[error] || 0) + count;
    return acc;
  }, {});

  const topErrors = Object.entries(errorTypeCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([error, count]) => ({ error, count }));

  // Custom Tooltip
  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      return (
        <div style={{
          backgroundColor: 'white',
          padding: '12px 16px',
          border: '1px solid #e5e7eb',
          borderRadius: '8px',
          boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
        }}>
          <Text variant="bodyMd" fontWeight="medium">{label}</Text>
          {payload.map((entry, index) => (
            <div key={index} style={{ color: entry.color, marginTop: '4px' }}>
              <Text variant="bodySm">{entry.name}: ${entry.value?.toFixed(2) || entry.value}</Text>
            </div>
          ))}
        </div>
      );
    }
    return null;
  };

  // Metric Card Component
  const MetricCard = ({ title, value, subtitle, trend, color = COLORS.primary }) => (
    <Card padding="500">
      <BlockStack gap="300">
        <Text variant="bodyMd" color="subdued">{title}</Text>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
          <Text variant="heading2xl" style={{ color }}>{value}</Text>
          {trend && (
            <Badge tone={trend > 0 ? "success" : "critical"}>
              {trend > 0 ? '+' : ''}{trend}%
            </Badge>
          )}
        </div>
        {subtitle && <Text variant="bodySm" color="subdued">{subtitle}</Text>}
      </BlockStack>
    </Card>
  );

  if (analytics.length === 0) {
    return (
      <Page title="Analytics">
        <Card padding="800">
          <BlockStack gap="400" align="center">
            <Text variant="headingLg" color="subdued">No analytics data available</Text>
            <Text variant="bodyMd" color="subdued">Analytics will appear here once you have discount activity.</Text>
          </BlockStack>
        </Card>
      </Page>
    );
  }

  return (
    <Page title="Analytics" fullWidth>
      <BlockStack gap="600">
        {/* Header with Filters */}
        <Card padding="500">
          <BlockStack gap="400">
            <Text variant="headingLg">Discount Performance Analytics</Text>
            <Grid>
              <Grid.Cell columnSpan={{ xs: 6, sm: 3, md: 3, lg: 3, xl: 3 }}>
                <Select
                  label="Discount Type"
                  options={[
                    { label: "All Discounts", value: "all" },
                    { label: "Volume Discounts", value: "volume" },
                    { label: "BOGO Discounts", value: "bogo" }
                  ]}
                  value={discountType}
                  onChange={handleDiscountTypeChange}
                />
              </Grid.Cell>
              <Grid.Cell columnSpan={{ xs: 6, sm: 3, md: 3, lg: 3, xl: 3 }}>
                <Popover
                  active={datePickerActive}
                  activator={
                    <div>
                      <Select
                        label="Date Range"
                        options={[
                          { label: "Last 7 Days", value: "last7" },
                          { label: "Last 30 Days", value: "last30" },
                          { label: "Last 90 Days", value: "last90" },
                          { label: "Custom Range", value: "custom" }
                        ]}
                        value={dateRange}
                        onChange={handleDateRangeChange}
                      />
                    </div>
                  }
                  onClose={toggleDatePicker}
                >
                  <div style={{ padding: "16px" }}>
                    <DatePicker
                      month={customRange.start.getMonth()}
                      year={customRange.start.getFullYear()}
                      onChange={handleDatePickerChange}
                      selected={customRange}
                      allowRange
                    />
                    <div style={{ marginTop: "16px", textAlign: "right" }}>
                      <Button onClick={applyCustomDate} variant="primary">
                        Apply
                      </Button>
                    </div>
                  </div>
                </Popover>
              </Grid.Cell>
            </Grid>
          </BlockStack>
        </Card>

        {/* Key Metrics */}
        <Grid>
          <Grid.Cell columnSpan={{ xs: 12, sm: 6, md: 3, lg: 3, xl: 3 }}>
            <MetricCard
              title="Total Revenue"
              value={`$${(totalOrderValue.volume + totalOrderValue.bogo).toFixed(0)}`}
              subtitle="From discount applications"
              trend={12.5}
              color={COLORS.success}
            />
          </Grid.Cell>
          <Grid.Cell columnSpan={{ xs: 12, sm: 6, md: 3, lg: 3, xl: 3 }}>
            <MetricCard
              title="Avg Order Value"
              value={`$${((avgOrderValue.volume + avgOrderValue.bogo) / 2).toFixed(0)}`}
              subtitle="Across all discount types"
              trend={8.2}
              color={COLORS.primary}
            />
          </Grid.Cell>
          <Grid.Cell columnSpan={{ xs: 12, sm: 6, md: 3, lg: 3, xl: 3 }}>
            <MetricCard
              title="Conversion Rate"
              value={`${((conversionRate.volume + conversionRate.bogo) / 2).toFixed(1)}%`}
              subtitle="Average across campaigns"
              trend={-2.1}
              color={COLORS.warning}
            />
          </Grid.Cell>
          <Grid.Cell columnSpan={{ xs: 12, sm: 6, md: 3, lg: 3, xl: 3 }}>
            <MetricCard
              title="Active Discounts"
              value="12"
              subtitle="Currently running"
              color={COLORS.accent}
            />
          </Grid.Cell>
        </Grid>

        {/* Main Performance Chart */}
        <Card padding="500">
          <BlockStack gap="400">
            <InlineStack align="space-between">
              <Text variant="headingMd">Performance Over Time</Text>
              <Badge tone="info">Last 30 days</Badge>
            </InlineStack>
            <div style={{ height: "350px", width: "100%" }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
                  <defs>
                    <linearGradient id="volumeGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={COLORS.primary} stopOpacity={0.3}/>
                      <stop offset="95%" stopColor={COLORS.primary} stopOpacity={0.0}/>
                    </linearGradient>
                    <linearGradient id="bogoGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={COLORS.secondary} stopOpacity={0.3}/>
                      <stop offset="95%" stopColor={COLORS.secondary} stopOpacity={0.0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="date" stroke="#64748b" fontSize={12} />
                  <YAxis stroke="#64748b" fontSize={12} />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="volume"
                    stackId="1"
                    stroke={COLORS.primary}
                    fill="url(#volumeGradient)"
                    strokeWidth={2}
                    name="Volume Discounts"
                  />
                  <Area
                    type="monotone"
                    dataKey="bogo"
                    stackId="1"
                    stroke={COLORS.secondary}
                    fill="url(#bogoGradient)"
                    strokeWidth={2}
                    name="BOGO Discounts"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </BlockStack>
        </Card>

        {/* Secondary Metrics - Including missing metrics */}
        <Grid>
          {/* Comprehensive Breakdown */}
          <Grid.Cell columnSpan={{ xs: 12, sm: 12, md: 4, lg: 4, xl: 4 }}>
            <Card padding="500">
              <BlockStack gap="400">
                <Text variant="headingMd">Discount Type Breakdown</Text>
                <Grid>
                  <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 12, lg: 12, xl: 12 }}>
                    <BlockStack gap="200">
                      <Text variant="bodyMd" color="subdued">Volume Discounts</Text>
                      <Text variant="headingLg" style={{ color: COLORS.primary }}>
                        ${avgOrderValue.volume.toFixed(0)}
                      </Text>
                      <Text variant="bodySm" color="subdued">Average order value</Text>
                    </BlockStack>
                  </Grid.Cell>
                  <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 12, lg: 12, xl: 12 }}>
                    <BlockStack gap="200">
                      <Text variant="bodyMd" color="subdued">BOGO Discounts</Text>
                      <Text variant="headingLg" style={{ color: COLORS.secondary }}>
                        ${avgOrderValue.bogo.toFixed(0)}
                      </Text>
                      <Text variant="bodySm" color="subdued">Average order value</Text>
                    </BlockStack>
                  </Grid.Cell>
                </Grid>
                <Divider />
                <Grid>
                  <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 12, lg: 12, xl: 12 }}>
                    <Text variant="bodySm" color="subdued">Conversion Rate</Text>
                    <Text variant="headingMd">{conversionRate.volume.toFixed(1)}%</Text>
                  </Grid.Cell>
                  <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 12, lg: 12, xl: 12 }}>
                    <Text variant="bodySm" color="subdued">Conversion Rate</Text>
                    <Text variant="headingMd">{conversionRate.bogo.toFixed(1)}%</Text>
                  </Grid.Cell>
                </Grid>
              </BlockStack>
            </Card>
          </Grid.Cell>

          {/* Time of Day Performance */}
          <Grid.Cell columnSpan={{ xs: 12, sm: 12, md: 8, lg: 8, xl: 8 }}>
            <Card padding="500">
              <BlockStack gap="400">
                <Text variant="headingMd">Time-of-Day Performance</Text>
                <div style={{ height: "300px", width: "100%" }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={timeOfDayData} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="hour" stroke="#64748b" fontSize={12} />
                      <YAxis stroke="#64748b" fontSize={12} />
                      <Tooltip content={<CustomTooltip />} />
                      <Legend />
                      <Bar name="Discount Applications" dataKey="count" fill={COLORS.accent} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </BlockStack>
            </Card>
          </Grid.Cell>
        </Grid>

        {/* Additional Metrics Row */}
        <Grid>
          {/* Top Performing Discount */}
          <Grid.Cell columnSpan={{ xs: 12, sm: 12, md: 4, lg: 4, xl: 4 }}>
            <Card padding="500">
              <BlockStack gap="400">
                <Text variant="headingMd">Top Performing Discount</Text>
                {topDiscount ? (
                  <BlockStack gap="300">
                    <Text variant="headingLg">{topDiscount.discountId}</Text>
                    <InlineStack gap="400" align="space-between">
                      <div>
                        <Text variant="bodyMd" color="subdued">Total Usage</Text>
                        <Text variant="headingMd">{topDiscountCount}</Text>
                      </div>
                      <div>
                        <Text variant="bodyMd" color="subdued">Total Value</Text>
                        <Text variant="headingMd">${topDiscount.discountAmount.toFixed(2)}</Text>
                      </div>
                    </InlineStack>
                    <Badge tone="info">{topDiscount.discountType}</Badge>
                  </BlockStack>
                ) : (
                  <Text>No discount data available</Text>
                )}
              </BlockStack>
            </Card>
          </Grid.Cell>

          {/* Average Cart Size */}
          <Grid.Cell columnSpan={{ xs: 12, sm: 6, md: 4, lg: 4, xl: 4 }}>
            <Card padding="500">
              <BlockStack gap="400">
                <Text variant="headingMd">Average Cart Size</Text>
                <BlockStack gap="300">
                  <div>
                    <Text variant="bodyMd" color="subdued">Volume Discounts</Text>
                    <Text variant="headingLg" style={{ color: COLORS.primary }}>
                      {avgCartSize.volume.toFixed(1)} items
                    </Text>
                  </div>
                  <div>
                    <Text variant="bodyMd" color="subdued">BOGO Discounts</Text>
                    <Text variant="headingLg" style={{ color: COLORS.secondary }}>
                      {avgCartSize.bogo.toFixed(1)} items
                    </Text>
                  </div>
                </BlockStack>
              </BlockStack>
            </Card>
          </Grid.Cell>

          {/* Location Performance */}
          <Grid.Cell columnSpan={{ xs: 12, sm: 6, md: 4, lg: 4, xl: 4 }}>
            <Card padding="500">
              <BlockStack gap="400">
                <Text variant="headingMd">Location Performance</Text>
                <div style={{ height: "200px", width: "100%" }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={countries}
                        cx="50%"
                        cy="50%"
                        innerRadius={40}
                        outerRadius={80}
                        paddingAngle={2}
                        dataKey="value"
                      >
                        {countries.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip content={<CustomTooltip />} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </BlockStack>
            </Card>
          </Grid.Cell>
        </Grid>

        {/* Product Performance */}
        <Grid>
          <Grid.Cell columnSpan={{ xs: 12, sm: 6, md: 6, lg: 6, xl: 6 }}>
            <Card padding="500">
              <BlockStack gap="400">
                <Text variant="headingMd">Most Discounted Products</Text>
                <BlockStack gap="300">
                  {topDiscountedProducts.map((product, index) => (
                    <div key={index} style={{ 
                      display: 'flex', 
                      justifyContent: 'space-between', 
                      alignItems: 'center',
                      padding: '12px',
                      backgroundColor: '#f8fafc',
                      borderRadius: '6px'
                    }}>
                      <Text variant="bodyMd">Product {product.id}</Text>
                      <Badge>{product.count} uses</Badge>
                    </div>
                  ))}
                </BlockStack>
              </BlockStack>
            </Card>
          </Grid.Cell>

          <Grid.Cell columnSpan={{ xs: 12, sm: 6, md: 6, lg: 6, xl: 6 }}>
            <Card padding="500">
              <BlockStack gap="400">
                <Text variant="headingMd">Most Purchased Products</Text>
                <BlockStack gap="300">
                  {topPurchasedProducts.map((product, index) => (
                    <div key={index} style={{ 
                      display: 'flex', 
                      justifyContent: 'space-between', 
                      alignItems: 'center',
                      padding: '12px',
                      backgroundColor: '#f8fafc',
                      borderRadius: '6px'
                    }}>
                      <Text variant="bodyMd">Product {product.id}</Text>
                      <Badge tone="success">{product.count} purchases</Badge>
                    </div>
                  ))}
                </BlockStack>
              </BlockStack>
            </Card>
          </Grid.Cell>
        </Grid>

        {/* Device Performance - standalone */}
        <Card padding="500">
          <BlockStack gap="400">
            <Text variant="headingMd">Device Performance</Text>
            <div style={{ height: "250px", width: "100%" }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={deviceChartData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={100}
                    paddingAngle={2}
                    dataKey="value"
                  >
                    {deviceChartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomTooltip />} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </BlockStack>
        </Card>

        {/* Error Analytics */}
        <BlockStack gap="500">
          <Text variant="headingLg">Error Analytics</Text>
          
          <Grid>
            <Grid.Cell columnSpan={{ xs: 12, sm: 12, md: 8, lg: 8, xl: 8 }}>
              <Card padding="500">
                <BlockStack gap="400">
                  <Text variant="headingMd">Error Trends</Text>
                  <div style={{ height: "300px", width: "100%" }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={processedErrorLogs} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="date" stroke="#64748b" fontSize={12} />
                        <YAxis stroke="#64748b" fontSize={12} />
                        <Tooltip content={<CustomTooltip />} />
                        <Legend />
                        <Bar dataKey="Invalid customer" name="Invalid Customer" stackId="a" fill={COLORS.danger} />
                        <Bar dataKey="Product not eligible" name="Product Not Eligible" stackId="a" fill={COLORS.warning} />
                        <Bar dataKey="Discount expired" name="Discount Expired" stackId="a" fill={COLORS.neutral} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </BlockStack>
              </Card>
            </Grid.Cell>

            <Grid.Cell columnSpan={{ xs: 12, sm: 12, md: 4, lg: 4, xl: 4 }}>
              <Card padding="500">
                <BlockStack gap="400">
                  <Text variant="headingMd">Top Error Types</Text>
                  <BlockStack gap="300">
                    {topErrors.map((error, index) => (
                      <div key={index} style={{ 
                        display: 'flex', 
                        justifyContent: 'space-between', 
                        alignItems: 'center',
                        padding: '12px',
                        backgroundColor: '#f8fafc',
                        borderRadius: '6px'
                      }}>
                        <Text variant="bodyMd">{error.error}</Text>
                        <Badge tone="critical">{error.count}</Badge>
                      </div>
                    ))}
                  </BlockStack>
                </BlockStack>
              </Card>
            </Grid.Cell>
          </Grid>

          {/* Error Metrics */}
          <Grid>
            <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 3, lg: 3, xl: 3 }}>
              <MetricCard
                title="Overall Error Rate"
                value="7.3%"
                subtitle="Last 30 days"
                trend={-1.2}
                color={COLORS.danger}
              />
            </Grid.Cell>
            <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 3, lg: 3, xl: 3 }}>
              <MetricCard
                title="Mobile Error Rate"
                value="9.1%"
                subtitle="Higher than average"
                trend={2.3}
                color={COLORS.warning}
              />
            </Grid.Cell>
            <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 3, lg: 3, xl: 3 }}>
              <MetricCard
                title="Desktop Error Rate"
                value="5.8%"
                subtitle="Below average"
                trend={-3.1}
                color={COLORS.success}
              />
            </Grid.Cell>
            <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 3, lg: 3, xl: 3 }}>
              <MetricCard
                title="Errors Requiring Support"
                value="22%"
                subtitle="Of total errors"
                color={COLORS.neutral}
              />
            </Grid.Cell>
          </Grid>
        </BlockStack>

        {/* Bottom margin for better spacing */}
        <div style={{ height: "60px" }} />
      </BlockStack>
    </Page>
  );
}