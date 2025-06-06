import { useEffect, useMemo, useState, useCallback } from "react";
import { json } from "@remix-run/node";
import { useForm, useField } from "@shopify/react-form";
import { CurrencyCode } from "@shopify/react-i18n";

import { getActivePlan } from "../utils/getPlan";
import { PLAN_LIMITS } from "../utils/planLimits";
import { getActiveAppDiscountCount } from "../utils/getActiveDiscountCount";

import {
  Form,
  useActionData,
  useNavigation,
  useSubmit,
  useLoaderData,
} from "@remix-run/react";
import {
  ActiveDatesCard,
  CombinationCard,
  DiscountClass,
  DiscountMethod,
  MethodCard,
  DiscountStatus,
  RequirementType,
  SummaryCard,
  UsageLimitsCard,
} from "@shopify/discount-app-components";
import {
  Banner,
  Card,
  Text,
  Layout,
  Page,
  PageActions,
  Select,
  BlockStack,
  Box,
  ChoiceList,
  Frame,
  Toast,
  Modal,
} from "@shopify/polaris";
import { useAppBridge } from "@shopify/app-bridge-react";
import { Redirect } from "@shopify/app-bridge/actions";


import shopify from "../shopify.server";

// 👉 FETCH COLLECTIONS
export const loader = async ({ request }) => {
  const { admin } = await shopify.authenticate.admin(request);
  const response = await admin.graphql(`
    {
      collections(first: 50) {
        nodes {
          id
          title
        }
      }
    }
  `);

  const res = await response.json();
  const collections = res.data.collections.nodes || [];
  return json({ collections });
};

export const action = async ({ params, request }) => {

  const { functionId } = params;
  const { admin } = await shopify.authenticate.admin(request);
  const formData = await request.formData();

  const plan = await getActivePlan(request);
  const { maxActiveCampaigns } = PLAN_LIMITS[plan] || { maxActiveCampaigns: 3 };

  const activeCount = await getActiveAppDiscountCount(admin);

  const maxProducts = PLAN_LIMITS[plan]?.maxProducts || 30;

  if (activeCount >= maxActiveCampaigns) {
    return json(
      {
        errors: [
          {
            message: `Limit reached: Only ${maxActiveCampaigns} active discounts allowed on the ${plan} plan.`,
            field: ["discount"],
          },
        ],
      },
      { status: 403 }
    );
  }

  const {
    title,
    method,
    code,
    combinesWith,
    usageLimit,
    appliesOncePerCustomer,
    startsAt,
    endsAt,
    configuration,
  } = JSON.parse(formData.get("discount"));

  const baseDiscount = {
    functionId,
    title,
    combinesWith,
    startsAt: new Date(startsAt).toISOString(),
    endsAt: endsAt ? new Date(endsAt).toISOString() : null,
  };

  const metafields = [
    {
      namespace: "$app:bogo-discount",
      key: "function-configuration",
      type: "json",
      value: JSON.stringify({
        appliesTo: configuration.appliesTo,
        collectionId: configuration.collectionId,
        variantIds: configuration.variantIds ?? [],
      }),
    },
  ];

  if (configuration.appliesTo === "collection") {
    const query = await admin.graphql(
      `
        query getVariants($id: ID!) {
          collection(id: $id) {
            products(first: 50) {
              nodes {
                id
                variants(first: 50) {
                  nodes {
                    id
                  }
                }
              }
            }
          }
        }
      `,
      {
        variables: { id: configuration.collectionId },
      }
    );

    const res = await query.json();
    const products = res?.data?.collection?.products?.nodes || [];

    if (products.length > maxProducts) {
      return json({
        errors: [
          {
            message: `Limit reached: You can only apply discounts to up to ${maxProducts} products on the ${plan} plan.`,
            field: ["discount"],
          },
        ],
      }, { status: 403 });
    }

    const variantIds = products.flatMap((p) => p.variants.nodes.map((v) => v.id));
    const productIds = products.map((p) => p.id);

    configuration.variantIds = variantIds;

    // 👇 Store for Function
    metafields[0].value = JSON.stringify({
      appliesTo: configuration.appliesTo,
      collectionId: configuration.collectionId,
      variantIds: configuration.variantIds,
    });

    const metafieldsToSave = productIds.map((productId) => ({
      ownerId: productId,
      namespace: "$app:bogo-discount",
      key: "public-config",
      type: "json",
      value: JSON.stringify({
        appliesTo: "collection",
        variantIds,
      }),
    }));

    // Also save a metafield with the function configuration to each product
    // This will help us verify collection membership in the liquid template
    const functionConfigMetafields = productIds.map((productId) => ({
      ownerId: productId,
      namespace: "$app:bogo-discount",
      key: "function-configuration",
      type: "json",
      value: JSON.stringify({
        appliesTo: configuration.appliesTo,
        collectionId: configuration.collectionId,
        variantIds: configuration.variantIds,
      }),
    }));

    const publicMetafield = {
      ownerId: discount.discountId,
      namespace: "$app:bogo-discount",
      key: "public-config",
      type: "json",
      value: JSON.stringify({
        appliesTo: configuration.appliesTo,
        collectionId: configuration.collectionId,
        variantIds: configuration.variantIds ?? [],
        startsAt,
        endsAt,
      }),
    };


    // Combine both sets of metafields
    const allMetafields = [...metafieldsToSave, ...functionConfigMetafields];

    await admin.graphql(
      `
        mutation setProductMetafields($metafields: [MetafieldsSetInput!]!) {
          metafieldsSet(metafields: $metafields) {
            metafields {
              key
              namespace
              value
            }
            userErrors {
              field
              message
            }
          }
        }
      `,
      {
        variables: { metafields: allMetafields },
      }
    );
  }

  if (method === DiscountMethod.Code) {
    const response = await admin.graphql(
      `
        mutation CreateCodeDiscount($discount: DiscountCodeAppInput!) {
          discountCreate: discountCodeAppCreate(codeAppDiscount: $discount) {
            codeAppDiscount {
              discountId
            }
            userErrors {
              code
              message
              field
            }
          }
        }
      `,
      {
        variables: {
          discount: {
            ...baseDiscount,
            title: code,
            code,
            usageLimit,
            appliesOncePerCustomer,
            metafields,
          },
        },
      }
    );

    const jsonRes = await response.json();
    const errors = jsonRes.data.discountCreate?.userErrors;
    const discount = jsonRes.data.discountCreate?.codeAppDiscount;

    if (discount?.discountId) {
      const metafieldPayload = {
        metafields: [
          {
            ownerId: discount.discountId,
            namespace: "$app:bogo-discount",
            key: "function-configuration",
            type: "json",
            value: JSON.stringify({
              appliesTo: configuration.appliesTo,
              collectionId: configuration.collectionId,
              variantIds: configuration.variantIds ?? [],
            }),
          }
        ]
      };

      const response = await admin.graphql(`
        mutation SetDiscountMetafield($metafields: [MetafieldsSetInput!]!) {
          metafieldsSet(metafields: $metafields) {
            metafields {
              id
              namespace
              key
              value
            }
            userErrors {
              field
              message
            }
          }
        }
      `, { variables: metafieldPayload });

      const json = await response.json();
      console.log("📦 Set metafield result:", JSON.stringify(json, null, 2));
    }

    return json({ errors, discount: { ...discount, functionId } });
  } else {
    const response = await admin.graphql(
      `
        mutation CreateAutomaticDiscount($discount: DiscountAutomaticAppInput!) {
          discountCreate: discountAutomaticAppCreate(automaticAppDiscount: $discount) {
            automaticAppDiscount {
              discountId
            }
            userErrors {
              code
              message
              field
            }
          }
        }
      `,
      {
        variables: {
          discount: {
            ...baseDiscount,
            metafields,
          },
        },
      }
    );

    const jsonRes = await response.json();
    const errors = jsonRes.data.discountCreate?.userErrors;
    return json({ errors });
  }
};

export default function BogoNew() {
  const { collections } = useLoaderData();
  const submitForm = useSubmit();
  const actionData = useActionData();
  const navigation = useNavigation();
  const todaysDate = useMemo(() => new Date(), []);
  const isLoading = navigation.state === "submitting";
  const currencyCode = CurrencyCode.Cad;
  const returnToDiscounts = () => open("shopify://admin/discounts", "_top");
  const [showLimitModal, setShowLimitModal] = useState(false);
  const [modalMessage, setModalMessage] = useState("");

  const app = useAppBridge();
  const redirect = Redirect.create(app);

  const goToPricing = () => {
    const host = new URLSearchParams(window.location.search).get("host");
    const path = `/app/pricing${host ? `?host=${host}` : ""}`;

    // navigate within your app origin
    redirect.dispatch(Redirect.Action.APP, path);
  };


  const [toastActive, setToastActive] = useState(false);

  const toggleToastActive = useCallback(() => setToastActive((active) => !active), []);
  const toastMarkup = toastActive ? (
    <Toast content="BOGO discount created successfully!" onDismiss={toggleToastActive} />
  ) : null;


  useEffect(() => {
    if (actionData?.errors?.length === 0 && actionData?.discount) {
      setToastActive(true);
      setTimeout(() => {
        window.open("shopify://admin/discounts", "_top");
      }, 3000);
    }

    // 👉 Handle limit errors and show modal
    if (actionData?.errors?.length > 0) {
      const limitError = actionData.errors.find(err =>
        err.message.includes("Only") || err.message.includes("apply discounts to up to")
      );
      if (limitError) {
        setModalMessage(limitError.message);
        setShowLimitModal(true);
      }
    }

  }, [actionData]);

  const {
    fields: {
      discountTitle,
      discountCode,
      discountMethod,
      combinesWith,
      requirementType,
      requirementSubtotal,
      requirementQuantity,
      usageLimit,
      appliesOncePerCustomer,
      startDate,
      endDate,
      configuration,
    },
    submit,
  } = useForm({
    fields: {
      discountTitle: useField(""),
      discountMethod: useField(DiscountMethod.Code),
      discountCode: useField(""),
      combinesWith: useField({
        orderDiscounts: false,
        productDiscounts: false,
        shippingDiscounts: false,
      }),
      requirementType: useField(RequirementType.None),
      requirementSubtotal: useField("0"),
      requirementQuantity: useField("0"),
      usageLimit: useField(null),
      appliesOncePerCustomer: useField(false),
      startDate: useField(todaysDate),
      endDate: useField(null),
      configuration: {
        appliesTo: useField("all"),
        collectionId: useField(""),
        variantIds: useField([]),
      },
    },
    onSubmit: async (form) => {
      const discount = {
        title: form.discountTitle,
        method: form.discountMethod,
        code: form.discountCode,
        combinesWith: form.combinesWith,
        usageLimit: form.usageLimit == null ? null : parseInt(form.usageLimit),
        appliesOncePerCustomer: form.appliesOncePerCustomer,
        startsAt: form.startDate,
        endsAt: form.endDate,
        configuration: {
          appliesTo: form.configuration.appliesTo,
          collectionId:
            form.configuration.appliesTo === "collection"
              ? form.configuration.collectionId
              : null,
        },
      };

      submitForm({ discount: JSON.stringify(discount) }, { method: "post" });
      return { status: "success" };
    },
  });

  const submitErrors = actionData?.errors || [];
  const errorBanner = submitErrors.length > 0 && (
    <Layout.Section>
      <Banner tone="critical">
        <p>There were some issues with your form submission:</p>
        <ul>
          {submitErrors.map(({ message, field }, index) => (
            <li key={`${message}${index}`}>
              {field.join(".")} {message}
            </li>
          ))}
        </ul>
      </Banner>
    </Layout.Section>
  );

  const collectionOptions = collections.map((c) => ({
    label: c.title,
    value: c.id,
  }));

  return (
    <Frame>
      {toastMarkup}
      <Modal
        open={showLimitModal}
        onClose={() => setShowLimitModal(false)}
        title="Upgrade Required"
        primaryAction={{
          content: "View Plans",
          onAction: goToPricing,
        }}
        secondaryActions={[
          {
            content: "Cancel",
            onAction: () => setShowLimitModal(false),
          },
        ]}
      >
        <Modal.Section>
          <Text as="p">{modalMessage}</Text>
        </Modal.Section>
      </Modal>

      <Page>
        <ui-title-bar title="Create BOGO discount">
          <button variant="breadcrumb" onClick={returnToDiscounts}>
            Discounts
          </button>
          <button variant="primary" onClick={submit}>
            Save discount
          </button>
        </ui-title-bar>
        <Layout>
          {errorBanner}
          <Layout.Section>
            <Form method="post">
              <BlockStack align="space-around" gap="200">
                <MethodCard
                  title="BOGO"
                  discountTitle={discountTitle}
                  discountClass={DiscountClass.Product}
                  discountCode={discountCode}
                  discountMethod={discountMethod}
                />
                <Box paddingBlockEnd="300">
                  <Card>
                    <BlockStack>
                      <Text variant="headingMd" as="h2">
                        Buy One Get One
                      </Text>
                      <ChoiceList
                        title="Applies to"
                        choices={[
                          { label: "All products", value: "all" },
                          { label: "Specific collection", value: "collection" },
                        ]}
                        selected={[configuration.appliesTo.value]}
                        onChange={(selected) =>
                          configuration.appliesTo.onChange(selected[0])
                        }
                      />
                      {configuration.appliesTo.value === "collection" && (
                        <Select
                          label="Select a Collection"
                          options={collectionOptions}
                          {...configuration.collectionId}
                        />
                      )}
                    </BlockStack>
                  </Card>
                </Box>
                {discountMethod.value === DiscountMethod.Code && (
                  <UsageLimitsCard
                    totalUsageLimit={usageLimit}
                    oncePerCustomer={appliesOncePerCustomer}
                  />
                )}
                <CombinationCard
                  combinableDiscountTypes={combinesWith}
                  discountClass={DiscountClass.Product}
                  discountDescriptor="Discount"
                />
                <ActiveDatesCard
                  startDate={startDate}
                  endDate={endDate}
                  timezoneAbbreviation="EST"
                />
              </BlockStack>
            </Form>
          </Layout.Section>
          <Layout.Section variant="oneThird">
            <SummaryCard
              header={{
                discountMethod: discountMethod.value,
                discountDescriptor:
                  discountMethod.value === DiscountMethod.Automatic
                    ? discountTitle.value
                    : discountCode.value,
                appDiscountType: "BOGO",
                isEditing: false,
              }}
              performance={{
                status: DiscountStatus.Scheduled,
                usageCount: 0,
                isEditing: false,
              }}
              minimumRequirements={{
                requirementType: requirementType.value,
                subtotal: requirementSubtotal.value,
                quantity: requirementQuantity.value,
                currencyCode,
              }}
              usageLimits={{
                oncePerCustomer: appliesOncePerCustomer.value,
                totalUsageLimit: usageLimit.value,
              }}
              activeDates={{
                startDate: startDate.value,
                endDate: endDate.value,
              }}
            />
          </Layout.Section>
          <Layout.Section>
            <PageActions
              primaryAction={{
                content: "Save discount",
                onAction: submit,
                loading: isLoading,
              }}
              secondaryActions={[
                {
                  content: "Discard",
                  onAction: returnToDiscounts,
                },
              ]}
            />
          </Layout.Section>
        </Layout>
      </Page>
    </Frame>
  );
}