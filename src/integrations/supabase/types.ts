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
      audit_logs: {
        Row: {
          action: string
          actor_email: string | null
          actor_role: string
          actor_uid: string | null
          created_at: string
          id: string
          owner_id: string
          payload_digest: string
          summary: string
          target_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_email?: string | null
          actor_role?: string
          actor_uid?: string | null
          created_at?: string
          id?: string
          owner_id: string
          payload_digest: string
          summary: string
          target_id: string
        }
        Update: {
          action?: string
          actor_email?: string | null
          actor_role?: string
          actor_uid?: string | null
          created_at?: string
          id?: string
          owner_id?: string
          payload_digest?: string
          summary?: string
          target_id?: string
        }
        Relationships: []
      }
      borrower_pii: {
        Row: {
          created_at: string
          encrypted_payload: string
          iv: string
          key_fingerprint: string
          kyc_status: string
          loan_id: string
          masked_national_id: string
          masked_phone: string
          owner_agent_id: string | null
          owner_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          encrypted_payload: string
          iv: string
          key_fingerprint: string
          kyc_status?: string
          loan_id: string
          masked_national_id?: string
          masked_phone?: string
          owner_agent_id?: string | null
          owner_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          encrypted_payload?: string
          iv?: string
          key_fingerprint?: string
          kyc_status?: string
          loan_id?: string
          masked_national_id?: string
          masked_phone?: string
          owner_agent_id?: string | null
          owner_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "borrower_pii_loan_id_fkey"
            columns: ["loan_id"]
            isOneToOne: true
            referencedRelation: "loans"
            referencedColumns: ["id"]
          },
        ]
      }
      device_tests: {
        Row: {
          action: string
          assigned_agent_id: string | null
          created_at: string
          device_id: string
          evidence: NonNullable<Json>
          id: string
          owner_id: string
          reason: string
          result: string
        }
        ComputedFields: never
        Insert: {
          action: string
          assigned_agent_id?: string | null
          created_at?: string
          device_id: string
          evidence?: NonNullable<Json>
          id?: string
          owner_id: string
          reason: string
          result: string
        }
        Update: {
          action?: string
          assigned_agent_id?: string | null
          created_at?: string
          device_id?: string
          evidence?: NonNullable<Json>
          id?: string
          owner_id?: string
          reason?: string
          result?: string
        }
        Relationships: [
          {
            foreignKeyName: "device_tests_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
        ]
      }
      devices: {
        Row: {
          apns_device_token: string | null
          apns_push_magic: string | null
          apple_lost_mode_active: boolean
          assigned_agent_id: string | null
          auto_lock_enabled: boolean
          created_at: string
          enforcement_mode: string
          enrollment_status: string
          grace_hours: number
          id: string
          imei_last4: string
          last_seen: string | null
          lease_seq: number
          loan_id: string
          mdm_enrollment_id: string | null
          mode: string
          model: string
          owner_id: string
          paid_until: string | null
          platform: string
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          apns_device_token?: string | null
          apns_push_magic?: string | null
          apple_lost_mode_active?: boolean
          assigned_agent_id?: string | null
          auto_lock_enabled?: boolean
          created_at?: string
          enforcement_mode?: string
          enrollment_status?: string
          grace_hours?: number
          id?: string
          imei_last4?: string
          last_seen?: string | null
          lease_seq?: number
          loan_id: string
          mdm_enrollment_id?: string | null
          mode?: string
          model: string
          owner_id: string
          paid_until?: string | null
          platform?: string
          state?: string
          updated_at?: string
        }
        Update: {
          apns_device_token?: string | null
          apns_push_magic?: string | null
          apple_lost_mode_active?: boolean
          assigned_agent_id?: string | null
          auto_lock_enabled?: boolean
          created_at?: string
          enforcement_mode?: string
          enrollment_status?: string
          grace_hours?: number
          id?: string
          imei_last4?: string
          last_seen?: string | null
          lease_seq?: number
          loan_id?: string
          mdm_enrollment_id?: string | null
          mode?: string
          model?: string
          owner_id?: string
          paid_until?: string | null
          platform?: string
          state?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "devices_loan_id_fkey"
            columns: ["loan_id"]
            isOneToOne: true
            referencedRelation: "loans"
            referencedColumns: ["id"]
          },
        ]
      }
      dpc_device_commands: {
        Row: {
          acknowledged_at: string | null
          action: string
          created_at: string
          delivered_at: string | null
          detail: string
          device_id: string
          expires_at_ms: number
          id: string
          issued_at_ms: number
          issued_by_uid: string
          lease_until_ms: number
          outcome: string | null
          reason: string
          seq: number
          signature_hex: string
          state: string
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string | null
          action: string
          created_at?: string
          delivered_at?: string | null
          detail?: string
          device_id: string
          expires_at_ms: number
          id?: string
          issued_at_ms: number
          issued_by_uid: string
          lease_until_ms?: number
          outcome?: string | null
          reason: string
          seq: number
          signature_hex: string
          state?: string
        }
        Update: {
          acknowledged_at?: string | null
          action?: string
          created_at?: string
          delivered_at?: string | null
          detail?: string
          device_id?: string
          expires_at_ms?: number
          id?: string
          issued_at_ms?: number
          issued_by_uid?: string
          lease_until_ms?: number
          outcome?: string | null
          reason?: string
          seq?: number
          signature_hex?: string
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "dpc_device_commands_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "dpc_devices"
            referencedColumns: ["device_id"]
          },
        ]
      }
      dpc_devices: {
        Row: {
          android_version: string
          api_token_hash: string
          app_version: string
          battery_pct: number | null
          device_id: string
          enrolled_at: string
          last_command_id: string | null
          last_seen_at: string
          model: string
          next_command_seq: number
          status: string
        }
        ComputedFields: never
        Insert: {
          android_version?: string
          api_token_hash: string
          app_version?: string
          battery_pct?: number | null
          device_id: string
          enrolled_at?: string
          last_command_id?: string | null
          last_seen_at?: string
          model?: string
          next_command_seq?: number
          status?: string
        }
        Update: {
          android_version?: string
          api_token_hash?: string
          app_version?: string
          battery_pct?: number | null
          device_id?: string
          enrolled_at?: string
          last_command_id?: string | null
          last_seen_at?: string
          model?: string
          next_command_seq?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "dpc_devices_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: true
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
        ]
      }
      dpc_enrollment_tokens: {
        Row: {
          consumed_at: string | null
          created_at: string
          created_by_uid: string
          device_id: string
          expires_at: string
          grace_hours: number
          lease_seq: number
          paid_until: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          consumed_at?: string | null
          created_at?: string
          created_by_uid: string
          device_id: string
          expires_at: string
          grace_hours?: number
          lease_seq?: number
          paid_until: string
          token_hash: string
        }
        Update: {
          consumed_at?: string | null
          created_at?: string
          created_by_uid?: string
          device_id?: string
          expires_at?: string
          grace_hours?: number
          lease_seq?: number
          paid_until?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "dpc_enrollment_tokens_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
        ]
      }
      identity_mappings: {
        Row: {
          auth_uid: string | null
          created_at: string
          imported_profile: NonNullable<Json>
          original_uid: string
          verified_email: string
        }
        ComputedFields: never
        Insert: {
          auth_uid?: string | null
          created_at?: string
          imported_profile?: NonNullable<Json>
          original_uid: string
          verified_email: string
        }
        Update: {
          auth_uid?: string | null
          created_at?: string
          imported_profile?: NonNullable<Json>
          original_uid?: string
          verified_email?: string
        }
        Relationships: []
      }
      kyc_applications: {
        Row: {
          ai_summary: string
          applicant: string
          assigned_agent_id: string | null
          created_at: string
          credit_score: number | null
          currency: string
          down_payment_pct: number | null
          encrypted_kyc_bundle: string | null
          fraud_probability: number | null
          fraud_signals: string[]
          id: string
          iv: string | null
          kyc_status: string
          model: string
          momo_volume_minor: number | null
          monthly_income_minor: number | null
          notes: string
          owner_id: string
          phone: string
          recommendation: string | null
          region: string
          requested_minor: number
          risk_tier: string | null
          sim_age_months: number | null
          submitted_by: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_summary?: string
          applicant: string
          assigned_agent_id?: string | null
          created_at?: string
          credit_score?: number | null
          currency?: string
          down_payment_pct?: number | null
          encrypted_kyc_bundle?: string | null
          fraud_probability?: number | null
          fraud_signals?: string[]
          id?: string
          iv?: string | null
          kyc_status?: string
          model: string
          momo_volume_minor?: number | null
          monthly_income_minor?: number | null
          notes?: string
          owner_id: string
          phone: string
          recommendation?: string | null
          region?: string
          requested_minor: number
          risk_tier?: string | null
          sim_age_months?: number | null
          submitted_by: string
          updated_at?: string
        }
        Update: {
          ai_summary?: string
          applicant?: string
          assigned_agent_id?: string | null
          created_at?: string
          credit_score?: number | null
          currency?: string
          down_payment_pct?: number | null
          encrypted_kyc_bundle?: string | null
          fraud_probability?: number | null
          fraud_signals?: string[]
          id?: string
          iv?: string | null
          kyc_status?: string
          model?: string
          momo_volume_minor?: number | null
          monthly_income_minor?: number | null
          notes?: string
          owner_id?: string
          phone?: string
          recommendation?: string | null
          region?: string
          requested_minor?: number
          risk_tier?: string | null
          sim_age_months?: number | null
          submitted_by?: string
          updated_at?: string
        }
        Relationships: []
      }
      loans: {
        Row: {
          assigned_agent_id: string | null
          borrower: string
          cadence: string
          code: string
          created_at: string
          credit_score: number | null
          currency: string
          days_overdue: number
          down_payment_minor: number
          fraud_probability: number | null
          grace_days: number
          id: string
          installment_minor: number
          model: string
          next_due_date: string | null
          owner_id: string
          paid_minor: number
          phone: string
          principal_minor: number
          region: string
          risk_tier: string | null
          started_on: string
          status: string
          total_minor: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_agent_id?: string | null
          borrower: string
          cadence: string
          code: string
          created_at?: string
          credit_score?: number | null
          currency?: string
          days_overdue?: number
          down_payment_minor?: number
          fraud_probability?: number | null
          grace_days?: number
          id?: string
          installment_minor: number
          model: string
          next_due_date?: string | null
          owner_id: string
          paid_minor?: number
          phone: string
          principal_minor?: number
          region?: string
          risk_tier?: string | null
          started_on?: string
          status?: string
          total_minor: number
          updated_at?: string
        }
        Update: {
          assigned_agent_id?: string | null
          borrower?: string
          cadence?: string
          code?: string
          created_at?: string
          credit_score?: number | null
          currency?: string
          days_overdue?: number
          down_payment_minor?: number
          fraud_probability?: number | null
          grace_days?: number
          id?: string
          installment_minor?: number
          model?: string
          next_due_date?: string | null
          owner_id?: string
          paid_minor?: number
          phone?: string
          principal_minor?: number
          region?: string
          risk_tier?: string | null
          started_on?: string
          status?: string
          total_minor?: number
          updated_at?: string
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount_minor: number
          assigned_agent_id: string | null
          confirmed_at: string
          external_ref: string | null
          gateway: string
          id: string
          loan_id: string
          owner_id: string
          receipt: string
          request_id: string
        }
        ComputedFields: never
        Insert: {
          amount_minor: number
          assigned_agent_id?: string | null
          confirmed_at?: string
          external_ref?: string | null
          gateway?: string
          id?: string
          loan_id: string
          owner_id: string
          receipt: string
          request_id: string
        }
        Update: {
          amount_minor?: number
          assigned_agent_id?: string | null
          confirmed_at?: string
          external_ref?: string | null
          gateway?: string
          id?: string
          loan_id?: string
          owner_id?: string
          receipt?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_loan_id_fkey"
            columns: ["loan_id"]
            isOneToOne: false
            referencedRelation: "loans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "repayment_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      repayment_requests: {
        Row: {
          amount_minor: number
          assigned_agent_id: string | null
          callback_digest: string | null
          checkout_id: string | null
          created_at: string
          environment: string
          id: string
          loan_id: string
          merchant_id: string | null
          owner_id: string
          phone: string
          provider_result: Json | null
          receipt: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_minor: number
          assigned_agent_id?: string | null
          callback_digest?: string | null
          checkout_id?: string | null
          created_at?: string
          environment?: string
          id?: string
          loan_id: string
          merchant_id?: string | null
          owner_id: string
          phone: string
          provider_result?: Json | null
          receipt?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount_minor?: number
          assigned_agent_id?: string | null
          callback_digest?: string | null
          checkout_id?: string | null
          created_at?: string
          environment?: string
          id?: string
          loan_id?: string
          merchant_id?: string | null
          owner_id?: string
          phone?: string
          provider_result?: Json | null
          receipt?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "repayment_requests_loan_id_fkey"
            columns: ["loan_id"]
            isOneToOne: false
            referencedRelation: "loans"
            referencedColumns: ["id"]
          },
        ]
      }
      sms_reminders: {
        Row: {
          assigned_agent_id: string | null
          body: string
          created_at: string
          id: string
          loan_id: string
          owner_id: string
          provider_ref: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          assigned_agent_id?: string | null
          body: string
          created_at?: string
          id?: string
          loan_id: string
          owner_id: string
          provider_ref?: string | null
          status?: string
        }
        Update: {
          assigned_agent_id?: string | null
          body?: string
          created_at?: string
          id?: string
          loan_id?: string
          owner_id?: string
          provider_ref?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "sms_reminders_loan_id_fkey"
            columns: ["loan_id"]
            isOneToOne: false
            referencedRelation: "loans"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          assigned_by: string | null
          created_at: string
          role: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          created_at?: string
          role?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          assigned_by?: string | null
          created_at?: string
          role?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      bootstrap_paygo_first_admin: {
        Args: { _target_uid: string }
        Returns: boolean
      }
      claim_dpc_enrollment: {
        Args: {
          _android_version: string
          _api_token_hash: string
          _app_version: string
          _model: string
          _token_hash: string
        }
        Returns: {
          out_device_id: string
          out_grace_hours: number
          out_lease_seq: number
          out_paid_until_ms: number
        }[]
      }
      confirm_repayment: {
        Args: { _amount: number; _receipt: string; _request: string }
        Returns: undefined
      }
      create_paygo_loan: {
        Args: {
          _assigned_agent_id: string
          _borrower: string
          _cadence: string
          _grace_days: number
          _installment_minor: number
          _model: string
          _owner_id: string
          _phone: string
          _started_on: string
          _total_minor: number
        }
        Returns: {
          out_code: string
          out_device_id: string
          out_loan_id: string
        }[]
      }
      manage_paygo_staff: {
        Args: {
          _actor_uid: string
          _role: string
          _status: string
          _target_uid: string
        }
        Returns: undefined
      }
      verify_dpc_device_token: {
        Args: { _device_id: string; _token_hash: string }
        Returns: boolean
      }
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
