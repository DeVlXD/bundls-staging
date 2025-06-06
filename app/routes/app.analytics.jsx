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
  Box,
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
} from "recharts";
import { useState, useCallback, useEffect } from "react";
import { useLoaderData } from "@remix-run/react";
import { json } from "@remix-run/node";
import prisma from "../db.server";

const COLORS = ["#5c6ac4", "#66d9e8", "#f78da7", "#ffb347", "#47B881", "#9C6ADE", "#E0E4F8"];

export const loader = async () => {
  try {
    const analytics = await prisma.discountAnalytics.findMany({
      orderBy: { appliedAt: "desc" },
      take: 100,
    });

    // This would be in a real application - simulating for example purposes
    const countries = [
      { name: "United States", value: 45 },
      { name: "Canada", value: 25 },
      { name: "United Kingdom", value: 15 },
      { name: "Australia", value: 8 },
      { name: "Germany", value: 7 }
    ];

    return json({ analytics, countries });
  } catch (error) {
    console.error("Error fetching analytics:", error);
    return json({ analytics: [], countries: [] });
  }
};

export default function AnalyticsPage() {
  const { analytics, countries } = useLoaderData();
  
  // Mock error logs data (in a real app, this would come from the API)
  const errorLogsData = [
    { date: '2025-05-01', error: 'Invalid customer', count: 12 },
    { date: '2025-05-02', error: 'Invalid customer', count: 8 },
    { date: '2025-05-03', error: 'Invalid customer', count: 6 },
    { date: '2025-05-04', error: 'Invalid customer', count: 4 },
    { date: '2025-05-05', error: 'Invalid customer', count: 7 },
    { date: '2025-05-01', error: 'Product not eligible', count: 23 },
    { date: '2025-05-02', error: 'Product not eligible', count: 19 },
    { date: '2025-05-03', error: 'Product not eligible', count: 21 },
    { date: '2025-05-04', error: 'Product not eligible', count: 15 },
    { date: '2025-05-05', error: 'Product not eligible', count: 17 },
    { date: '2025-05-01', error: 'Discount expired', count: 5 },
    { date: '2025-05-02', error: 'Discount expired', count: 8 },
    { date: '2025-05-03', error: 'Discount expired', count: 14 },
    { date: '2025-05-04', error: 'Discount expired', count: 6 },
    { date: '2025-05-05', error: 'Discount expired', count: 3 },
    { date: '2025-05-01', error: 'Quota reached', count: 2 },
    { date: '2025-05-02', error: 'Quota reached', count: 7 },
    { date: '2025-05-03', error: 'Quota reached', count: 12 },
    { date: '2025-05-04', error: 'Quota reached', count: 20 },
    { date: '2025-05-05', error: 'Quota reached', count: 16 },
  ];
  
  // Group and transform error logs for the chart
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
  
  // Filter state
  const [discountType, setDiscountType] = useState("all");
  const [dateRange, setDateRange] = useState("last30");
  const [datePickerActive, setDatePickerActive] = useState(false);
  const [customRange, setCustomRange] = useState({
    start: new Date(new Date().setDate(new Date().getDate() - 30)),
    end: new Date(),
  });
  
  const toggleDatePicker = useCallback(
    () => setDatePickerActive((active) => !active),
    []
  );
  
  const handleDiscountTypeChange = useCallback(
    (value) => setDiscountType(value),
    []
  );

  const handleDateRangeChange = useCallback(
    (value) => {
      setDateRange(value);
      if (value === "custom") {
        setDatePickerActive(true);
      }
    },
    []
  );
  
  const handleDatePickerChange = useCallback(
    ({ start, end }) => {
      setCustomRange({ start, end });
    },
    []
  );

  const applyCustomDate = useCallback(() => {
    setDatePickerActive(false);
  }, []);
  
  // Filter data based on selections
  const filteredData = analytics.filter(record => {
    const typeMatch = discountType === "all" || 
                      record.discountType.toLowerCase() === discountType.toLowerCase();
    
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
  
  const volumeDiscounts = filteredData.filter(
    (r) => r.discountType.toLowerCase() === "volume"
  );
  
  const bogoDiscounts = filteredData.filter(
    (r) => r.discountType.toLowerCase() === "bogo"
  );

  // Prepare data for charts
  const chartData = filteredData.reduce((acc, cur) => {
    const date = new Date(cur.appliedAt).toLocaleDateString();
    let existing = acc.find((item) => item.date === date);
    
    if (!existing) {
      existing = { date, volume: 0, bogo: 0 };
      acc.push(existing);
    }
    
    if (cur.discountType.toLowerCase() === "volume") {
      existing.volume += cur.discountAmount;
    } else if (cur.discountType.toLowerCase() === "bogo") {
      existing.bogo += cur.discountAmount;
    }
    
    return acc;
  }, []).sort((a, b) => new Date(a.date) - new Date(b.date));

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
    name: type,
    value,
  }));

  // Calculations
  const average = (arr) =>
    arr.length === 0 ? 0 : arr.reduce((a, b) => a + b, 0) / arr.length;
  
  const totalOrderValue = {
    volume: volumeDiscounts.reduce((sum, item) => sum + (item.cartValue || 0), 0).toFixed(2),
    bogo: bogoDiscounts.reduce((sum, item) => sum + (item.cartValue || 0), 0).toFixed(2),
  };
  
  const avgOrderValue = {
    volume: average(volumeDiscounts.map((r) => r.cartValue || 0)).toFixed(2),
    bogo: average(bogoDiscounts.map((r) => r.cartValue || 0)).toFixed(2),
  };

  const avgCartSize = {
    volume: average(volumeDiscounts.map((r) => r.cartSize || 0)).toFixed(1),
    bogo: average(bogoDiscounts.map((r) => r.cartSize || 0)).toFixed(1),
  };

  const conversionRate = {
    volume: average(volumeDiscounts.map((r) => r.conversionRate || 0)).toFixed(1),
    bogo: average(bogoDiscounts.map((r) => r.conversionRate || 0)).toFixed(1),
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

  // Dashboard styles
  const styles = {
    card: {
      height: "100%",
      display: "flex",
      flexDirection: "column"
    },
    cardHeader: {
      borderBottom: "1px solid #e6e6e6",
      paddingBottom: "16px",
      marginBottom: "16px"
    },
    cardContent: {
      flex: 1,
      display: "flex",
      flexDirection: "column"
    },
    metricValue: {
      fontSize: "28px",
      fontWeight: "700",
      marginBottom: "4px"
    },
    metricLabel: {
      fontSize: "14px",
      color: "#6d7175",
      marginBottom: "16px"
    },
    chartContainer: {
      width: "100%",
      height: "300px",
      marginTop: "16px"
    },
    smallChartContainer: {
      width: "100%",
      height: "220px",
      marginTop: "16px"
    },
    topProducts: {
      marginTop: "16px",
      flex: 1
    },
    productItem: {
      display: "flex",
      justifyContent: "space-between",
      padding: "8px 0",
      borderBottom: "1px solid #e6e6e6"
    },
    flexColumn: {
      display: "flex",
      flexDirection: "column",
      height: "100%"
    },
    // New styles for improved chart spacing
    chartLegend: {
      marginTop: "20px"
    },
    chartWrapper: {
      padding: "10px 0 30px 0" // Add padding above and below chart
    },
    // New styles for error logs
    errorCard: {
      height: "100%",
      display: "flex",
      flexDirection: "column",
      marginTop: "16px"
    },
    errorItem: {
      display: "flex",
      justifyContent: "space-between",
      padding: "8px 0",
      borderBottom: "1px solid #e6e6e6"
    },
    errorCount: {
      fontWeight: "700",
      color: "#de3618"
    }
  };

  if (analytics.length === 0) {
    return (
      <Page title="Discount Analytics">
        <Text variant="bodyMd">
          No analytics data found. Please seed your database.
        </Text>
      </Page>
    );
  }

  // Get top error types
  const errorTypeCounts = errorLogsData.reduce((acc, { error, count }) => {
    acc[error] = (acc[error] || 0) + count;
    return acc;
  }, {});

  const topErrors = Object.entries(errorTypeCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([error, count]) => ({ error, count }));

  // Custom legend renderer for better spacing
  const renderLegend = (props) => {
    const { payload } = props;
    
    return (
      <div style={styles.chartLegend}>
        <ul style={{ 
          display: "flex", 
          justifyContent: "center", 
          listStyle: "none", 
          padding: 0, 
          margin: "24px 0 8px 0"
        }}>
          {payload.map((entry, index) => (
            <li 
              key={`legend-${index}`} 
              style={{ 
                display: "inline-flex", 
                alignItems: "center", 
                marginRight: "24px" 
              }}
            >
              <span style={{ 
                display: "inline-block", 
                width: "12px", 
                height: "12px", 
                backgroundColor: entry.color, 
                marginRight: "8px", 
                borderRadius: "2px"
              }}></span>
              <span>{entry.value}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  };

  return (
    <Page title="Discount Analytics" fullWidth>
      <BlockStack gap="500">
        {/* Top Filter Bar */}
        <Card padding="400">
          <Grid>
            <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 6, lg: 6, xl: 6 }}>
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
            <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 6, lg: 6, xl: 6 }}>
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
                    <Button
                      onClick={applyCustomDate}
                      primary
                    >
                      Apply
                    </Button>
                  </div>
                </div>
              </Popover>
            </Grid.Cell>
          </Grid>
        </Card>

        {/* Main Chart - Full Width */}
        <Card padding="0">
          <div style={{ padding: "20px" }}>
            <div style={styles.cardHeader}>
              <Text variant="headingLg">Discount Performance Over Time</Text>
            </div>
            <div style={styles.chartWrapper}>
              <div style={styles.chartContainer}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={chartData}
                    margin={{ top: 20, right: 30, left: 20, bottom: 40 }} // Increased bottom margin
                  >
                    <CartesianGrid strokeDasharray="3 3" opacity={0.1} />
                    <XAxis 
                      dataKey="date" 
                      padding={{ left: 30, right: 30 }}
                      dy={20} // Push x-axis labels further down
                    />
                    <YAxis />
                    <Tooltip />
                    <Legend 
                      content={renderLegend}
                      verticalAlign="bottom" 
                      height={50} // Increased legend height
                    />
                    <Line
                      type="monotone"
                      dataKey="volume"
                      name="Volume Discounts"
                      stroke="#5c6ac4"
                      strokeWidth={2}
                      dot={{ r: 4 }}
                      activeDot={{ r: 6 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="bogo"
                      name="BOGO Discounts"
                      stroke="#47B881"
                      strokeWidth={2}
                      dot={{ r: 4 }}
                      activeDot={{ r: 6 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </Card>

        {/* Top Metrics Row */}
        <Grid gap="500">
          {/* Top Performing Discount */}
          <Grid.Cell columnSpan={{ xs: 12, sm: 12, md: 4, lg: 4, xl: 4 }}>
            <Card padding="500" style={styles.card}>
              <div style={styles.cardHeader}>
                <Text variant="headingMd">Top Performing Discount</Text>
              </div>
              <div style={styles.cardContent}>
                {topDiscount ? (
                  <BlockStack gap="300">
                    <Text variant="heading2xl">{topDiscount.discountId}</Text>
                    <InlineStack gap="400" align="space-between">
                      <div>
                        <Text variant="bodyMd" color="subdued">Total Usage</Text>
                        <Text variant="headingLg">{topDiscountCount}</Text>
                      </div>
                      <div>
                        <Text variant="bodyMd" color="subdued">Total Value</Text>
                        <Text variant="headingLg">${topDiscount.discountAmount.toFixed(2)}</Text>
                      </div>
                    </InlineStack>
                    <Text variant="bodyMd">
                      Type: <strong>{topDiscount.discountType}</strong>
                    </Text>
                    <Text variant="bodyMd">
                      Shop: {topDiscount.shopId}
                    </Text>
                  </BlockStack>
                ) : (
                  <Text>No discount data available</Text>
                )}
              </div>
            </Card>
          </Grid.Cell>

          {/* Average Order Value */}
          <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
            <Card padding="500" style={styles.card}>
              <div style={styles.cardHeader}>
                <Text variant="headingMd">Average Order Value</Text>
              </div>
              <div style={styles.cardContent}>
                <BlockStack gap="400">
                  <div>
                    <Text variant="bodyMd" color="subdued">Volume Discounts</Text>
                    <div style={styles.metricValue}>${avgOrderValue.volume}</div>
                  </div>
                  <div>
                    <Text variant="bodyMd" color="subdued">BOGO Discounts</Text>
                    <div style={styles.metricValue}>${avgOrderValue.bogo}</div>
                  </div>
                </BlockStack>
              </div>
            </Card>
          </Grid.Cell>

          {/* Average Cart Size */}
          <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
            <Card padding="500" style={styles.card}>
              <div style={styles.cardHeader}>
                <Text variant="headingMd">Average Cart Size</Text>
              </div>
              <div style={styles.cardContent}>
                <BlockStack gap="400">
                  <div>
                    <Text variant="bodyMd" color="subdued">Volume Discounts</Text>
                    <div style={styles.metricValue}>{avgCartSize.volume} items</div>
                  </div>
                  <div>
                    <Text variant="bodyMd" color="subdued">BOGO Discounts</Text>
                    <div style={styles.metricValue}>{avgCartSize.bogo} items</div>
                  </div>
                </BlockStack>
              </div>
            </Card>
          </Grid.Cell>
        </Grid>

        {/* Second Row */}
        <Grid gap="500">
          {/* Time of Day Performance */}
          <Grid.Cell columnSpan={{ xs: 12, sm: 12, md: 6, lg: 6, xl: 6 }}>
            <Card padding="500" style={styles.card}>
              <div style={styles.cardHeader}>
                <Text variant="headingMd">Time-of-day Performance</Text>
              </div>
              <div style={styles.chartWrapper}>
                <div style={styles.chartContainer}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={timeOfDayData}
                      margin={{ top: 20, right: 30, left: 20, bottom: 40 }} // Increased bottom margin
                    >
                      <CartesianGrid strokeDasharray="3 3" opacity={0.1} />
                      <XAxis
                        dataKey="hour"
                        dy={20} // Push x-axis labels further down
                        label={{ 
                          value: 'Hour of Day', 
                          position: 'insideBottom', 
                          offset: -15
                        }}
                      />
                      <YAxis
                        label={{ 
                          value: 'Discount Applications', 
                          angle: -90, 
                          position: 'insideLeft',
                          dx: -10
                        }}
                      />
                      <Tooltip />
                      <Legend 
                        content={renderLegend}
                        verticalAlign="bottom" 
                        height={50} // Increased legend height
                      />
                      <Bar name="Discount Count" dataKey="count" fill="#f78da7" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </Card>
          </Grid.Cell>

          {/* Conversion Rates and Location Performance */}
          <Grid.Cell columnSpan={{ xs: 12, sm: 12, md: 6, lg: 6, xl: 6 }}>
            <BlockStack gap="500">
              {/* Conversion Rates */}
              <Card padding="500" style={styles.card}>
                <div style={styles.cardHeader}>
                  <Text variant="headingMd">Conversion Rates</Text>
                </div>
                <Grid>
                  <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 6, lg: 6, xl: 6 }}>
                    <Text variant="bodyMd" color="subdued">Volume Discounts</Text>
                    <div style={styles.metricValue}>{conversionRate.volume}%</div>
                  </Grid.Cell>
                  <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 6, lg: 6, xl: 6 }}>
                    <Text variant="bodyMd" color="subdued">BOGO Discounts</Text>
                    <div style={styles.metricValue}>{conversionRate.bogo}%</div>
                  </Grid.Cell>
                </Grid>
              </Card>
              
              {/* Location Performance */}
              <Card padding="500" style={styles.card}>
                <div style={styles.cardHeader}>
                  <Text variant="headingMd">Location Performance</Text>
                </div>
                <div style={styles.chartWrapper}>
                  <div style={styles.smallChartContainer}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart margin={{ top: 0, right: 0, bottom: 20, left: 0 }}>
                        <Pie
                          data={countries}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={80} // Reduced slightly to make room for labels
                          paddingAngle={5}
                          dataKey="value"
                          label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                          labelLine={{ strokeWidth: 1, stroke: "#e6e6e6" }}
                        >
                          {countries.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <Legend 
                          verticalAlign="bottom" 
                          height={36}
                          wrapperStyle={{ paddingTop: "20px" }} 
                        />
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </Card>
            </BlockStack>
          </Grid.Cell>
        </Grid>

        {/* Third Row */}
        <Grid gap="500">
          {/* Device Type */}
          <Grid.Cell columnSpan={{ xs: 12, sm: 12, md: 4, lg: 4, xl: 4 }}>
            <Card padding="500" style={styles.card}>
              <div style={styles.cardHeader}>
                <Text variant="headingMd">Device Type Performance</Text>
              </div>
              <div style={styles.chartWrapper}>
                <div style={styles.chartContainer}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart margin={{ top: 5, right: 5, bottom: 30, left: 5 }}>
                      <Pie
                        data={deviceChartData}
                        cx="50%"
                        cy="45%" // Moved up to make room for labels
                        outerRadius={80}
                        dataKey="value"
                        nameKey="name"
                        label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                        labelLine={{ strokeWidth: 1, stroke: "#e6e6e6" }}
                      >
                        {deviceChartData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Legend 
                        verticalAlign="bottom" 
                        height={36}
                        wrapperStyle={{ paddingTop: "30px" }} 
                      />
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </Card>
          </Grid.Cell>

          {/* Most Discounted Products */}
          <Grid.Cell columnSpan={{ xs: 12, sm: 6, md: 4, lg: 4, xl: 4 }}>
            <Card padding="500" style={styles.card}>
              <div style={styles.cardHeader}>
                <Text variant="headingMd">Most Discounted Products</Text>
              </div>
              <div style={styles.topProducts}>
                {topDiscountedProducts.map((product, index) => (
                  <div key={index} style={styles.productItem}>
                    <Text variant="bodyMd">Product {product.id}</Text>
                    <Text variant="bodyMd" fontWeight="bold">{product.count} uses</Text>
                  </div>
                ))}
              </div>
            </Card>
          </Grid.Cell>

          {/* Most Purchased Products */}
          <Grid.Cell columnSpan={{ xs: 12, sm: 6, md: 4, lg: 4, xl: 4 }}>
            <Card padding="500" style={styles.card}>
              <div style={styles.cardHeader}>
                <Text variant="headingMd">Most Purchased Products</Text>
              </div>
              <div style={styles.topProducts}>
                {topPurchasedProducts.map((product, index) => (
                  <div key={index} style={styles.productItem}>
                    <Text variant="bodyMd">Product {product.id}</Text>
                    <Text variant="bodyMd" fontWeight="bold">{product.count} purchases</Text>
                  </div>
                ))}
              </div>
            </Card>
          </Grid.Cell>
        </Grid>
      </BlockStack>

      {/* Discount Error Logs Section */}
      <BlockStack gap="500">
        <div style={{ marginTop: "32px" }}>
          <Text variant="headingLg">Discount Error Logs</Text>
          <Text variant="bodyMd" color="subdued">Track and analyze failures in discount applications</Text>
        </div>
        
        <Grid gap="500">
          {/* Error Trend Graph */}
          <Grid.Cell columnSpan={{ xs: 12, sm: 12, md: 8, lg: 8, xl: 8 }}>
            <Card padding="500" style={styles.card}>
              <div style={styles.cardHeader}>
                <Text variant="headingMd">Error Trends By Type</Text>
              </div>
              <div style={styles.chartWrapper}>
                <div style={styles.chartContainer}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={processedErrorLogs}
                      margin={{ top: 20, right: 30, left: 20, bottom: 40 }}
                      barGap={2}
                      barSize={15}
                    >
                      <CartesianGrid strokeDasharray="3 3" opacity={0.1} />
                      <XAxis 
                        dataKey="date" 
                        dy={15} 
                        tick={{ fontSize: 12 }}
                        tickFormatter={(date) => new Date(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                      />
                      <YAxis 
                        label={{ 
                          value: 'Error Count', 
                          angle: -90, 
                          position: 'insideLeft',
                          dx: -10
                        }}
                      />
                      <Tooltip />
                      <Legend 
                        content={renderLegend}
                        verticalAlign="bottom" 
                        height={50}
                      />
                      <Bar dataKey="Invalid customer" name="Invalid Customer" stackId="a" fill="#5c6ac4" />
                      <Bar dataKey="Product not eligible" name="Product Not Eligible" stackId="a" fill="#f78da7" />
                      <Bar dataKey="Discount expired" name="Discount Expired" stackId="a" fill="#47B881" />
                      <Bar dataKey="Quota reached" name="Quota Reached" stackId="a" fill="#ffb347" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </Card>
          </Grid.Cell>

          {/* Top Error Types */}
          <Grid.Cell columnSpan={{ xs: 12, sm: 12, md: 4, lg: 4, xl: 4 }}>
            <Card padding="500" style={styles.card}>
              <div style={styles.cardHeader}>
                <Text variant="headingMd">Top Error Types</Text>
              </div>
              <div style={styles.cardContent}>
                <BlockStack gap="400">
                  {topErrors.map((error, index) => (
                    <div key={index} style={styles.errorItem}>
                      <Text variant="bodyMd">{error.error}</Text>
                      <Text variant="bodyMd" style={styles.errorCount}>{error.count}</Text>
                    </div>
                  ))}
                </BlockStack>
                <div style={{ marginTop: "24px", padding: "16px", backgroundColor: "#F9FAFB", borderRadius: "4px" }}>
                  <Text variant="headingSm">Error Insights</Text>
                  <Text variant="bodyMd" color="subdued" as="p" style={{ marginTop: "8px" }}>
                    "Product not eligible" accounts for the majority of discount application failures. 
                    Consider reviewing eligibility criteria or improving communication to customers.
                  </Text>
                </div>
              </div>
            </Card>
          </Grid.Cell>

          {/* Additional Error Metrics */}
          <Grid.Cell columnSpan={{ xs: 12, sm: 12, md: 12, lg: 12, xl: 12 }}>
            <Card padding="500">
              <div style={styles.cardHeader}>
                <Text variant="headingMd">Error Rate Metrics</Text>
              </div>
              <Grid>
                <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 3, lg: 3, xl: 3 }}>
                  <div style={{ padding: "16px 0" }}>
                    <Text variant="bodyMd" color="subdued">Overall Error Rate</Text>
                    <div style={styles.metricValue}>7.3%</div>
                  </div>
                </Grid.Cell>
                <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 3, lg: 3, xl: 3 }}>
                  <div style={{ padding: "16px 0" }}>
                    <Text variant="bodyMd" color="subdued">Mobile Error Rate</Text>
                    <div style={styles.metricValue}>9.1%</div>
                  </div>
                </Grid.Cell>
                <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 3, lg: 3, xl: 3 }}>
                  <div style={{ padding: "16px 0" }}>
                    <Text variant="bodyMd" color="subdued">Desktop Error Rate</Text>
                    <div style={styles.metricValue}>5.8%</div>
                  </div>
                </Grid.Cell>
                <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 3, lg: 3, xl: 3 }}>
                  <div style={{ padding: "16px 0" }}>
                    <Text variant="bodyMd" color="subdued">Errors Requiring Support</Text>
                    <div style={styles.metricValue}>22%</div>
                  </div>
                </Grid.Cell>
              </Grid>
            </Card>
          </Grid.Cell>
        </Grid>
      </BlockStack>
    </Page>
  );
}