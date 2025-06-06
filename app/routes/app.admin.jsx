import { Card, Page, TextField, Button } from "@shopify/polaris";
import { useState } from "react";

export default function AdminSettings() {
  const [discount, setDiscount] = useState("");
  const [threshold, setThreshold] = useState("");

  return (
    <Page title="Upsell Settings">
      <Card sectioned>
        <TextField label="Bundle Discount (%)" value={discount} onChange={setDiscount} />
        <TextField label="Free Gift Threshold ($)" value={threshold} onChange={setThreshold} />
        <Button primary onClick={() => alert("Settings Saved!")}>Save</Button>
      </Card>
    </Page>
  );
}
