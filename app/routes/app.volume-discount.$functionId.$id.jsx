import { json } from "@remix-run/node";
import { useLoaderData, useSubmit, Form, useActionData } from "@remix-run/react";
import { useNavigation } from "@remix-run/react";

import {
  Layout,
  Page,
  Text,
  Card,
  BlockStack,
  TextField,
  InlineStack,
  InlineError,
  Divider,
  Button,
  Toast,
  Spinner,
  Frame
} from "@shopify/polaris";
import { useState, useEffect } from "react";

import shopify from "../shopify.server";

export const loader = async ({ params, request }) => {
  const { admin } = await shopify.authenticate.admin(request);
  const discountNodeId = `gid://shopify/DiscountNode/${params.id}`;

  const query = `
    query GetDiscount($id: ID!) {
      discountNode(id: $id) {
        id
        metafield(namespace: "$app:volume-discount", key: "function-configuration") {
          value
        }
        discount {
          __typename
          ... on DiscountAutomaticApp {
            title
            startsAt
            endsAt
            combinesWith {
              orderDiscounts
              productDiscounts
              shippingDiscounts
            }
          }
          ... on DiscountCodeApp {
            title
            startsAt
            endsAt
            combinesWith {
              orderDiscounts
              productDiscounts
              shippingDiscounts
            }
            codes(first: 1) {
              nodes {
                code
                id
              }
            }
          }
        }
      }
    }
  `;

  const response = await admin.graphql(query, {
    variables: { id: discountNodeId },
  });

  const jsonData = await response.json();
  const node = jsonData?.data?.discountNode;

  if (!node) throw new Response("Discount not found", { status: 404 });

  let config = {};
  try {
    config = JSON.parse(node.metafield?.value || "{}");
  } catch (err) {
    console.error("Failed to parse metafield config", err);
  }

  const discount = node.discount;

  const discountData = {
    id: node.id,
    type: discount.__typename,
    title: discount.title,
    quantity: config.quantity ?? "1",
    percentage: config.percentage ?? "10",
    appliesOncePerCustomer: true,
    usageLimit: 100,
    startsAt: discount.startsAt ?? "",
    endsAt: discount.endsAt ?? "",
    code:
      discount.__typename === "DiscountCodeApp"
        ? discount.codes?.nodes?.[0]?.code || ""
        : null,
    combinesWith: discount.combinesWith,
  };

  return json({ discount: discountData });
};

export const action = async ({ request, params }) => {
  const formData = await request.formData();
  const data = Object.fromEntries(formData.entries());

  const startsAt = data.startsAt ? new Date(data.startsAt).toISOString() : new Date().toISOString();
  const endsAt = data.endsAt ? new Date(data.endsAt).toISOString() : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

  const { admin } = await shopify.authenticate.admin(request);
  const discountNodeId = `gid://shopify/DiscountNode/${params.id}`;

  const config = {
    quantity: Number(data.quantity),
    percentage: Number(data.percentage),
  };

  try {
    // Update config metafield
    const metafieldResponse = await admin.graphql(
      `
      mutation MetafieldsSet($metafields: [MetafieldsSetInput!]!) {
        metafieldsSet(metafields: $metafields) {
          metafields {
            id
          }
          userErrors {
            field
            message
          }
        }
      }
      `,
      {
        variables: {
          metafields: [
            {
              ownerId: discountNodeId,
              namespace: "$app:volume-discount",
              key: "function-configuration",
              type: "json",
              value: JSON.stringify(config),
            },
          ],
        },
      }
    );

    const metafieldJson = await metafieldResponse.json();
    if (metafieldJson.data?.metafieldsSet?.userErrors?.length > 0) {
      throw new Error(metafieldJson.data.metafieldsSet.userErrors[0].message);
    }

    const discountId = data.discountId;
    const type = data.discountType;

    const updateMutation = type === "DiscountAutomaticApp"
      ? `
        mutation UpdateAutomaticDiscount($id: ID!, $title: String!, $startsAt: DateTime!, $endsAt: DateTime!) {
          discountAutomaticAppUpdate(id: $id, automaticAppDiscount: {
            title: $title,
            startsAt: $startsAt,
            endsAt: $endsAt
          }) {
            automaticAppDiscount {
              title
            }
            userErrors {
              field
              message
            }
          }
        }
      `
      : `
        mutation UpdateCodeDiscount($id: ID!, $title: String!, $startsAt: DateTime!, $endsAt: DateTime!) {
          discountCodeAppUpdate(id: $id, codeAppDiscount: {
            title: $title,
            startsAt: $startsAt,
            endsAt: $endsAt
          }) {
            codeAppDiscount {
              title
            }
            userErrors {
              field
              message
            }
          }
        }
      `;

    const discountResponse = await admin.graphql(updateMutation, {
      variables: {
        id: discountId,
        title: data.title,
        startsAt,
        endsAt,
      },
    });

    const discountJson = await discountResponse.json();
    const key = type === "DiscountAutomaticApp" ? "discountAutomaticAppUpdate" : "discountCodeAppUpdate";
    if (discountJson.data?.[key]?.userErrors?.length > 0) {
      throw new Error(discountJson.data[key].userErrors[0].message);
    }

    if (type === "DiscountCodeApp" && data.code) {
      const codeResponse = await admin.graphql(
        `
        mutation DiscountCodeUpdate($discountId: ID!, $code: String!) {
          discountCodeUpdate(codeDiscountId: $discountId, code: $code) {
            codeDiscountNode {
              id
            }
            userErrors {
              field
              message
            }
          }
        }
        `,
        {
          variables: {
            discountId: discountId,
            code: data.code,
          },
        }
      );

      const codeJson = await codeResponse.json();
      if (codeJson.data?.discountCodeUpdate?.userErrors?.length > 0) {
        throw new Error(codeJson.data.discountCodeUpdate.userErrors[0].message);
      }
    }

    // Return the updated discount data without redirecting
    return json({
      success: true,
      message: "Discount successfully updated"
    });

  } catch (error) {
    console.error("Error updating discount:", error);

    return json(
      {
        errors: error.message || "Failed to update discount",
        success: false
      },
      { status: 500 }
    );
  }
};

export default function VolumeDiscountEditor() {
  const { discount } = useLoaderData();
  const actionData = useActionData();
  const submit = useSubmit();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";
  const [activeToast, setActiveToast] = useState(false);

  // Add returnToDiscounts function that uses the Shopify admin URL scheme
  const returnToDiscounts = () => open("shopify://admin/discounts", "_top");

  useEffect(() => {
    if (actionData?.success && actionData?.message) {
      setTimeout(() => setActiveToast(true), 150);
    }
  }, [actionData]);

  useEffect(() => {
    if (activeToast) {
      const timeout = setTimeout(() => {
        open("shopify://admin/discounts", "_top");
      }, 3500);
  
      return () => clearTimeout(timeout);
    }
  }, [activeToast]);

  const [title, setTitle] = useState(discount.title);
  const [appliesOncePerCustomer, setAppliesOncePerCustomer] = useState(
    discount.appliesOncePerCustomer ? "Yes" : "No"
  );
  const [usageLimit, setUsageLimit] = useState(String(discount.usageLimit));
  const [quantity, setQuantity] = useState(String(discount.quantity));
  const [percentage, setPercentage] = useState(String(discount.percentage));
  const [code, setCode] = useState(discount.code ?? "");
  const [startsAt, setStartsAt] = useState(discount.startsAt?.slice(0, 16));
  const [endsAt, setEndsAt] = useState(discount.endsAt?.slice(0, 16));
  const [errors, setErrors] = useState({});

  const validate = () => {
    const errs = {};
    if (!title) errs.title = "Title is required";
    if (Number(quantity) <= 0) errs.quantity = "Quantity must be greater than 0";
    if (Number(percentage) <= 0 || Number(percentage) > 100)
      errs.percentage = "Percentage must be between 1 and 100";
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  return (
    <Frame>
      {activeToast && (
        <Toast content={actionData?.message} onDismiss={() => setActiveToast(false)} duration={3000} />
      )}
      
      <Page
        title="Edit Discount"
        backAction={{
          content: "Discounts",
          url: `/app/volume-discount/${discount.id.split('/').at(-2)}`
        }}
      >
        <Form
          method="post"
          onSubmit={(e) => {
            if (!validate()) {
              e.preventDefault();
            }
          }}
        >
          <input type="hidden" name="discountId" value={discount.id} />
          <input type="hidden" name="discountType" value={discount.type} />

          <Layout>
            <Layout.Section>
              <Card title="Discount Info" sectioned>
                <BlockStack gap="300">
                  <TextField label="Title" name="title" value={title} onChange={setTitle} error={errors.title} />
                  <TextField
                    label="Applies Once Per Customer"
                    name="appliesOncePerCustomer"
                    value={appliesOncePerCustomer}
                    onChange={setAppliesOncePerCustomer}
                  />
                  <TextField
                    label="Usage Limit"
                    name="usageLimit"
                    type="number"
                    value={usageLimit}
                    onChange={setUsageLimit}
                  />
                </BlockStack>
              </Card>
            </Layout.Section>

            <Layout.Section>
              <Card title="Volume Configuration" sectioned>
                <BlockStack gap="300">
                  <TextField
                    label="Minimum Quantity"
                    name="quantity"
                    type="number"
                    value={quantity}
                    onChange={setQuantity}
                    error={errors.quantity}
                  />
                  <TextField
                    label="Discount Percentage"
                    name="percentage"
                    type="number"
                    value={percentage}
                    onChange={setPercentage}
                    error={errors.percentage}
                  />
                  <TextField label="Discount Code" name="code" value={code} onChange={setCode} />
                </BlockStack>
              </Card>
            </Layout.Section>

            <Layout.Section>
              <Card title="Combinations & Active Dates" sectioned>
                <BlockStack gap="300">
                  <Text>Combines With:</Text>
                  <ul>
                    {discount.combinesWith.orderDiscounts && <li>Order Discounts</li>}
                    {discount.combinesWith.productDiscounts && <li>Product Discounts</li>}
                    {discount.combinesWith.shippingDiscounts && <li>Shipping Discounts</li>}
                  </ul>
                  <Divider />
                  <TextField
                    label="Start Date"
                    name="startsAt"
                    type="datetime-local"
                    value={startsAt}
                    onChange={setStartsAt}
                  />
                  <TextField
                    label="End Date"
                    name="endsAt"
                    type="datetime-local"
                    value={endsAt}
                    onChange={setEndsAt}
                  />
                </BlockStack>
              </Card>
            </Layout.Section>

            <Layout.Section>
              <div style={{ marginBottom: "32px" }}>
                <InlineStack gap="300">
                  <Button submit variant="primary" disabled={isSubmitting}>
                    {isSubmitting ? <Spinner accessibilityLabel="Saving discount" size="small" /> : "Save Discount"}
                  </Button>
                  <Button onClick={returnToDiscounts}>
                    Cancel
                  </Button>
                </InlineStack>
              </div>
            </Layout.Section>
          </Layout>
        </Form>
      </Page>
    </Frame>
  );
}