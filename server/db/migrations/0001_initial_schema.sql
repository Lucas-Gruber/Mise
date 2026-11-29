CREATE TYPE "public"."actor_type" AS ENUM('user', 'api_token', 'oauth_client', 'system');--> statement-breakpoint
CREATE TYPE "public"."alert_kind" AS ENUM('note', 'tip', 'important', 'warning', 'caution');--> statement-breakpoint
CREATE TYPE "public"."cookbook_role" AS ENUM('owner', 'editor', 'viewer');--> statement-breakpoint
CREATE TYPE "public"."cookbook_visibility" AS ENUM('members', 'instance');--> statement-breakpoint
CREATE TYPE "public"."list_role" AS ENUM('owner', 'editor');--> statement-breakpoint
CREATE TYPE "public"."media_status" AS ENUM('pending', 'ready', 'failed');--> statement-breakpoint
CREATE TYPE "public"."recipe_status" AS ENUM('draft', 'published');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('admin', 'user');--> statement-breakpoint
CREATE TYPE "public"."user_status" AS ENUM('active', 'disabled', 'pending');--> statement-breakpoint
CREATE TABLE "recipe_user_data" (
	"user_id" uuid NOT NULL,
	"recipe_id" uuid NOT NULL,
	"favorite" boolean DEFAULT false NOT NULL,
	"favorited_at" timestamp with time zone,
	"rating" smallint,
	"personal_note" text,
	"last_opened_at" timestamp with time zone,
	"last_cooked_at" timestamp with time zone,
	"cook_count" integer DEFAULT 0 NOT NULL,
	"preferred_variant_id" uuid,
	"preferred_servings" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recipe_user_data_user_id_recipe_id_pk" PRIMARY KEY("user_id","recipe_id"),
	CONSTRAINT "recipe_user_data_rating_ck" CHECK ("recipe_user_data"."rating" is null or "recipe_user_data"."rating" between 1 and 5)
);
--> statement-breakpoint
CREATE TABLE "user_equipment" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"equipment_key" text NOT NULL,
	"label" text,
	"model" text,
	"attachments" text[] DEFAULT '{}'::text[] NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_preferences" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"locale" text,
	"theme" text DEFAULT 'system' NOT NULL,
	"font_scale" text DEFAULT 'md' NOT NULL,
	"reduced_motion" text DEFAULT 'system' NOT NULL,
	"unit_system" text DEFAULT 'metric' NOT NULL,
	"temperature_unit" text DEFAULT 'C' NOT NULL,
	"preferred_variant_kinds" text[] DEFAULT '{}'::text[] NOT NULL,
	"default_servings" integer,
	"ui" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY NOT NULL,
	"email" text,
	"email_verified_at" timestamp with time zone,
	"username" text,
	"display_name" text NOT NULL,
	"avatar_media_id" uuid,
	"role" "user_role" DEFAULT 'user' NOT NULL,
	"status" "user_status" DEFAULT 'active' NOT NULL,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "media_objects" (
	"id" uuid PRIMARY KEY NOT NULL,
	"uploaded_by" uuid,
	"kind" text NOT NULL,
	"status" "media_status" DEFAULT 'pending' NOT NULL,
	"storage_key" text NOT NULL,
	"mime_type" text NOT NULL,
	"byte_size" bigint NOT NULL,
	"width" integer,
	"height" integer,
	"sha256" text NOT NULL,
	"thumbhash" text,
	"renditions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"source_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"attached_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "media_objects_storage_key_unique" UNIQUE("storage_key")
);
--> statement-breakpoint
CREATE TABLE "api_tokens" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"token_prefix" text NOT NULL,
	"token_hash" text NOT NULL,
	"scopes" text[] NOT NULL,
	"expires_at" timestamp with time zone,
	"last_used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "api_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "auth_identities" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"subject" text NOT NULL,
	"email_at_link" text,
	"claims" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	CONSTRAINT "auth_identities_provider_subject_uq" UNIQUE("provider","subject")
);
--> statement-breakpoint
CREATE TABLE "invitation_redemptions" (
	"invitation_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"redeemed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invitation_redemptions_invitation_id_user_id_pk" PRIMARY KEY("invitation_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "invitations" (
	"id" uuid PRIMARY KEY NOT NULL,
	"token_hash" text NOT NULL,
	"type" text NOT NULL,
	"email" text,
	"server_role" "user_role" DEFAULT 'user' NOT NULL,
	"cookbook_id" uuid,
	"cookbook_role" "cookbook_role",
	"invited_by" uuid NOT NULL,
	"max_uses" integer DEFAULT 1 NOT NULL,
	"use_count" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invitations_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "invitations_cookbook_ck" CHECK ("invitations"."type" <> 'cookbook' or ("invitations"."cookbook_id" is not null and "invitations"."cookbook_role" is not null and "invitations"."cookbook_role" <> 'owner'))
);
--> statement-breakpoint
CREATE TABLE "password_credentials" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"password_hash" text NOT NULL,
	"must_change" boolean DEFAULT false NOT NULL,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"auth_method" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"idle_expires_at" timestamp with time zone NOT NULL,
	"user_agent" text,
	"ip_prefix" text,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "oauth_authorization_codes" (
	"code_hash" text PRIMARY KEY NOT NULL,
	"grant_id" uuid NOT NULL,
	"redirect_uri" text NOT NULL,
	"code_challenge" text NOT NULL,
	"scopes" text[] NOT NULL,
	"resource" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "oauth_clients" (
	"id" uuid PRIMARY KEY NOT NULL,
	"client_id" text NOT NULL,
	"client_name" text NOT NULL,
	"redirect_uris" text[] NOT NULL,
	"client_type" text NOT NULL,
	"client_secret_hash" text,
	"token_endpoint_auth_method" text DEFAULT 'none' NOT NULL,
	"grant_types" text[] DEFAULT '{authorization_code,refresh_token}'::text[] NOT NULL,
	"metadata_url" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"registered_via" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	"disabled_at" timestamp with time zone,
	CONSTRAINT "oauth_clients_client_id_unique" UNIQUE("client_id")
);
--> statement-breakpoint
CREATE TABLE "oauth_grants" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"scopes" text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "oauth_tokens" (
	"id" uuid PRIMARY KEY NOT NULL,
	"grant_id" uuid NOT NULL,
	"access_token_hash" text NOT NULL,
	"refresh_token_hash" text,
	"scopes" text[] NOT NULL,
	"resource" text NOT NULL,
	"access_expires_at" timestamp with time zone NOT NULL,
	"refresh_expires_at" timestamp with time zone,
	"rotated_from_id" uuid,
	"revoked_at" timestamp with time zone,
	"last_used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "oauth_tokens_access_token_hash_unique" UNIQUE("access_token_hash"),
	CONSTRAINT "oauth_tokens_refresh_token_hash_unique" UNIQUE("refresh_token_hash")
);
--> statement-breakpoint
CREATE TABLE "audit_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"actor_type" "actor_type" NOT NULL,
	"actor_user_id" uuid,
	"credential_id" text,
	"oauth_client_id" uuid,
	"action" text NOT NULL,
	"target_type" text,
	"target_id" uuid,
	"cookbook_id" uuid,
	"result" text NOT NULL,
	"request_id" text,
	"ip_prefix" text,
	"user_agent" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "idempotency_keys" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"credential_id" text,
	"scope" text NOT NULL,
	"key" text NOT NULL,
	"request_hash" text NOT NULL,
	"state" text NOT NULL,
	"response_status" integer,
	"response_body" jsonb,
	"resource_type" text,
	"resource_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cookbook_chapters" (
	"id" uuid PRIMARY KEY NOT NULL,
	"cookbook_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"sort_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cookbook_chapters_id_cookbook_uq" UNIQUE("id","cookbook_id")
);
--> statement-breakpoint
CREATE TABLE "cookbook_members" (
	"cookbook_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" "cookbook_role" NOT NULL,
	"added_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cookbook_members_cookbook_id_user_id_pk" PRIMARY KEY("cookbook_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "cookbook_recipes" (
	"cookbook_id" uuid NOT NULL,
	"recipe_id" uuid NOT NULL,
	"chapter_id" uuid,
	"sort_key" text NOT NULL,
	"added_by" uuid,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cookbook_recipes_cookbook_id_recipe_id_pk" PRIMARY KEY("cookbook_id","recipe_id")
);
--> statement-breakpoint
CREATE TABLE "cookbook_user_state" (
	"user_id" uuid NOT NULL,
	"cookbook_id" uuid NOT NULL,
	"last_opened_at" timestamp with time zone,
	"pinned" boolean DEFAULT false NOT NULL,
	"library_sort_key" text,
	CONSTRAINT "cookbook_user_state_user_id_cookbook_id_pk" PRIMARY KEY("user_id","cookbook_id")
);
--> statement-breakpoint
CREATE TABLE "cookbooks" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"title" text NOT NULL,
	"subtitle" text,
	"description" text,
	"cover_media_id" uuid,
	"cover_style" jsonb,
	"visibility" "cookbook_visibility" DEFAULT 'members' NOT NULL,
	"sort_mode" text DEFAULT 'manual' NOT NULL,
	"language" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "recipe_alerts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"recipe_id" uuid NOT NULL,
	"phase_id" uuid,
	"step_id" uuid,
	"variant_id" uuid,
	"position" integer NOT NULL,
	"kind" "alert_kind" NOT NULL,
	"title" text,
	"body" text NOT NULL,
	CONSTRAINT "recipe_alerts_level_ck" CHECK (num_nonnulls("recipe_alerts"."phase_id", "recipe_alerts"."step_id") <= 1)
);
--> statement-breakpoint
CREATE TABLE "recipe_ingredient_groups" (
	"id" uuid PRIMARY KEY NOT NULL,
	"recipe_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"title" text,
	"note" text,
	CONSTRAINT "recipe_ingredient_groups_id_recipe_uq" UNIQUE("id","recipe_id")
);
--> statement-breakpoint
CREATE TABLE "recipe_ingredients" (
	"id" uuid PRIMARY KEY NOT NULL,
	"recipe_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"group_id" uuid,
	"variant_id" uuid,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"preparation" text,
	"note" text,
	"q_kind" text DEFAULT 'unspecified' NOT NULL,
	"q_value" double precision,
	"q_min" double precision,
	"q_max" double precision,
	"unit" text,
	"unit_text" text,
	"display_text" text,
	"scaling" text DEFAULT 'linear' NOT NULL,
	"optional" boolean DEFAULT false NOT NULL,
	"alternative_of_id" uuid,
	"shopping_category" text,
	"food_key" text,
	"provenance" jsonb,
	CONSTRAINT "recipe_ingredients_id_recipe_uq" UNIQUE("id","recipe_id"),
	CONSTRAINT "recipe_ingredients_alt_self_ck" CHECK ("recipe_ingredients"."alternative_of_id" is distinct from "recipe_ingredients"."id"),
	CONSTRAINT "recipe_ingredients_q_kind_ck" CHECK ("recipe_ingredients"."q_kind" in ('exact', 'range', 'to_taste', 'as_needed', 'unspecified')),
	CONSTRAINT "recipe_ingredients_q_shape_ck" CHECK (case "recipe_ingredients"."q_kind"
        when 'exact' then "recipe_ingredients"."q_value" is not null and "recipe_ingredients"."q_min" is null and "recipe_ingredients"."q_max" is null
        when 'range' then "recipe_ingredients"."q_value" is null and "recipe_ingredients"."q_min" is not null and "recipe_ingredients"."q_max" is not null and "recipe_ingredients"."q_min" <= "recipe_ingredients"."q_max"
        else "recipe_ingredients"."q_value" is null and "recipe_ingredients"."q_min" is null and "recipe_ingredients"."q_max" is null
      end),
	CONSTRAINT "recipe_ingredients_q_nonneg_ck" CHECK (coalesce("recipe_ingredients"."q_value", 0) >= 0 and coalesce("recipe_ingredients"."q_min", 0) >= 0 and coalesce("recipe_ingredients"."q_max", 0) >= 0)
);
--> statement-breakpoint
CREATE TABLE "recipe_media" (
	"id" uuid PRIMARY KEY NOT NULL,
	"recipe_id" uuid NOT NULL,
	"media_id" uuid NOT NULL,
	"step_id" uuid,
	"role" text NOT NULL,
	"position" integer NOT NULL,
	"caption" text,
	"alt_text" text,
	CONSTRAINT "recipe_media_step_ck" CHECK (("recipe_media"."role" = 'step') = ("recipe_media"."step_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "recipe_phases" (
	"id" uuid PRIMARY KEY NOT NULL,
	"recipe_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"kind" text,
	"title" text NOT NULL,
	"description" text,
	"provenance" jsonb,
	CONSTRAINT "recipe_phases_id_recipe_uq" UNIQUE("id","recipe_id")
);
--> statement-breakpoint
CREATE TABLE "recipe_revisions" (
	"recipe_id" uuid NOT NULL,
	"revision" integer NOT NULL,
	"document" jsonb NOT NULL,
	"saved_by" uuid,
	"channel" text NOT NULL,
	"saved_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recipe_revisions_recipe_id_revision_pk" PRIMARY KEY("recipe_id","revision")
);
--> statement-breakpoint
CREATE TABLE "recipe_step_ingredients" (
	"id" uuid PRIMARY KEY NOT NULL,
	"recipe_id" uuid NOT NULL,
	"step_id" uuid NOT NULL,
	"ingredient_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"amount_mode" text DEFAULT 'full' NOT NULL,
	"fraction" double precision,
	"q_kind" text,
	"q_value" double precision,
	"q_min" double precision,
	"q_max" double precision,
	"unit" text,
	"unit_text" text,
	"display_text" text,
	"note" text,
	CONSTRAINT "recipe_step_ingredients_fraction_ck" CHECK (("recipe_step_ingredients"."amount_mode" <> 'fraction') or ("recipe_step_ingredients"."fraction" > 0 and "recipe_step_ingredients"."fraction" <= 1))
);
--> statement-breakpoint
CREATE TABLE "recipe_step_variant_overrides" (
	"recipe_id" uuid NOT NULL,
	"step_id" uuid NOT NULL,
	"variant_id" uuid NOT NULL,
	"title" text,
	"body" text,
	"settings" jsonb,
	"omit" boolean DEFAULT false NOT NULL,
	CONSTRAINT "recipe_step_variant_overrides_step_id_variant_id_pk" PRIMARY KEY("step_id","variant_id")
);
--> statement-breakpoint
CREATE TABLE "recipe_steps" (
	"id" uuid PRIMARY KEY NOT NULL,
	"recipe_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"phase_id" uuid,
	"variant_id" uuid,
	"title" text,
	"body" text NOT NULL,
	"settings" jsonb,
	"provenance" jsonb,
	CONSTRAINT "recipe_steps_id_recipe_uq" UNIQUE("id","recipe_id")
);
--> statement-breakpoint
CREATE TABLE "recipe_variants" (
	"id" uuid PRIMARY KEY NOT NULL,
	"recipe_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"kind" text NOT NULL,
	"equipment_key" text,
	"label" text,
	"description" text,
	"is_base" boolean DEFAULT false NOT NULL,
	"provenance" jsonb,
	CONSTRAINT "recipe_variants_id_recipe_uq" UNIQUE("id","recipe_id")
);
--> statement-breakpoint
CREATE TABLE "recipes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"language" text DEFAULT 'de' NOT NULL,
	"status" "recipe_status" DEFAULT 'draft' NOT NULL,
	"needs_review" boolean DEFAULT false NOT NULL,
	"yield_amount" double precision,
	"yield_unit" text,
	"yield_label" text,
	"yield_scalable" boolean DEFAULT true NOT NULL,
	"scaling_note" text,
	"difficulty" text,
	"times" jsonb,
	"total_time_minutes" integer,
	"tools" jsonb,
	"nutrition" jsonb,
	"storage_instructions" text,
	"shelf_life_text" text,
	"shelf_life_days" integer,
	"source_type" text,
	"source_name" text,
	"source_url" text,
	"source_url_normalized" text,
	"source_author" text,
	"source_note" text,
	"author_name" text,
	"origin" text,
	"duplicated_from_recipe_id" uuid,
	"provenance" jsonb,
	"import_meta" jsonb,
	"equipment_keys" text[] DEFAULT '{}'::text[] NOT NULL,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"search_vector" "tsvector",
	"search_text" text,
	"content_fingerprint" text,
	"revision" integer DEFAULT 1 NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "categories" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"icon" text,
	"sort_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "categories_owner_slug_uq" UNIQUE NULLS NOT DISTINCT("owner_id","slug")
);
--> statement-breakpoint
CREATE TABLE "recipe_categories" (
	"recipe_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	CONSTRAINT "recipe_categories_recipe_id_category_id_pk" PRIMARY KEY("recipe_id","category_id")
);
--> statement-breakpoint
CREATE TABLE "shopping_list_item_sources" (
	"id" uuid PRIMARY KEY NOT NULL,
	"item_id" uuid NOT NULL,
	"recipe_id" uuid,
	"ingredient_id" uuid,
	"recipe_title_snapshot" text NOT NULL,
	"servings" double precision,
	"scale_factor" double precision DEFAULT 1 NOT NULL,
	"q_kind" text NOT NULL,
	"q_value" double precision,
	"q_min" double precision,
	"q_max" double precision,
	"unit" text,
	"added_by" uuid,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shopping_list_items" (
	"id" uuid PRIMARY KEY NOT NULL,
	"list_id" uuid NOT NULL,
	"sort_key" text NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"q_kind" text DEFAULT 'unspecified' NOT NULL,
	"q_value" double precision,
	"q_min" double precision,
	"q_max" double precision,
	"unit" text,
	"unit_text" text,
	"display_text" text,
	"merge_group" text NOT NULL,
	"category" text,
	"note" text,
	"checked" boolean DEFAULT false NOT NULL,
	"checked_at" timestamp with time zone,
	"checked_by" uuid,
	"created_by" uuid,
	"change_seq" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "shopping_list_items_q_kind_ck" CHECK ("shopping_list_items"."q_kind" in ('exact', 'range', 'to_taste', 'as_needed', 'unspecified')),
	CONSTRAINT "shopping_list_items_q_shape_ck" CHECK (case "shopping_list_items"."q_kind"
        when 'exact' then "shopping_list_items"."q_value" is not null and "shopping_list_items"."q_min" is null and "shopping_list_items"."q_max" is null
        when 'range' then "shopping_list_items"."q_value" is null and "shopping_list_items"."q_min" is not null and "shopping_list_items"."q_max" is not null and "shopping_list_items"."q_min" <= "shopping_list_items"."q_max"
        else "shopping_list_items"."q_value" is null and "shopping_list_items"."q_min" is null and "shopping_list_items"."q_max" is null
      end),
	CONSTRAINT "shopping_list_items_q_nonneg_ck" CHECK (coalesce("shopping_list_items"."q_value", 0) >= 0 and coalesce("shopping_list_items"."q_min", 0) >= 0 and coalesce("shopping_list_items"."q_max", 0) >= 0)
);
--> statement-breakpoint
CREATE TABLE "shopping_list_members" (
	"list_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" "list_role" NOT NULL,
	CONSTRAINT "shopping_list_members_list_id_user_id_pk" PRIMARY KEY("list_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "shopping_lists" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"name" text NOT NULL,
	"change_seq" bigint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "recipe_user_data" ADD CONSTRAINT "recipe_user_data_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_user_data" ADD CONSTRAINT "recipe_user_data_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_equipment" ADD CONSTRAINT "user_equipment_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_avatar_media_id_media_objects_id_fk" FOREIGN KEY ("avatar_media_id") REFERENCES "public"."media_objects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_objects" ADD CONSTRAINT "media_objects_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "api_tokens" ADD CONSTRAINT "api_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth_identities" ADD CONSTRAINT "auth_identities_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitation_redemptions" ADD CONSTRAINT "invitation_redemptions_invitation_id_invitations_id_fk" FOREIGN KEY ("invitation_id") REFERENCES "public"."invitations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitation_redemptions" ADD CONSTRAINT "invitation_redemptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_cookbook_id_cookbooks_id_fk" FOREIGN KEY ("cookbook_id") REFERENCES "public"."cookbooks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_credentials" ADD CONSTRAINT "password_credentials_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_authorization_codes" ADD CONSTRAINT "oauth_authorization_codes_grant_id_oauth_grants_id_fk" FOREIGN KEY ("grant_id") REFERENCES "public"."oauth_grants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_grants" ADD CONSTRAINT "oauth_grants_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_grants" ADD CONSTRAINT "oauth_grants_client_id_oauth_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."oauth_clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_tokens" ADD CONSTRAINT "oauth_tokens_grant_id_oauth_grants_id_fk" FOREIGN KEY ("grant_id") REFERENCES "public"."oauth_grants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "idempotency_keys" ADD CONSTRAINT "idempotency_keys_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cookbook_chapters" ADD CONSTRAINT "cookbook_chapters_cookbook_id_cookbooks_id_fk" FOREIGN KEY ("cookbook_id") REFERENCES "public"."cookbooks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cookbook_members" ADD CONSTRAINT "cookbook_members_cookbook_id_cookbooks_id_fk" FOREIGN KEY ("cookbook_id") REFERENCES "public"."cookbooks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cookbook_members" ADD CONSTRAINT "cookbook_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cookbook_members" ADD CONSTRAINT "cookbook_members_added_by_users_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cookbook_recipes" ADD CONSTRAINT "cookbook_recipes_cookbook_id_cookbooks_id_fk" FOREIGN KEY ("cookbook_id") REFERENCES "public"."cookbooks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cookbook_recipes" ADD CONSTRAINT "cookbook_recipes_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cookbook_recipes" ADD CONSTRAINT "cookbook_recipes_added_by_users_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cookbook_recipes" ADD CONSTRAINT "cookbook_recipes_chapter_fk" FOREIGN KEY ("chapter_id","cookbook_id") REFERENCES "public"."cookbook_chapters"("id","cookbook_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cookbook_user_state" ADD CONSTRAINT "cookbook_user_state_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cookbook_user_state" ADD CONSTRAINT "cookbook_user_state_cookbook_id_cookbooks_id_fk" FOREIGN KEY ("cookbook_id") REFERENCES "public"."cookbooks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cookbooks" ADD CONSTRAINT "cookbooks_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cookbooks" ADD CONSTRAINT "cookbooks_cover_media_id_media_objects_id_fk" FOREIGN KEY ("cover_media_id") REFERENCES "public"."media_objects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_alerts" ADD CONSTRAINT "recipe_alerts_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_alerts" ADD CONSTRAINT "recipe_alerts_phase_fk" FOREIGN KEY ("phase_id","recipe_id") REFERENCES "public"."recipe_phases"("id","recipe_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_alerts" ADD CONSTRAINT "recipe_alerts_step_fk" FOREIGN KEY ("step_id","recipe_id") REFERENCES "public"."recipe_steps"("id","recipe_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_alerts" ADD CONSTRAINT "recipe_alerts_variant_fk" FOREIGN KEY ("variant_id","recipe_id") REFERENCES "public"."recipe_variants"("id","recipe_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_ingredient_groups" ADD CONSTRAINT "recipe_ingredient_groups_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_ingredients" ADD CONSTRAINT "recipe_ingredients_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_ingredients" ADD CONSTRAINT "recipe_ingredients_group_fk" FOREIGN KEY ("group_id","recipe_id") REFERENCES "public"."recipe_ingredient_groups"("id","recipe_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_ingredients" ADD CONSTRAINT "recipe_ingredients_variant_fk" FOREIGN KEY ("variant_id","recipe_id") REFERENCES "public"."recipe_variants"("id","recipe_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_ingredients" ADD CONSTRAINT "recipe_ingredients_alternative_fk" FOREIGN KEY ("alternative_of_id","recipe_id") REFERENCES "public"."recipe_ingredients"("id","recipe_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_media" ADD CONSTRAINT "recipe_media_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_media" ADD CONSTRAINT "recipe_media_media_id_media_objects_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media_objects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_media" ADD CONSTRAINT "recipe_media_step_fk" FOREIGN KEY ("step_id","recipe_id") REFERENCES "public"."recipe_steps"("id","recipe_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_phases" ADD CONSTRAINT "recipe_phases_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_revisions" ADD CONSTRAINT "recipe_revisions_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_revisions" ADD CONSTRAINT "recipe_revisions_saved_by_users_id_fk" FOREIGN KEY ("saved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_step_ingredients" ADD CONSTRAINT "recipe_step_ingredients_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_step_ingredients" ADD CONSTRAINT "recipe_step_ingredients_step_fk" FOREIGN KEY ("step_id","recipe_id") REFERENCES "public"."recipe_steps"("id","recipe_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_step_ingredients" ADD CONSTRAINT "recipe_step_ingredients_ingredient_fk" FOREIGN KEY ("ingredient_id","recipe_id") REFERENCES "public"."recipe_ingredients"("id","recipe_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_step_variant_overrides" ADD CONSTRAINT "recipe_step_variant_overrides_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_step_variant_overrides" ADD CONSTRAINT "recipe_step_variant_overrides_step_fk" FOREIGN KEY ("step_id","recipe_id") REFERENCES "public"."recipe_steps"("id","recipe_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_step_variant_overrides" ADD CONSTRAINT "recipe_step_variant_overrides_variant_fk" FOREIGN KEY ("variant_id","recipe_id") REFERENCES "public"."recipe_variants"("id","recipe_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_steps" ADD CONSTRAINT "recipe_steps_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_steps" ADD CONSTRAINT "recipe_steps_phase_fk" FOREIGN KEY ("phase_id","recipe_id") REFERENCES "public"."recipe_phases"("id","recipe_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_steps" ADD CONSTRAINT "recipe_steps_variant_fk" FOREIGN KEY ("variant_id","recipe_id") REFERENCES "public"."recipe_variants"("id","recipe_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_variants" ADD CONSTRAINT "recipe_variants_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_duplicated_from_recipe_id_recipes_id_fk" FOREIGN KEY ("duplicated_from_recipe_id") REFERENCES "public"."recipes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_categories" ADD CONSTRAINT "recipe_categories_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_categories" ADD CONSTRAINT "recipe_categories_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shopping_list_item_sources" ADD CONSTRAINT "shopping_list_item_sources_item_id_shopping_list_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."shopping_list_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shopping_list_item_sources" ADD CONSTRAINT "shopping_list_item_sources_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shopping_list_item_sources" ADD CONSTRAINT "shopping_list_item_sources_added_by_users_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shopping_list_items" ADD CONSTRAINT "shopping_list_items_list_id_shopping_lists_id_fk" FOREIGN KEY ("list_id") REFERENCES "public"."shopping_lists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shopping_list_items" ADD CONSTRAINT "shopping_list_items_checked_by_users_id_fk" FOREIGN KEY ("checked_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shopping_list_items" ADD CONSTRAINT "shopping_list_items_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shopping_list_members" ADD CONSTRAINT "shopping_list_members_list_id_shopping_lists_id_fk" FOREIGN KEY ("list_id") REFERENCES "public"."shopping_lists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shopping_list_members" ADD CONSTRAINT "shopping_list_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shopping_lists" ADD CONSTRAINT "shopping_lists_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "recipe_user_data_favorite_idx" ON "recipe_user_data" USING btree ("user_id","favorite") WHERE "recipe_user_data"."favorite";--> statement-breakpoint
CREATE INDEX "recipe_user_data_opened_idx" ON "recipe_user_data" USING btree ("user_id","last_opened_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "recipe_user_data_cooked_idx" ON "recipe_user_data" USING btree ("user_id","last_cooked_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "user_equipment_user_idx" ON "user_equipment" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_lower_uq" ON "users" USING btree (lower("email")) WHERE "users"."email" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "users_username_lower_uq" ON "users" USING btree (lower("username")) WHERE "users"."username" is not null;--> statement-breakpoint
CREATE INDEX "media_objects_uploaded_by_idx" ON "media_objects" USING btree ("uploaded_by","created_at");--> statement-breakpoint
CREATE INDEX "media_objects_status_idx" ON "media_objects" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "api_tokens_user_idx" ON "api_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "auth_identities_user_idx" ON "auth_identities" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "invitations_cookbook_idx" ON "invitations" USING btree ("cookbook_id");--> statement-breakpoint
CREATE INDEX "sessions_user_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_expires_idx" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "oauth_grants_active_uq" ON "oauth_grants" USING btree ("user_id","client_id") WHERE "oauth_grants"."revoked_at" is null;--> statement-breakpoint
CREATE INDEX "oauth_tokens_grant_idx" ON "oauth_tokens" USING btree ("grant_id");--> statement-breakpoint
CREATE INDEX "audit_events_occurred_idx" ON "audit_events" USING btree ("occurred_at");--> statement-breakpoint
CREATE INDEX "audit_events_actor_idx" ON "audit_events" USING btree ("actor_user_id","occurred_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "audit_events_target_idx" ON "audit_events" USING btree ("target_type","target_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idempotency_keys_uq" ON "idempotency_keys" USING btree ("user_id","scope","key");--> statement-breakpoint
CREATE INDEX "idempotency_keys_expires_idx" ON "idempotency_keys" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "cookbook_chapters_sort_idx" ON "cookbook_chapters" USING btree ("cookbook_id","sort_key");--> statement-breakpoint
CREATE UNIQUE INDEX "cookbook_members_one_owner_uq" ON "cookbook_members" USING btree ("cookbook_id") WHERE "cookbook_members"."role" = 'owner';--> statement-breakpoint
CREATE INDEX "cookbook_members_user_idx" ON "cookbook_members" USING btree ("user_id","cookbook_id");--> statement-breakpoint
CREATE INDEX "cookbook_recipes_recipe_idx" ON "cookbook_recipes" USING btree ("recipe_id");--> statement-breakpoint
CREATE INDEX "cookbook_recipes_sort_idx" ON "cookbook_recipes" USING btree ("cookbook_id","chapter_id","sort_key");--> statement-breakpoint
CREATE INDEX "cookbooks_owner_idx" ON "cookbooks" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "recipe_alerts_pos_idx" ON "recipe_alerts" USING btree ("recipe_id","position");--> statement-breakpoint
CREATE INDEX "recipe_ingredient_groups_pos_idx" ON "recipe_ingredient_groups" USING btree ("recipe_id","position");--> statement-breakpoint
CREATE INDEX "recipe_ingredients_pos_idx" ON "recipe_ingredients" USING btree ("recipe_id","position");--> statement-breakpoint
CREATE INDEX "recipe_ingredients_name_key_idx" ON "recipe_ingredients" USING btree ("name_key");--> statement-breakpoint
CREATE INDEX "recipe_media_pos_idx" ON "recipe_media" USING btree ("recipe_id","position");--> statement-breakpoint
CREATE INDEX "recipe_media_media_idx" ON "recipe_media" USING btree ("media_id");--> statement-breakpoint
CREATE UNIQUE INDEX "recipe_media_one_cover_uq" ON "recipe_media" USING btree ("recipe_id") WHERE "recipe_media"."role" = 'cover';--> statement-breakpoint
CREATE INDEX "recipe_phases_pos_idx" ON "recipe_phases" USING btree ("recipe_id","position");--> statement-breakpoint
CREATE INDEX "recipe_step_ingredients_step_idx" ON "recipe_step_ingredients" USING btree ("step_id","position");--> statement-breakpoint
CREATE INDEX "recipe_step_ingredients_ingredient_idx" ON "recipe_step_ingredients" USING btree ("ingredient_id");--> statement-breakpoint
CREATE INDEX "recipe_steps_pos_idx" ON "recipe_steps" USING btree ("recipe_id","position");--> statement-breakpoint
CREATE INDEX "recipe_variants_pos_idx" ON "recipe_variants" USING btree ("recipe_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "recipe_variants_one_base_uq" ON "recipe_variants" USING btree ("recipe_id") WHERE "recipe_variants"."is_base";--> statement-breakpoint
CREATE INDEX "recipes_owner_updated_idx" ON "recipes" USING btree ("owner_id","updated_at" DESC NULLS LAST) WHERE "recipes"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "recipes_search_vector_idx" ON "recipes" USING gin ("search_vector");--> statement-breakpoint
CREATE INDEX "recipes_search_text_trgm_idx" ON "recipes" USING gin ("search_text" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "recipes_tags_idx" ON "recipes" USING gin ("tags");--> statement-breakpoint
CREATE INDEX "recipes_equipment_idx" ON "recipes" USING gin ("equipment_keys");--> statement-breakpoint
CREATE INDEX "recipes_fingerprint_idx" ON "recipes" USING btree ("owner_id","content_fingerprint");--> statement-breakpoint
CREATE INDEX "recipes_source_url_idx" ON "recipes" USING btree ("owner_id","source_url_normalized");--> statement-breakpoint
CREATE INDEX "recipes_total_time_idx" ON "recipes" USING btree ("total_time_minutes");--> statement-breakpoint
CREATE INDEX "recipe_categories_category_idx" ON "recipe_categories" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "shopping_list_item_sources_item_idx" ON "shopping_list_item_sources" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "shopping_list_items_seq_idx" ON "shopping_list_items" USING btree ("list_id","change_seq");--> statement-breakpoint
CREATE INDEX "shopping_list_items_order_idx" ON "shopping_list_items" USING btree ("list_id","checked","category","sort_key");--> statement-breakpoint
CREATE INDEX "shopping_list_items_merge_idx" ON "shopping_list_items" USING btree ("list_id","name_key","merge_group") WHERE not "shopping_list_items"."checked" and "shopping_list_items"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "shopping_list_members_one_owner_uq" ON "shopping_list_members" USING btree ("list_id") WHERE "shopping_list_members"."role" = 'owner';--> statement-breakpoint
CREATE INDEX "shopping_list_members_user_idx" ON "shopping_list_members" USING btree ("user_id");