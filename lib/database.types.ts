export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      audio_categories: {
        Row: {
          created_at: string
          description: string
          id: string
          slug: string
          sort_order: number
          status: Database["public"]["Enums"]["content_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          slug: string
          sort_order?: number
          status?: Database["public"]["Enums"]["content_status"]
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          slug?: string
          sort_order?: number
          status?: Database["public"]["Enums"]["content_status"]
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      audio_files: {
        Row: {
          bytes: number | null
          created_at: string
          duration_seconds: number
          id: string
          mime: string | null
          original_name: string
          r2_key: string
          uploaded_by: string | null
        }
        Insert: {
          bytes?: number | null
          created_at?: string
          duration_seconds?: number
          id?: string
          mime?: string | null
          original_name?: string
          r2_key: string
          uploaded_by?: string | null
        }
        Update: {
          bytes?: number | null
          created_at?: string
          duration_seconds?: number
          id?: string
          mime?: string | null
          original_name?: string
          r2_key?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audio_files_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audio_progress: {
        Row: {
          completed_at: string | null
          position_seconds: number
          track_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          position_seconds?: number
          track_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          position_seconds?: number
          track_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "audio_progress_track_id_fkey"
            columns: ["track_id"]
            isOneToOne: false
            referencedRelation: "audio_tracks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audio_progress_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audio_tracks: {
        Row: {
          audio_file_id: string | null
          category_id: string
          cover_alt: string | null
          cover_key: string | null
          created_at: string
          created_by: string | null
          description: string
          duration_seconds: number
          id: string
          mime: string | null
          published_at: string | null
          r2_key: string | null
          size_bytes: number | null
          slug: string
          sort_order: number
          status: Database["public"]["Enums"]["content_status"]
          title: string
          transcript_approved_at: string | null
          transcript_approved_by: string | null
          transcript_draft_md: string | null
          transcript_md: string | null
          transcript_status: Database["public"]["Enums"]["transcript_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audio_file_id?: string | null
          category_id: string
          cover_alt?: string | null
          cover_key?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          duration_seconds?: number
          id?: string
          mime?: string | null
          published_at?: string | null
          r2_key?: string | null
          size_bytes?: number | null
          slug: string
          sort_order?: number
          status?: Database["public"]["Enums"]["content_status"]
          title: string
          transcript_approved_at?: string | null
          transcript_approved_by?: string | null
          transcript_draft_md?: string | null
          transcript_md?: string | null
          transcript_status?: Database["public"]["Enums"]["transcript_status"]
          updated_at?: string
        }
        Update: {
          audio_file_id?: string | null
          category_id?: string
          cover_alt?: string | null
          cover_key?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          duration_seconds?: number
          id?: string
          mime?: string | null
          published_at?: string | null
          r2_key?: string | null
          size_bytes?: number | null
          slug?: string
          sort_order?: number
          status?: Database["public"]["Enums"]["content_status"]
          title?: string
          transcript_approved_at?: string | null
          transcript_approved_by?: string | null
          transcript_draft_md?: string | null
          transcript_md?: string | null
          transcript_status?: Database["public"]["Enums"]["transcript_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "audio_tracks_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "audio_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audio_tracks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audio_tracks_transcript_approved_by_fkey"
            columns: ["transcript_approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_messages: {
        Row: {
          created_at: string
          email: string
          id: string
          message: string
          name: string
          read_at: string | null
          read_by: string | null
          status: Database["public"]["Enums"]["message_status"]
          topic: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          message: string
          name: string
          read_at?: string | null
          read_by?: string | null
          status?: Database["public"]["Enums"]["message_status"]
          topic: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          message?: string
          name?: string
          read_at?: string | null
          read_by?: string | null
          status?: Database["public"]["Enums"]["message_status"]
          topic?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_messages_read_by_fkey"
            columns: ["read_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      course_modules: {
        Row: {
          created_at: string
          description: string
          id: string
          sort_order: number
          status: Database["public"]["Enums"]["content_status"]
          tier_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          sort_order?: number
          status?: Database["public"]["Enums"]["content_status"]
          tier_id: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          sort_order?: number
          status?: Database["public"]["Enums"]["content_status"]
          tier_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_modules_tier_id_fkey"
            columns: ["tier_id"]
            isOneToOne: false
            referencedRelation: "tiers"
            referencedColumns: ["id"]
          },
        ]
      }
      entitlements: {
        Row: {
          granted_at: string
          granted_by: string | null
          purchase_id: string | null
          revoked_at: string | null
          source: Database["public"]["Enums"]["entitlement_src"]
          tier_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          granted_at?: string
          granted_by?: string | null
          purchase_id?: string | null
          revoked_at?: string | null
          source: Database["public"]["Enums"]["entitlement_src"]
          tier_id: string
          user_id: string
        }
        Update: {
          granted_at?: string
          granted_by?: string | null
          purchase_id?: string | null
          revoked_at?: string | null
          source?: Database["public"]["Enums"]["entitlement_src"]
          tier_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "entitlements_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entitlements_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entitlements_tier_id_fkey"
            columns: ["tier_id"]
            isOneToOne: false
            referencedRelation: "tiers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entitlements_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      image_slot_revisions: {
        Row: {
          alt: string
          asset_id: string | null
          focal_x: number
          focal_y: number
          id: number
          key: string
          page: string
          published_at: string
          published_by: string | null
        }
        ComputedFields: never
        Insert: {
          alt?: string
          asset_id?: string | null
          focal_x?: number
          focal_y?: number
          id?: number
          key: string
          page: string
          published_at?: string
          published_by?: string | null
        }
        Update: {
          alt?: string
          asset_id?: string | null
          focal_x?: number
          focal_y?: number
          id?: number
          key?: string
          page?: string
          published_at?: string
          published_by?: string | null
        }
        Relationships: []
      }
      image_slots: {
        Row: {
          created_at: string
          decorative: boolean
          draft_alt: string
          draft_asset_id: string | null
          draft_focal_x: number
          draft_focal_y: number
          key: string
          page: string
          published_alt: string
          published_asset_id: string | null
          published_at: string | null
          published_focal_x: number
          published_focal_y: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decorative?: boolean
          draft_alt?: string
          draft_asset_id?: string | null
          draft_focal_x?: number
          draft_focal_y?: number
          key: string
          page: string
          published_alt?: string
          published_asset_id?: string | null
          published_at?: string | null
          published_focal_x?: number
          published_focal_y?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          decorative?: boolean
          draft_alt?: string
          draft_asset_id?: string | null
          draft_focal_x?: number
          draft_focal_y?: number
          key?: string
          page?: string
          published_alt?: string
          published_asset_id?: string | null
          published_at?: string | null
          published_focal_x?: number
          published_focal_y?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      lesson_progress: {
        Row: {
          completed_at: string | null
          lesson_id: string
          position_seconds: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          lesson_id: string
          position_seconds?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          lesson_id?: string
          position_seconds?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_progress_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_progress_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_progress_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lessons: {
        Row: {
          audio_file_id: string | null
          created_at: string
          duration_seconds: number
          has_transcript: boolean | null
          id: string
          is_preview: boolean
          mime: string | null
          module_id: string
          published_at: string | null
          r2_key: string | null
          size_bytes: number | null
          slug: string
          sort_order: number
          status: Database["public"]["Enums"]["content_status"]
          summary: string
          tier_id: string
          title: string
          transcript_approved_at: string | null
          transcript_approved_by: string | null
          transcript_draft_md: string | null
          transcript_md: string | null
          transcript_status: Database["public"]["Enums"]["transcript_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audio_file_id?: string | null
          created_at?: string
          duration_seconds?: number
          has_transcript?: never
          id?: string
          is_preview?: boolean
          mime?: string | null
          module_id: string
          published_at?: string | null
          r2_key?: string | null
          size_bytes?: number | null
          slug: string
          sort_order?: number
          status?: Database["public"]["Enums"]["content_status"]
          summary?: string
          tier_id: string
          title: string
          transcript_approved_at?: string | null
          transcript_approved_by?: string | null
          transcript_draft_md?: string | null
          transcript_md?: string | null
          transcript_status?: Database["public"]["Enums"]["transcript_status"]
          updated_at?: string
        }
        Update: {
          audio_file_id?: string | null
          created_at?: string
          duration_seconds?: number
          has_transcript?: never
          id?: string
          is_preview?: boolean
          mime?: string | null
          module_id?: string
          published_at?: string | null
          r2_key?: string | null
          size_bytes?: number | null
          slug?: string
          sort_order?: number
          status?: Database["public"]["Enums"]["content_status"]
          summary?: string
          tier_id?: string
          title?: string
          transcript_approved_at?: string | null
          transcript_approved_by?: string | null
          transcript_draft_md?: string | null
          transcript_md?: string | null
          transcript_status?: Database["public"]["Enums"]["transcript_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lessons_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "course_modules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_tier_id_fkey"
            columns: ["tier_id"]
            isOneToOne: false
            referencedRelation: "tiers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_transcript_approved_by_fkey"
            columns: ["transcript_approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      media_assets: {
        Row: {
          bytes: number
          claimed_at: string | null
          cleaned_at: string | null
          created_at: string
          created_by: string | null
          deleted_at: string | null
          expires_at: string
          height: number | null
          id: string
          mime: string
          original_name: string
          purpose: string
          sha256: string | null
          slot_key: string | null
          status: string
          variants: Json
          width: number | null
        }
        ComputedFields: never
        Insert: {
          bytes: number
          claimed_at?: string | null
          cleaned_at?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          expires_at?: string
          height?: number | null
          id?: string
          mime: string
          original_name: string
          purpose: string
          sha256?: string | null
          slot_key?: string | null
          status?: string
          variants?: Json
          width?: number | null
        }
        Update: {
          bytes?: number
          claimed_at?: string | null
          cleaned_at?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          expires_at?: string
          height?: number | null
          id?: string
          mime?: string
          original_name?: string
          purpose?: string
          sha256?: string | null
          slot_key?: string | null
          status?: string
          variants?: Json
          width?: number | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          age_range: string | null
          avatar_url: string | null
          brought_you: string | null
          country: string | null
          created_at: string
          email: string | null
          full_name: string | null
          heard_from: string | null
          id: string
          marketing: boolean
          notes: string | null
          practice: string | null
          preferred_name: string | null
          role: Database["public"]["Enums"]["app_role"]
          stripe_customer_id: string | null
          text_size: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          age_range?: string | null
          avatar_url?: string | null
          brought_you?: string | null
          country?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          heard_from?: string | null
          id: string
          marketing?: boolean
          notes?: string | null
          practice?: string | null
          preferred_name?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          stripe_customer_id?: string | null
          text_size?: string | null
          updated_at?: string
        }
        Update: {
          age_range?: string | null
          avatar_url?: string | null
          brought_you?: string | null
          country?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          heard_from?: string | null
          id?: string
          marketing?: boolean
          notes?: string | null
          practice?: string | null
          preferred_name?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          stripe_customer_id?: string | null
          text_size?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      purchases: {
        Row: {
          amount_subtotal: number
          amount_tax: number
          amount_total: number
          created_at: string
          currency: string
          id: string
          status: Database["public"]["Enums"]["purchase_status"]
          stripe_checkout_session_id: string
          stripe_payment_intent_id: string | null
          tier_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_subtotal: number
          amount_tax?: number
          amount_total: number
          created_at?: string
          currency?: string
          id?: string
          status?: Database["public"]["Enums"]["purchase_status"]
          stripe_checkout_session_id: string
          stripe_payment_intent_id?: string | null
          tier_id: string
          user_id: string
        }
        Update: {
          amount_subtotal?: number
          amount_tax?: number
          amount_total?: number
          created_at?: string
          currency?: string
          id?: string
          status?: Database["public"]["Enums"]["purchase_status"]
          stripe_checkout_session_id?: string
          stripe_payment_intent_id?: string | null
          tier_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchases_tier_id_fkey"
            columns: ["tier_id"]
            isOneToOne: false
            referencedRelation: "tiers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchases_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      site_copy: {
        Row: {
          created_at: string
          draft_value: string | null
          key: string
          page: string
          published_at: string | null
          published_value: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          draft_value?: string | null
          key: string
          page: string
          published_at?: string | null
          published_value?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          draft_value?: string | null
          key?: string
          page?: string
          published_at?: string | null
          published_value?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "site_copy_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      site_copy_revisions: {
        Row: {
          id: number
          key: string
          page: string
          published_at: string
          published_by: string | null
          value: string | null
        }
        ComputedFields: never
        Insert: {
          id?: never
          key: string
          page: string
          published_at?: string
          published_by?: string | null
          value?: string | null
        }
        Update: {
          id?: never
          key?: string
          page?: string
          published_at?: string
          published_by?: string | null
          value?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "site_copy_revisions_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      site_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "site_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tier_prices: {
        Row: {
          created_at: string
          created_by: string | null
          currency: string
          id: string
          is_active: boolean
          stripe_price_id: string | null
          tier_id: string
          unit_amount: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          is_active?: boolean
          stripe_price_id?: string | null
          tier_id: string
          unit_amount: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          is_active?: boolean
          stripe_price_id?: string | null
          tier_id?: string
          unit_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "tier_prices_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tier_prices_tier_id_fkey"
            columns: ["tier_id"]
            isOneToOne: false
            referencedRelation: "tiers"
            referencedColumns: ["id"]
          },
        ]
      }
      tiers: {
        Row: {
          active_price_id: string | null
          created_at: string
          description_md: string
          id: string
          name: string
          slug: string
          sort_order: number
          status: Database["public"]["Enums"]["content_status"]
          stripe_product_id: string | null
          tagline: string
          theme_key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active_price_id?: string | null
          created_at?: string
          description_md?: string
          id?: string
          name: string
          slug: string
          sort_order?: number
          status?: Database["public"]["Enums"]["content_status"]
          stripe_product_id?: string | null
          tagline?: string
          theme_key: string
          updated_at?: string
        }
        Update: {
          active_price_id?: string | null
          created_at?: string
          description_md?: string
          id?: string
          name?: string
          slug?: string
          sort_order?: number
          status?: Database["public"]["Enums"]["content_status"]
          stripe_product_id?: string | null
          tagline?: string
          theme_key?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tiers_active_price_id_fkey"
            columns: ["active_price_id"]
            isOneToOne: false
            referencedRelation: "tier_prices"
            referencedColumns: ["id"]
          },
        ]
      }
      upload_tickets: {
        Row: {
          created_at: string
          created_by: string
          declared_mime: string
          declared_size: number
          expires_at: string
          id: string
          original_name: string
          r2_key: string
          upload_key: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          declared_mime: string
          declared_size: number
          expires_at?: string
          id?: string
          original_name: string
          r2_key: string
          upload_key: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          declared_mime?: string
          declared_size?: number
          expires_at?: string
          id?: string
          original_name?: string
          r2_key?: string
          upload_key?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "upload_tickets_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      lessons_public: {
        Row: {
          duration_seconds: number | null
          has_transcript: boolean | null
          id: string | null
          is_preview: boolean | null
          module_id: string | null
          published_at: string | null
          slug: string | null
          sort_order: number | null
          status: Database["public"]["Enums"]["content_status"] | null
          summary: string | null
          tier_id: string | null
          title: string | null
        }
        ComputedFields: never
        Insert: {
          duration_seconds?: number | null
          has_transcript?: boolean | null
          id?: string | null
          is_preview?: boolean | null
          module_id?: string | null
          published_at?: string | null
          slug?: string | null
          sort_order?: number | null
          status?: Database["public"]["Enums"]["content_status"] | null
          summary?: string | null
          tier_id?: string | null
          title?: string | null
        }
        Update: {
          duration_seconds?: number | null
          has_transcript?: boolean | null
          id?: string | null
          is_preview?: boolean | null
          module_id?: string | null
          published_at?: string | null
          slug?: string | null
          sort_order?: number | null
          status?: Database["public"]["Enums"]["content_status"] | null
          summary?: string | null
          tier_id?: string | null
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lessons_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "course_modules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_tier_id_fkey"
            columns: ["tier_id"]
            isOneToOne: false
            referencedRelation: "tiers"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      admin_activity: {
        Args: { before_id?: number; max_rows?: number }
        Returns: {
          action: string
          actor: string
          created_at: string
          fields: string[]
          id: number
          row_id: string
          table_name: string
        }[]
      }
      admin_activity_page: {
        Args: { before_at?: string; before_id?: number; max_rows?: number }
        Returns: {
          action: string
          actor: string
          created_at: string
          fields: string[]
          id: number
          row_id: string
          table_name: string
        }[]
      }
      admin_audio_files: {
        Args: {
          before_at?: string
          before_id?: string
          max_rows?: number
          search?: string
        }
        Returns: {
          bytes: number
          created_at: string
          duration_seconds: number
          id: string
          mime: string
          original_name: string
          uploaded_by: string
          uploader_name: string
          used_in: Json
        }[]
      }
      admin_audio_tracks: {
        Args: Record<PropertyKey, never>
        Returns: {
          audio_file_id: string | null
          category_id: string
          cover_alt: string | null
          cover_key: string | null
          created_at: string
          created_by: string | null
          description: string
          duration_seconds: number
          id: string
          mime: string | null
          published_at: string | null
          r2_key: string | null
          size_bytes: number | null
          slug: string
          sort_order: number
          status: Database["public"]["Enums"]["content_status"]
          title: string
          transcript_approved_at: string | null
          transcript_approved_by: string | null
          transcript_draft_md: string | null
          transcript_md: string | null
          transcript_status: Database["public"]["Enums"]["transcript_status"]
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "audio_tracks"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_image_history: {
        Args: { slot_key: string }
        Returns: {
          asset_id: string
          alt: string
          focal_x: number
          focal_y: number
          original_name: string
          published_at: string
          published_by_name: string
          width: number
        }[]
      }
      admin_image_slots: {
        Args: Record<PropertyKey, never>
        Returns: {
          draft_alt: string
          draft_asset_id: string | null
          draft_focal_x: number
          draft_focal_y: number
          draft_width: number | null
          key: string
          page: string
          published_alt: string
          published_asset_id: string | null
          published_at: string | null
          published_focal_x: number
          published_focal_y: number
          published_width: number | null
          updated_at: string
          updated_by_name: string
        }[]
      }
      admin_lessons: {
        Args: Record<PropertyKey, never>
        Returns: {
          audio_file_id: string | null
          created_at: string
          duration_seconds: number
          has_transcript: boolean | null
          id: string
          is_preview: boolean
          mime: string | null
          module_id: string
          published_at: string | null
          r2_key: string | null
          size_bytes: number | null
          slug: string
          sort_order: number
          status: Database["public"]["Enums"]["content_status"]
          summary: string
          tier_id: string
          title: string
          transcript_approved_at: string | null
          transcript_approved_by: string | null
          transcript_draft_md: string | null
          transcript_md: string | null
          transcript_status: Database["public"]["Enums"]["transcript_status"]
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "lessons"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_site_copy: {
        Args: { copy_page: string }
        Returns: {
          draft_value: string
          key: string
          page: string
          published_at: string
          published_value: string
          updated_at: string
          updated_by: string
        }[]
      }
      approve_transcript: {
        Args: { item: string; kind: string; version: string }
        Returns: string
      }
      claim_image_upload: {
        Args: { asset: string }
        Returns: {
          bytes: number
          mime: string
          purpose: string
          slot_key: string | null
        }[]
      }
      claim_upload_ticket: {
        Args: { ticket: string }
        Returns: {
          declared_mime: string
          declared_size: number
          original_name: string
          r2_key: string
        }[]
      }
      delete_image_asset: { Args: { asset: string }; Returns: undefined }
      discard_image_draft: { Args: { slot_key: string }; Returns: boolean }
      discard_page: { Args: { copy_page: string }; Returns: string[] }
      discard_transcript: {
        Args: { item: string; kind: string; version: string }
        Returns: string
      }
      end_sessions: { Args: { target: string }; Returns: number }
      lesson_transcript: { Args: { lesson: string }; Returns: string }
      merge_site_setting: {
        Args: { patch: Json; setting: string }
        Returns: undefined
      }
      note_staff_device: { Args: { fingerprint: string }; Returns: string }
      playback_key: {
        Args: { item: string; kind: string }
        Returns: {
          allowed: boolean
          object_key: string
        }[]
      }
      publish_page: { Args: { copy_page: string }; Returns: string[] }
      published_images: {
        Args: Record<PropertyKey, never>
        Returns: {
          alt: string
          asset_id: string
          focal_x: number
          focal_y: number
          key: string
          page: string
          width: number
        }[]
      }
      rate_limit_hit: {
        Args: { key: string; max: number; window_seconds: number }
        Returns: boolean
      }
      record_audio_file: {
        Args: {
          file_bytes: number
          file_mime: string
          seconds: number
          ticket: string
        }
        Returns: string
      }
      remove_staff: { Args: { target: string }; Returns: undefined }
      reorder_content: {
        Args: { kind: string; moved: string; target: string }
        Returns: undefined
      }
      restore_revision: { Args: { revision: number }; Returns: string }
      save_image_draft: {
        Args: {
          alt: string
          asset: string | null
          decorative: boolean
          focal_x: number
          focal_y: number
          slot_key: string
          slot_page: string
        }
        Returns: string
      }
      save_copy_draft: {
        Args: {
          copy_key: string
          copy_page: string
          expected: string
          value: string
        }
        Returns: string
      }
      session_started_at: { Args: Record<PropertyKey, never>; Returns: string }
      set_role: {
        Args: {
          new_role: Database["public"]["Enums"]["app_role"]
          target: string
        }
        Returns: undefined
      }
      set_tier_price: {
        Args: { amount: number; tier: string }
        Returns: undefined
      }
      tier_addresses: { Args: Record<PropertyKey, never>; Returns: string[] }
    }
    Enums: {
      app_role: "member" | "assistant" | "owner"
      content_status: "draft" | "published" | "archived"
      entitlement_src: "purchase" | "manual_grant"
      message_status: "new" | "read" | "archived"
      purchase_status: "pending" | "paid" | "disputed" | "reversed"
      transcript_status: "none" | "processing" | "draft" | "approved" | "failed"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["member", "assistant", "owner"],
      content_status: ["draft", "published", "archived"],
      entitlement_src: ["purchase", "manual_grant"],
      message_status: ["new", "read", "archived"],
      purchase_status: ["pending", "paid", "disputed", "reversed"],
      transcript_status: ["none", "processing", "draft", "approved", "failed"],
    },
  },
} as const
