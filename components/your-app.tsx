"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useSyncState } from "@/components/use-sync-state";
import {
  btnPrimary,
  btnSecondary,
  cardClass,
  FieldError,
  h2Class,
  inputClass,
  labelClass,
  NotConnectedBanner,
  PageHeading,
  Select,
  Spinner,
} from "@/components/ui";
import { products } from "@/lib/demo-data";
import { money } from "@/lib/format";
import { request } from "@/lib/request";
import { cleanSignUp, MSG, parseQuantity, type SignUpErrors, type SignUpFields } from "@/lib/validation";

const orderable = products.filter((p) => p.orderable);

export function YourApp() {
  const { state, reload, refresh } = useSyncState({ poll: false });
  const [selectCustomer, setSelectCustomer] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2">
        <p className="text-xs font-semibold tracking-wide text-muted uppercase">Your app (sample)</p>
        <PageHeading>Sign up a customer and place an order</PageHeading>
        <p className="max-w-3xl text-sm text-muted sm:text-base">
          This page stands in for your Node.js app. Nobody copies anything: each new customer and order is queued for the CRM the
          moment it&apos;s saved.
        </p>
      </section>

      {state.kind === "ready" && state.data.crm !== "hubspot" ? (
        <NotConnectedBanner />
      ) : (
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <SignUpForm
          onCreated={(id) => {
            setSelectCustomer(id);
            refresh();
          }}
        />
        <section aria-labelledby="order-heading" className={`${cardClass} flex flex-col gap-4 p-4 sm:p-5`}>
          <h2 id="order-heading" className={h2Class}>
            Place an order
          </h2>
          {state.kind === "loading" && (
            <div aria-busy="true" className="flex animate-pulse flex-col gap-3">
              <p className="flex items-center gap-2 text-sm text-muted">
                <Spinner className="text-accent" /> Loading your customers
              </p>
              <div className="h-10 rounded-md bg-border" />
              <div className="h-10 rounded-md bg-border" />
              <div className="h-10 w-1/3 rounded-md bg-border" />
            </div>
          )}
          {state.kind === "error" && (
            <div role="alert" className="flex flex-col items-start gap-3">
              <p className="font-medium text-danger">Couldn&apos;t load your customers.</p>
              <button type="button" onClick={reload} className={btnSecondary}>
                Try again
              </button>
            </div>
          )}
          {state.kind === "ready" && (
            <OrderForm customers={state.data.customers} preferred={selectCustomer} onPlaced={refresh} />
          )}
        </section>
      </div>
      )}
    </div>
  );
}

const EMPTY: SignUpFields = { firstName: "", lastName: "", email: "", phone: "", company: "" };
const FIELD_ORDER: (keyof SignUpFields)[] = ["firstName", "lastName", "email", "phone", "company"];

function SignUpForm({ onCreated }: { onCreated: (id: string) => void }) {
  const [values, setValues] = useState<SignUpFields>(EMPTY);
  const [errors, setErrors] = useState<SignUpErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ text: string } | null>(null);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);

  function focusFirst(errs: SignUpErrors) {
    const first = FIELD_ORDER.find((k) => errs[k]);
    if (first) formRef.current?.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy.current) return;
    setSuccess(null);
    setFormError(null);
    const { errors: errs } = cleanSignUp(values);
    setErrors(errs);
    if (Object.keys(errs).length) {
      focusFirst(errs);
      return;
    }
    busy.current = true;
    setPending(true);
    const r = await request<{ customer: { id: string; name: string } }>("/api/customers", "Couldn't save the sign-up. Please try again.", {
      method: "POST",
      body: values,
    });
    busy.current = false;
    setPending(false);
    if (!r.ok) {
      if (r.status === 400 && r.errors) {
        setErrors(r.errors as SignUpErrors);
        focusFirst(r.errors as SignUpErrors);
      } else setFormError(r.message);
      return;
    }
    setValues(EMPTY);
    setErrors({});
    setSuccess({ text: `Account created for ${r.data.customer.name}. Sending it to the CRM now.` });
    onCreated(r.data.customer.id);
  }

  const field = (key: keyof SignUpFields, label: string, opts: { type?: string; optional?: boolean; autoComplete?: string; hint?: string } = {}) => {
    const id = `signup-${key}`;
    const err = errors[key];
    const describedBy = [opts.hint ? `${id}-hint` : null, err ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;
    return (
      <div className="flex min-w-0 flex-col gap-1.5">
        <label htmlFor={id} className={labelClass}>
          {label}
          {opts.optional && <span className="font-normal text-muted"> (optional)</span>}
        </label>
        <input
          id={id}
          name={key}
          type={opts.type ?? "text"}
          dir="auto"
          autoComplete={opts.autoComplete}
          value={values[key]}
          onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
          aria-invalid={err ? true : undefined}
          aria-describedby={describedBy}
          className={inputClass}
        />
        {opts.hint && (
          <p id={`${id}-hint`} className="text-xs text-muted">
            {opts.hint}
          </p>
        )}
        <FieldError id={`${id}-error`} message={err} />
      </div>
    );
  };

  return (
    <section aria-labelledby="signup-heading" className={`${cardClass} flex flex-col gap-4 p-4 sm:p-5`}>
      <h2 id="signup-heading" className={h2Class}>
        Sign up
      </h2>
      <form ref={formRef} noValidate onSubmit={(e) => void submit(e)} className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          {field("firstName", "First name", { autoComplete: "off" })}
          {field("lastName", "Last name", { autoComplete: "off" })}
        </div>
        {field("email", "Email", { type: "email", autoComplete: "off", hint: "Use a sample address ending in @example.com." })}
        <div className="grid gap-3 sm:grid-cols-2">
          {field("phone", "Phone", { type: "tel", optional: true, autoComplete: "off", hint: "International format, like +447700900123" })}
          {field("company", "Company", { optional: true, autoComplete: "off" })}
        </div>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button type="submit" disabled={pending} className={btnPrimary}>
            {pending ? <Spinner /> : null}
            {pending ? "Creating account" : "Create account"}
          </button>
        </div>
        {formError && (
          <p role="alert" className="text-sm font-medium text-danger">
            {formError}
          </p>
        )}
        {success && (
          <p role="status" dir="auto" className="rounded-md border border-success bg-ground p-3 text-sm break-words">
            {success.text}{" "}
            <Link href="/" className="font-medium text-accent underline underline-offset-2">
              See it in the sync
            </Link>
          </p>
        )}
      </form>
    </section>
  );
}

function OrderForm({
  customers,
  preferred,
  onPlaced,
}: {
  customers: { id: string; name: string }[];
  preferred: string | null;
  onPlaced: () => void;
}) {
  const [customerId, setCustomerId] = useState(preferred ?? customers[0]?.id ?? "");
  const [productId, setProductId] = useState(orderable[0].id);
  const [quantity, setQuantity] = useState("1");
  const [qtyError, setQtyError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const qtyRef = useRef<HTMLInputElement>(null);

  // A new sign-up becomes the selected customer (the newest one), so "sign up, then order" is two clicks.
  useEffect(() => {
    if (preferred && customers.some((c) => c.id === preferred)) setCustomerId(preferred);
  }, [preferred, customers]);

  const qty = parseQuantity(quantity);
  const price = orderable.find((p) => p.id === productId)?.pricePence ?? 0;
  const totalText = qty === null ? "Total: enter a quantity from 1 to 50" : `Total: ${money(price * qty)}`;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy.current) return;
    setSuccess(null);
    setFormError(null);
    if (qty === null) {
      setQtyError(MSG.quantity);
      qtyRef.current?.focus();
      return;
    }
    setQtyError(null);
    busy.current = true;
    setPending(true);
    const r = await request<{ order: { id: string } }>("/api/orders", "Couldn't place the order. Please try again.", {
      method: "POST",
      body: { customerId, productId, quantity: qty },
    });
    busy.current = false;
    setPending(false);
    if (!r.ok) {
      if (r.status === 400 && r.errors?.quantity) setQtyError(r.errors.quantity);
      else setFormError(r.message);
      return;
    }
    setSuccess(`Order ${r.data.order.id} placed. Sending it to the CRM now.`);
    onPlaced();
  }

  return (
    <form noValidate onSubmit={(e) => void submit(e)} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="order-customer" className={labelClass}>
          Customer
        </label>
        <Select id="order-customer" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.id})
            </option>
          ))}
        </Select>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="order-product" className={labelClass}>
          Product
        </label>
        <Select id="order-product" value={productId} onChange={(e) => setProductId(e.target.value)}>
          {orderable.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="order-quantity" className={labelClass}>
          Quantity
        </label>
        <input
          ref={qtyRef}
          id="order-quantity"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          aria-invalid={qtyError ? true : undefined}
          aria-describedby={qtyError ? "order-quantity-error" : undefined}
          className={`${inputClass} max-w-40`}
        />
        <FieldError id="order-quantity-error" message={qtyError ?? undefined} />
      </div>
      <p aria-live="polite" className="font-mono text-base font-medium">
        {totalText}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending || !customerId} className={btnPrimary}>
          {pending ? <Spinner /> : null}
          {pending ? "Placing order" : "Place order"}
        </button>
      </div>
      {formError && (
        <p role="alert" className="text-sm font-medium text-danger">
          {formError}
        </p>
      )}
      {success && (
        <p role="status" className="rounded-md border border-success bg-ground p-3 text-sm">
          {success}{" "}
          <Link href="/" className="font-medium text-accent underline underline-offset-2">
            See it in the sync
          </Link>
        </p>
      )}
    </form>
  );
}
