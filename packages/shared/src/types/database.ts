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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      app_page_settings: {
        Row: {
          created_at: string
          page_key: string
          settings: NonNullable<Json>
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          page_key: string
          settings?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          page_key?: string
          settings?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "app_page_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dashboard_announcements: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          ends_at: string | null
          id: string
          is_active: boolean
          is_pinned: boolean
          priority: string
          scope: string
          starts_at: string | null
          store_id: string | null
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          is_active?: boolean
          is_pinned?: boolean
          priority?: string
          scope?: string
          starts_at?: string | null
          store_id?: string | null
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          is_active?: boolean
          is_pinned?: boolean
          priority?: string
          scope?: string
          starts_at?: string | null
          store_id?: string | null
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dashboard_announcements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dashboard_announcements_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "store_profiles"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "dashboard_announcements_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      document_categories: {
        Row: {
          created_at: string
          id: string
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      documents: {
        Row: {
          category_id: string | null
          created_at: string
          created_by: string | null
          file_id: string
          id: string
          is_active: boolean
          notes: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          file_id: string
          id?: string
          is_active?: boolean
          notes?: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          file_id?: string
          id?: string
          is_active?: boolean
          notes?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "document_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_file_id_fkey"
            columns: ["file_id"]
            isOneToOne: false
            referencedRelation: "stored_files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ekta_service_groups: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          name: string
          sort_order: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ekta_service_groups_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ekta_service_groups_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ekta_services: {
        Row: {
          created_at: string
          created_by: string | null
          group_id: string
          id: string
          is_active: boolean
          name: string
          price: number
          product_code: string
          regulation_file_id: string | null
          sort_order: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          group_id: string
          id?: string
          is_active?: boolean
          name: string
          price: number
          product_code: string
          regulation_file_id?: string | null
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          group_id?: string
          id?: string
          is_active?: boolean
          name?: string
          price?: number
          product_code?: string
          regulation_file_id?: string | null
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ekta_services_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ekta_services_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "ekta_service_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ekta_services_regulation_file_id_fkey"
            columns: ["regulation_file_id"]
            isOneToOne: false
            referencedRelation: "stored_files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ekta_services_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_profiles: {
        Row: {
          birth_date: string | null
          created_at: string
          employment_rate: number
          first_name: string
          hired_at: string | null
          is_part_time: boolean
          last_name: string
          phone: string | null
          position_id: string | null
          profile_id: string
          residential_address: string | null
          store_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          birth_date?: string | null
          created_at?: string
          employment_rate?: number
          first_name?: string
          hired_at?: string | null
          is_part_time?: boolean
          last_name?: string
          phone?: string | null
          position_id?: string | null
          profile_id: string
          residential_address?: string | null
          store_id?: string | null
          updated_at?: string
        }
        Update: {
          birth_date?: string | null
          created_at?: string
          employment_rate?: number
          first_name?: string
          hired_at?: string | null
          is_part_time?: boolean
          last_name?: string
          phone?: string | null
          position_id?: string | null
          profile_id?: string
          residential_address?: string | null
          store_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_profiles_position_id_fkey"
            columns: ["position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_profiles_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_profiles_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "store_profiles"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      instruction_categories: {
        Row: {
          created_at: string
          id: string
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      instructions: {
        Row: {
          category_id: string | null
          created_at: string
          created_by: string | null
          file_id: string
          id: string
          is_active: boolean
          notes: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          file_id: string
          id?: string
          is_active?: boolean
          notes?: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          file_id?: string
          id?: string
          is_active?: boolean
          notes?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "instructions_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "instruction_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "instructions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "instructions_file_id_fkey"
            columns: ["file_id"]
            isOneToOne: false
            referencedRelation: "stored_files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "instructions_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      motivations: {
        Row: {
          created_at: string
          created_by: string | null
          file_id: string
          id: string
          is_active: boolean
          notes: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          file_id: string
          id?: string
          is_active?: boolean
          notes?: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          file_id?: string
          id?: string
          is_active?: boolean
          notes?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "motivations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "motivations_file_id_fkey"
            columns: ["file_id"]
            isOneToOne: false
            referencedRelation: "stored_files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "motivations_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          created_at: string
          employee_id: string
          id: string
          order_number: string
          status: string
          store_id: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          employee_id: string
          id?: string
          order_number: string
          status?: string
          store_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          employee_id?: string
          id?: string
          order_number?: string
          status?: string
          store_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employee_profiles"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "orders_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "store_profiles"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      positions: {
        Row: {
          created_at: string
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          full_name: string | null
          id: string
          is_active: boolean
          role: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          full_name?: string | null
          id: string
          is_active?: boolean
          role?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          is_active?: boolean
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      promo_categories: {
        Row: {
          created_at: string
          id: string
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      promo_files: {
        Row: {
          created_at: string
          file_id: string
          id: string
          promo_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_id: string
          id?: string
          promo_id: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          file_id?: string
          id?: string
          promo_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "promo_files_file_id_fkey"
            columns: ["file_id"]
            isOneToOne: false
            referencedRelation: "stored_files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promo_files_promo_id_fkey"
            columns: ["promo_id"]
            isOneToOne: false
            referencedRelation: "promos"
            referencedColumns: ["id"]
          },
        ]
      }
      promo_table_rows: {
        Row: {
          cells: NonNullable<Json>
          created_at: string
          id: string
          row_color: string
          row_index: number
          search_text: string
          sheet_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cells?: NonNullable<Json>
          created_at?: string
          id?: string
          row_color?: string
          row_index: number
          search_text?: string
          sheet_id: string
          updated_at?: string
        }
        Update: {
          cells?: NonNullable<Json>
          created_at?: string
          id?: string
          row_color?: string
          row_index?: number
          search_text?: string
          sheet_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "promo_table_rows_sheet_id_fkey"
            columns: ["sheet_id"]
            isOneToOne: false
            referencedRelation: "promo_table_sheets"
            referencedColumns: ["id"]
          },
        ]
      }
      promo_table_sheets: {
        Row: {
          column_styles: NonNullable<Json>
          columns: NonNullable<Json>
          created_at: string
          created_by: string | null
          id: string
          name: string
          row_count: number
          sort_order: number
          source_file_id: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          column_styles?: NonNullable<Json>
          columns?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          row_count?: number
          sort_order?: number
          source_file_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          column_styles?: NonNullable<Json>
          columns?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          row_count?: number
          sort_order?: number
          source_file_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "promo_table_sheets_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promo_table_sheets_source_file_id_fkey"
            columns: ["source_file_id"]
            isOneToOne: false
            referencedRelation: "stored_files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promo_table_sheets_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      promos: {
        Row: {
          category_id: string | null
          created_at: string
          created_by: string | null
          description: string
          ends_at: string | null
          id: string
          is_active: boolean
          starts_at: string | null
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          ends_at?: string | null
          id?: string
          is_active?: boolean
          starts_at?: string | null
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          ends_at?: string | null
          id?: string
          is_active?: boolean
          starts_at?: string | null
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "promos_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "promo_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promos_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rating_employee_plan_allocations: {
        Row: {
          created_at: string
          created_by: string | null
          employee_id: string
          employment_rate: number
          id: string
          is_part_time: boolean | null
          manual_plan_amount: number | null
          notes: string
          period_month: string
          salary_tier: string | null
          store_id: string
          updated_at: string
          updated_by: string | null
          working_days: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          employee_id: string
          employment_rate?: number
          id?: string
          is_part_time?: boolean | null
          manual_plan_amount?: number | null
          notes?: string
          period_month: string
          salary_tier?: string | null
          store_id: string
          updated_at?: string
          updated_by?: string | null
          working_days?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          employee_id?: string
          employment_rate?: number
          id?: string
          is_part_time?: boolean | null
          manual_plan_amount?: number | null
          notes?: string
          period_month?: string
          salary_tier?: string | null
          store_id?: string
          updated_at?: string
          updated_by?: string | null
          working_days?: number
        }
        Relationships: [
          {
            foreignKeyName: "rating_employee_plan_allocations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rating_employee_plan_allocations_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employee_profiles"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "rating_employee_plan_allocations_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "store_profiles"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "rating_employee_plan_allocations_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rating_metrics: {
        Row: {
          created_at: string
          has_target: boolean
          higher_is_better: boolean
          id: string
          is_active: boolean
          name: string
          scope: string
          sort_order: number
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          has_target?: boolean
          higher_is_better?: boolean
          id?: string
          is_active?: boolean
          name: string
          scope?: string
          sort_order?: number
          unit?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          has_target?: boolean
          higher_is_better?: boolean
          id?: string
          is_active?: boolean
          name?: string
          scope?: string
          sort_order?: number
          unit?: string
          updated_at?: string
        }
        Relationships: []
      }
      rating_monthly_plan_shares: {
        Row: {
          category_shares: NonNullable<Json>
          created_at: string
          created_by: string | null
          period_month: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          category_shares?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          period_month: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category_shares?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          period_month?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rating_monthly_plan_shares_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rating_monthly_plan_shares_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rating_motivation_boards: {
        Row: {
          audience: string
          columns: NonNullable<Json>
          created_at: string
          created_by: string | null
          id: string
          is_monthly_summary: boolean
          label: string
          notes: string
          period_month: string
          prize_cutoff_numeric: number | null
          prize_cutoff_value: string
          prize_places_count: number | null
          prize_reward_summary: string
          program_name: string
          snapshot_date: string
          sort_order: number
          source_file_name: string
          title: string
          total_participants: number
          updated_at: string
          updated_by: string | null
          visible_to_employees: boolean
        }
        ComputedFields: never
        Insert: {
          audience?: string
          columns?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          is_monthly_summary?: boolean
          label?: string
          notes?: string
          period_month: string
          prize_cutoff_numeric?: number | null
          prize_cutoff_value?: string
          prize_places_count?: number | null
          prize_reward_summary?: string
          program_name: string
          snapshot_date: string
          sort_order?: number
          source_file_name?: string
          title: string
          total_participants?: number
          updated_at?: string
          updated_by?: string | null
          visible_to_employees?: boolean
        }
        Update: {
          audience?: string
          columns?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          is_monthly_summary?: boolean
          label?: string
          notes?: string
          period_month?: string
          prize_cutoff_numeric?: number | null
          prize_cutoff_value?: string
          prize_places_count?: number | null
          prize_reward_summary?: string
          program_name?: string
          snapshot_date?: string
          sort_order?: number
          source_file_name?: string
          title?: string
          total_participants?: number
          updated_at?: string
          updated_by?: string | null
          visible_to_employees?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "rating_motivation_boards_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rating_motivation_boards_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rating_motivation_entries: {
        Row: {
          board_id: string
          canonical_store_key: string
          cells: NonNullable<Json>
          created_at: string
          employee_id: string | null
          employee_name: string
          id: string
          is_winner: boolean
          primary_numeric: number | null
          primary_value: string
          rank_label: string
          rank_position: number | null
          reward_text: string
          sort_order: number
          store_id: string | null
          store_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          board_id: string
          canonical_store_key?: string
          cells?: NonNullable<Json>
          created_at?: string
          employee_id?: string | null
          employee_name?: string
          id?: string
          is_winner?: boolean
          primary_numeric?: number | null
          primary_value?: string
          rank_label?: string
          rank_position?: number | null
          reward_text?: string
          sort_order?: number
          store_id?: string | null
          store_name?: string
          updated_at?: string
        }
        Update: {
          board_id?: string
          canonical_store_key?: string
          cells?: NonNullable<Json>
          created_at?: string
          employee_id?: string | null
          employee_name?: string
          id?: string
          is_winner?: boolean
          primary_numeric?: number | null
          primary_value?: string
          rank_label?: string
          rank_position?: number | null
          reward_text?: string
          sort_order?: number
          store_id?: string | null
          store_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rating_motivation_entries_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "rating_motivation_boards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rating_motivation_entries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employee_profiles"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "rating_motivation_entries_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "store_profiles"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      rating_motivation_program_logs: {
        Row: {
          created_at: string
          employee_id: string | null
          id: string
          item_key: string
          note: string
          program_id: string
          quantity: number
          store_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          employee_id?: string | null
          id?: string
          item_key?: string
          note?: string
          program_id: string
          quantity?: number
          store_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          employee_id?: string | null
          id?: string
          item_key?: string
          note?: string
          program_id?: string
          quantity?: number
          store_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rating_motivation_program_logs_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employee_profiles"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "rating_motivation_program_logs_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "rating_motivation_programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rating_motivation_program_logs_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "store_profiles"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "rating_motivation_program_logs_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rating_motivation_programs: {
        Row: {
          allow_employee_self_entry: boolean
          config: NonNullable<Json>
          created_at: string
          created_by: string | null
          description: string
          ends_at: string | null
          id: string
          is_active: boolean
          mechanic_type: string
          participant_tiers: string[]
          period_month: string
          scope: string
          sort_order: number
          starts_at: string | null
          store_id: string | null
          tax_mode: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          allow_employee_self_entry?: boolean
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          description?: string
          ends_at?: string | null
          id?: string
          is_active?: boolean
          mechanic_type: string
          participant_tiers?: string[]
          period_month: string
          scope?: string
          sort_order?: number
          starts_at?: string | null
          store_id?: string | null
          tax_mode?: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          allow_employee_self_entry?: boolean
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          description?: string
          ends_at?: string | null
          id?: string
          is_active?: boolean
          mechanic_type?: string
          participant_tiers?: string[]
          period_month?: string
          scope?: string
          sort_order?: number
          starts_at?: string | null
          store_id?: string | null
          tax_mode?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rating_motivation_programs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rating_motivation_programs_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "store_profiles"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "rating_motivation_programs_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rating_motivations: {
        Row: {
          comment: string
          created_at: string
          created_by: string | null
          employee_id: string | null
          id: string
          progress_text: string
          reward_text: string
          snapshot_id: string
          sort_order: number
          status: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          comment?: string
          created_at?: string
          created_by?: string | null
          employee_id?: string | null
          id?: string
          progress_text?: string
          reward_text?: string
          snapshot_id: string
          sort_order?: number
          status?: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          comment?: string
          created_at?: string
          created_by?: string | null
          employee_id?: string | null
          id?: string
          progress_text?: string
          reward_text?: string
          snapshot_id?: string
          sort_order?: number
          status?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rating_motivations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rating_motivations_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employee_profiles"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "rating_motivations_snapshot_id_fkey"
            columns: ["snapshot_id"]
            isOneToOne: false
            referencedRelation: "rating_snapshots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rating_motivations_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rating_network_nps_entries: {
        Row: {
          canonical_key: string
          created_at: string
          created_by: string | null
          detractors_count: number | null
          id: string
          is_monthly_summary: boolean
          label: string
          loyalty_checks: number | null
          loyalty_share_percent: number | null
          nps_percent: number | null
          passives_count: number | null
          period_month: string
          promoters_count: number | null
          region_name: string
          response_share_percent: number | null
          row_kind: string
          snapshot_date: string
          sort_order: number
          store_id: string | null
          store_name: string
          total_checks: number | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          canonical_key: string
          created_at?: string
          created_by?: string | null
          detractors_count?: number | null
          id?: string
          is_monthly_summary?: boolean
          label?: string
          loyalty_checks?: number | null
          loyalty_share_percent?: number | null
          nps_percent?: number | null
          passives_count?: number | null
          period_month: string
          promoters_count?: number | null
          region_name?: string
          response_share_percent?: number | null
          row_kind?: string
          snapshot_date: string
          sort_order?: number
          store_id?: string | null
          store_name: string
          total_checks?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          canonical_key?: string
          created_at?: string
          created_by?: string | null
          detractors_count?: number | null
          id?: string
          is_monthly_summary?: boolean
          label?: string
          loyalty_checks?: number | null
          loyalty_share_percent?: number | null
          nps_percent?: number | null
          passives_count?: number | null
          period_month?: string
          promoters_count?: number | null
          region_name?: string
          response_share_percent?: number | null
          row_kind?: string
          snapshot_date?: string
          sort_order?: number
          store_id?: string | null
          store_name?: string
          total_checks?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rating_network_nps_entries_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rating_network_nps_entries_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "store_profiles"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "rating_network_nps_entries_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rating_nps_entries: {
        Row: {
          comment: string
          created_at: string
          created_by: string | null
          detractors_count: number | null
          employee_id: string | null
          id: string
          loyalty_checks: number | null
          loyalty_share_percent: number | null
          nps_percent: number | null
          passives_count: number | null
          promoters_count: number | null
          response_share_percent: number | null
          snapshot_id: string
          total_checks: number | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          comment?: string
          created_at?: string
          created_by?: string | null
          detractors_count?: number | null
          employee_id?: string | null
          id?: string
          loyalty_checks?: number | null
          loyalty_share_percent?: number | null
          nps_percent?: number | null
          passives_count?: number | null
          promoters_count?: number | null
          response_share_percent?: number | null
          snapshot_id: string
          total_checks?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          comment?: string
          created_at?: string
          created_by?: string | null
          detractors_count?: number | null
          employee_id?: string | null
          id?: string
          loyalty_checks?: number | null
          loyalty_share_percent?: number | null
          nps_percent?: number | null
          passives_count?: number | null
          promoters_count?: number | null
          response_share_percent?: number | null
          snapshot_id?: string
          total_checks?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rating_nps_entries_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rating_nps_entries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employee_profiles"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "rating_nps_entries_snapshot_id_fkey"
            columns: ["snapshot_id"]
            isOneToOne: false
            referencedRelation: "rating_snapshots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rating_nps_entries_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rating_plan_actuals: {
        Row: {
          actual_amount: number
          bopis_amount: number
          category_id: string
          created_at: string
          created_by: string | null
          employee_id: string | null
          id: string
          snapshot_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          actual_amount?: number
          bopis_amount?: number
          category_id: string
          created_at?: string
          created_by?: string | null
          employee_id?: string | null
          id?: string
          snapshot_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          actual_amount?: number
          bopis_amount?: number
          category_id?: string
          created_at?: string
          created_by?: string | null
          employee_id?: string | null
          id?: string
          snapshot_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rating_plan_actuals_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "rating_plan_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rating_plan_actuals_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rating_plan_actuals_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employee_profiles"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "rating_plan_actuals_snapshot_id_fkey"
            columns: ["snapshot_id"]
            isOneToOne: false
            referencedRelation: "rating_snapshots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rating_plan_actuals_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rating_plan_categories: {
        Row: {
          created_at: string
          default_share_percent: number
          id: string
          is_active: boolean
          name: string
          parent_category_id: string | null
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_share_percent?: number
          id?: string
          is_active?: boolean
          name: string
          parent_category_id?: string | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          default_share_percent?: number
          id?: string
          is_active?: boolean
          name?: string
          parent_category_id?: string | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rating_plan_categories_parent_category_id_fkey"
            columns: ["parent_category_id"]
            isOneToOne: false
            referencedRelation: "rating_plan_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      rating_snapshots: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_monthly_summary: boolean
          label: string
          notes: string
          period_month: string
          snapshot_date: string
          store_id: string
          updated_at: string
          updated_by: string | null
          worked_days: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_monthly_summary?: boolean
          label: string
          notes?: string
          period_month: string
          snapshot_date: string
          store_id: string
          updated_at?: string
          updated_by?: string | null
          worked_days?: number | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_monthly_summary?: boolean
          label?: string
          notes?: string
          period_month?: string
          snapshot_date?: string
          store_id?: string
          updated_at?: string
          updated_by?: string | null
          worked_days?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "rating_snapshots_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rating_snapshots_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "store_profiles"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "rating_snapshots_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rating_store_plans: {
        Row: {
          category_shares: NonNullable<Json>
          created_at: string
          created_by: string | null
          days_in_month: number | null
          id: string
          notes: string
          period_month: string
          store_id: string
          total_plan_amount: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          category_shares?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          days_in_month?: number | null
          id?: string
          notes?: string
          period_month: string
          store_id: string
          total_plan_amount?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category_shares?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          days_in_month?: number | null
          id?: string
          notes?: string
          period_month?: string
          store_id?: string
          total_plan_amount?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rating_store_plans_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rating_store_plans_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "store_profiles"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "rating_store_plans_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rating_values: {
        Row: {
          actual_value: number
          comment: string
          created_at: string
          created_by: string | null
          employee_id: string | null
          id: string
          metric_id: string
          snapshot_id: string
          target_value: number | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          actual_value: number
          comment?: string
          created_at?: string
          created_by?: string | null
          employee_id?: string | null
          id?: string
          metric_id: string
          snapshot_id: string
          target_value?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          actual_value?: number
          comment?: string
          created_at?: string
          created_by?: string | null
          employee_id?: string | null
          id?: string
          metric_id?: string
          snapshot_id?: string
          target_value?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rating_values_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rating_values_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employee_profiles"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "rating_values_metric_id_fkey"
            columns: ["metric_id"]
            isOneToOne: false
            referencedRelation: "rating_metrics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rating_values_snapshot_id_fkey"
            columns: ["snapshot_id"]
            isOneToOne: false
            referencedRelation: "rating_snapshots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rating_values_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      setup_package_tasks: {
        Row: {
          created_at: string
          package_id: string
          task_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          package_id: string
          task_id: string
        }
        Update: {
          created_at?: string
          package_id?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "setup_package_tasks_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "setup_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "setup_package_tasks_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "setup_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      setup_packages: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          name: string
          price_label: string
          sort_order: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name: string
          price_label?: string
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name?: string
          price_label?: string
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "setup_packages_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "setup_packages_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      setup_tasks: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          instructions: string
          is_active: boolean
          sort_order: number
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          instructions?: string
          is_active?: boolean
          sort_order?: number
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          instructions?: string
          is_active?: boolean
          sort_order?: number
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "setup_tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "setup_tasks_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      store_profiles: {
        Row: {
          address: string | null
          corporate_phone: string | null
          created_at: string
          opened_at: string | null
          profile_id: string
          store_name: string
          updated_at: string
          work_phone: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          corporate_phone?: string | null
          created_at?: string
          opened_at?: string | null
          profile_id: string
          store_name: string
          updated_at?: string
          work_phone?: string | null
        }
        Update: {
          address?: string | null
          corporate_phone?: string | null
          created_at?: string
          opened_at?: string | null
          profile_id?: string
          store_name?: string
          updated_at?: string
          work_phone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "store_profiles_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      stored_files: {
        Row: {
          created_at: string
          id: string
          mime_type: string
          original_name: string
          size_bytes: number
          storage_bucket: string
          storage_key: string
          storage_provider: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          mime_type: string
          original_name: string
          size_bytes: number
          storage_bucket: string
          storage_key: string
          storage_provider?: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          mime_type?: string
          original_name?: string
          size_bytes?: number
          storage_bucket?: string
          storage_key?: string
          storage_provider?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stored_files_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      warranty_price_list_rows: {
        Row: {
          cells: NonNullable<Json>
          created_at: string
          id: string
          row_index: number
          search_text: string
          updated_at: string
          warranty_id: string
        }
        ComputedFields: never
        Insert: {
          cells?: NonNullable<Json>
          created_at?: string
          id?: string
          row_index: number
          search_text?: string
          updated_at?: string
          warranty_id: string
        }
        Update: {
          cells?: NonNullable<Json>
          created_at?: string
          id?: string
          row_index?: number
          search_text?: string
          updated_at?: string
          warranty_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "warranty_price_list_rows_warranty_id_fkey"
            columns: ["warranty_id"]
            isOneToOne: false
            referencedRelation: "warranty_protections"
            referencedColumns: ["id"]
          },
        ]
      }
      warranty_price_lists: {
        Row: {
          columns: NonNullable<Json>
          created_at: string
          row_count: number
          sheet_name: string
          source_file_name: string
          updated_at: string
          updated_by: string | null
          warranty_id: string
        }
        ComputedFields: never
        Insert: {
          columns?: NonNullable<Json>
          created_at?: string
          row_count?: number
          sheet_name?: string
          source_file_name?: string
          updated_at?: string
          updated_by?: string | null
          warranty_id: string
        }
        Update: {
          columns?: NonNullable<Json>
          created_at?: string
          row_count?: number
          sheet_name?: string
          source_file_name?: string
          updated_at?: string
          updated_by?: string | null
          warranty_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "warranty_price_lists_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warranty_price_lists_warranty_id_fkey"
            columns: ["warranty_id"]
            isOneToOne: true
            referencedRelation: "warranty_protections"
            referencedColumns: ["id"]
          },
        ]
      }
      warranty_protections: {
        Row: {
          claims_limit: string | null
          created_at: string
          created_by: string | null
          description: string
          id: string
          is_active: boolean
          memo_file_id: string | null
          name: string
          percent: number | null
          pricing_type: string
          sort_order: number
          term: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          claims_limit?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          is_active?: boolean
          memo_file_id?: string | null
          name: string
          percent?: number | null
          pricing_type?: string
          sort_order?: number
          term?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          claims_limit?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          is_active?: boolean
          memo_file_id?: string | null
          name?: string
          percent?: number | null
          pricing_type?: string
          sort_order?: number
          term?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "warranty_protections_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warranty_protections_memo_file_id_fkey"
            columns: ["memo_file_id"]
            isOneToOne: false
            referencedRelation: "stored_files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warranty_protections_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
