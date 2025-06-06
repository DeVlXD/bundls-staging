import { json, redirect } from "@remix-run/node";
import { useLoaderData, useSubmit, Form, useNavigation, useActionData } from "@remix-run/react";
import {
  Layout,
  Page,
  Card,
  TextField,
  BlockStack,
  InlineStack,
  Button,
  Toast,
  Spinner,
  Frame,
  ChoiceList,
  Select,
  Checkbox
} from "@shopify/polaris";
import { useEffect, useState } from "react";
import shopify from "../shopify.server";

export const loader = async ({ request, params }) => {
  const { admin } = await shopify.authenticate.admin(request);
  const nodeId = `gid://shopify/DiscountNode/${params.id}`;

  const [discountRes, collectionsRes] = await Promise.all([
    admin.graphql(`
      query GetDiscount($id: ID!) {
        discountNode(id: $id) {
          id
          metafield(namespace: "$app:bogo-discount", key: "function-configuration") {
            value
          }
          discount {
            __typename
            ... on DiscountCodeApp {
              title
              startsAt
              endsAt
              usageLimit
              appliesOncePerCustomer
              codes(first: 1) { nodes { code id } }
              combinesWith {
                orderDiscounts
                productDiscounts
                shippingDiscounts
              }
            }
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
          }
        }
      }
    `, { variables: { id: nodeId } }),

    admin.graphql(`
      query {
        collections(first: 50) {
          nodes { id title }
        }
      }
    `)
  ]);

  const discountJson = await discountRes.json();
  const collectionsJson = await collectionsRes.json();

  const node = discountJson.data.discountNode;
  if (!node) throw new Response("BOGO Discount not found", { status: 404 });

  const discount = node.discount;
  const config = JSON.parse(node.metafield?.value || "{}");

  return json({
    id: node.id,
    type: discount.__typename,
    title: discount.title,
    startsAt: discount.startsAt,
    endsAt: discount.endsAt,
    code: discount.__typename === "DiscountCodeApp" ? discount.codes?.nodes?.[0]?.code : null,
    combinesWith: discount.combinesWith,
    usageLimit: discount.usageLimit ?? "",
    appliesOncePerCustomer: discount.appliesOncePerCustomer ?? false,
    config,
    collections: collectionsJson.data.collections.nodes
  });
};

export const action = async ({ request, params }) => {
  const { admin } = await shopify.authenticate.admin(request);
  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "delete") {
    await admin.graphql(`
      mutation DiscountDelete($id: ID!) {
        discountDelete(id: $id) {
          deletedDiscountId
          userErrors { message }
        }
      }
    `, { variables: { id: `gid://shopify/DiscountNode/${params.id}` } });
    return redirect("/app/bogo-discount");
  }

  // We don't need this server-side cancel handling anymore since we'll use client-side navigation

  const startsAtRaw = formData.get("startsAt");
  const endsAtRaw = formData.get("endsAt");

  const startsAt = startsAtRaw ? new Date(startsAtRaw).toISOString() : new Date().toISOString();
  const endsAt = endsAtRaw ? new Date(endsAtRaw).toISOString() : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

  const updated = {
    id: formData.get("discountId"),
    title: formData.get("title"),
    startsAt,
    endsAt,
  };

  const type = formData.get("discountType");
  if (type === "DiscountCodeApp") {
    updated.usageLimit = formData.get("usageLimit") ? parseInt(formData.get("usageLimit")) : null;
    updated.appliesOncePerCustomer = formData.get("appliesOncePerCustomer") === "on";
  }

  const config = {
    appliesTo: formData.get("appliesTo"),
    collectionId: formData.get("collectionId") || null
  };

  await admin.graphql(`
    mutation SetMetafield($metafields: [MetafieldsSetInput!]!) {
      metafieldsSet(metafields: $metafields) {
        metafields { id }
        userErrors { field message }
      }
    }
  `, {
    variables: {
      metafields: [{
        ownerId: `gid://shopify/DiscountNode/${params.id}`,
        namespace: "$app:bogo-discount",
        key: "function-configuration",
        type: "json",
        value: JSON.stringify(config)
      }]
    }
  });

  const mutation = type === "DiscountCodeApp"
    ? `
      mutation UpdateCodeDiscount($id: ID!, $title: String!, $startsAt: DateTime!, $endsAt: DateTime!, $usageLimit: Int, $appliesOncePerCustomer: Boolean) {
        discountCodeAppUpdate(id: $id, codeAppDiscount: {
          title: $title,
          startsAt: $startsAt,
          endsAt: $endsAt,
          usageLimit: $usageLimit,
          appliesOncePerCustomer: $appliesOncePerCustomer
        }) {
          codeAppDiscount { title }
          userErrors { message }
        }
      }
    `
    : `
      mutation UpdateAutomaticDiscount($id: ID!, $title: String!, $startsAt: DateTime!, $endsAt: DateTime!) {
        discountAutomaticAppUpdate(id: $id, automaticAppDiscount: {
          title: $title,
          startsAt: $startsAt,
          endsAt: $endsAt
        }) {
          automaticAppDiscount { title }
          userErrors { message }
        }
      }
    `;

  await admin.graphql(mutation, { variables: updated });

  return json({ success: true, message: "BOGO Discount updated successfully" });
};

export default function BogoDiscountDetail() {
  const data = useLoaderData();
  const submit = useSubmit();
  const navigation = useNavigation();
  const actionData = useActionData();

  const [title, setTitle] = useState(data.title);
  const [code, setCode] = useState(data.code || "");
  const [startsAt, setStartsAt] = useState(data.startsAt?.slice(0, 16));
  const [endsAt, setEndsAt] = useState(data.endsAt?.slice(0, 16));
  const [appliesTo, setAppliesTo] = useState(data.config.appliesTo || "all");
  const [collectionId, setCollectionId] = useState(data.config.collectionId || "");
  const [usageLimit, setUsageLimit] = useState(data.usageLimit);
  const [appliesOncePerCustomer, setAppliesOncePerCustomer] = useState(data.appliesOncePerCustomer);
  const [combinesWith, setCombinesWith] = useState(data.combinesWith);
  const [toast, setToast] = useState(false);

  const returnToDiscounts = () => open("shopify://admin/discounts", "_top");

  useEffect(() => {
    if (actionData?.success) {
      setTimeout(() => setToast(true), 100);
    }
  }, [actionData]);

  useEffect(() => {
    if (toast) {
      const timeout = setTimeout(() => {
        open("shopify://admin/discounts", "_top");
      }, 3500);

      return () => clearTimeout(timeout);
    }
  }, [toast]);

  return (
    <Frame>
      {toast && <Toast content="Changes saved!" onDismiss={() => setToast(false)} duration={3000} />}
      <Page title="Edit BOGO Discount">
        <Form method="post">
          <input type="hidden" name="discountId" value={data.id} />
          <input type="hidden" name="discountType" value={data.type} />

          <Layout>
            <Layout.Section>
              <Card title="Discount Info" sectioned>
                <BlockStack gap="300">
                  <TextField label="Title" name="title" value={title} onChange={setTitle} />
                  {data.type === "DiscountCodeApp" && (
                    <>
                      <TextField label="Code" name="code" value={code} onChange={setCode} />
                      <TextField
                        label="Maximum Discount Uses"
                        name="usageLimit"
                        type="number"
                        value={usageLimit}
                        onChange={setUsageLimit}
                      />
                      <Checkbox
                        label="Applies Once Per Customer"
                        name="appliesOncePerCustomer"
                        checked={appliesOncePerCustomer}
                        onChange={setAppliesOncePerCustomer}
                      />
                    </>
                  )}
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
              <Card title="Configuration" sectioned>
                <BlockStack gap="300">
                  <ChoiceList
                    title="Applies to"
                    choices={[
                      { label: "All products", value: "all" },
                      { label: "Specific collection", value: "collection" },
                    ]}
                    selected={[appliesTo]}
                    onChange={(selected) => setAppliesTo(selected[0])}
                  />
                  {appliesTo === "collection" && (
                    <Select
                      label="Select a Collection"
                      name="collectionId"
                      options={data.collections.map((col) => ({ label: col.title, value: col.id }))}
                      value={collectionId}
                      onChange={setCollectionId}
                    />
                  )}
                  <input type="hidden" name="appliesTo" value={appliesTo} />
                </BlockStack>
              </Card>
            </Layout.Section>

            <Layout.Section>
              <InlineStack gap="300">
                <Button submit variant="primary" disabled={navigation.state === "submitting"}>
                  {navigation.state === "submitting" ? (
                    <Spinner accessibilityLabel="Saving" size="small" />
                  ) : (
                    "Save Changes"
                  )}
                </Button>
                <Button
                  onClick={returnToDiscounts}
                >
                  Cancel
                </Button>
              </InlineStack>
            </Layout.Section>
          </Layout>
        </Form>
      </Page>
    </Frame>
  );
}