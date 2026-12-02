CREATE TABLE "orders" (
	"order_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "orders_created_at_order_id_pk" PRIMARY KEY("created_at","order_id")
) PARTITION BY RANGE ("created_at");
--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_customer_id_customers_customer_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("customer_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE FUNCTION public.prevent_order_created_at_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'orders.created_at is immutable' USING ERRCODE = '23514';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER orders_created_at_immutable
BEFORE UPDATE ON public.orders
FOR EACH ROW
WHEN (OLD.created_at IS DISTINCT FROM NEW.created_at)
EXECUTE FUNCTION public.prevent_order_created_at_change();
