export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: {
          extensions?: Json;
          operationName?: string;
          query?: string;
          variables?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      categories: {
        Row: {
          color: string | null;
          created_at: string;
          description: string | null;
          icon: string | null;
          id: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          color?: string | null;
          created_at?: string;
          description?: string | null;
          icon?: string | null;
          id?: string;
          name: string;
        };
        Update: {
          color?: string | null;
          created_at?: string;
          description?: string | null;
          icon?: string | null;
          id?: string;
          name?: string;
        };
        Relationships: [];
      };
      church_admins: {
        Row: {
          church_id: string;
          created_at: string;
          service_id: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          church_id: string;
          created_at?: string;
          service_id?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          church_id?: string;
          created_at?: string;
          service_id?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'church_admins_church_id_fkey';
            columns: ['church_id'];
            isOneToOne: false;
            referencedRelation: 'churches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'church_admins_service_church_fkey';
            columns: ['service_id', 'church_id'];
            isOneToOne: false;
            referencedRelation: 'services';
            referencedColumns: ['id', 'church_id'];
          },
          {
            foreignKeyName: 'church_admins_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'dashboard_people';
            referencedColumns: ['person_id'];
          },
          {
            foreignKeyName: 'church_admins_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      churches: {
        Row: {
          address: string | null;
          created_at: string;
          email: string | null;
          id: string;
          location: NonNullable<Json>;
          name: string;
          phone: string | null;
          visible: boolean | null;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          created_at?: string;
          email?: string | null;
          id?: string;
          location: NonNullable<Json>;
          name: string;
          phone?: string | null;
          visible?: boolean | null;
        };
        Update: {
          address?: string | null;
          created_at?: string;
          email?: string | null;
          id?: string;
          location?: NonNullable<Json>;
          name?: string;
          phone?: string | null;
          visible?: boolean | null;
        };
        Relationships: [];
      };
      churchsuite_connections: {
        Row: {
          access_token: string | null;
          access_token_expires_at: string | null;
          church_id: string;
          churchsuite_identifier: string;
          churchsuite_secret_id: string;
          created_at: string;
          id: string;
          is_active: boolean;
          updated_at: string;
          vineme_matched_tag_id: number | null;
          vineme_tag_id: number | null;
          vineme_vulnerable_tag_id: number | null;
        };
        ComputedFields: never;
        Insert: {
          access_token?: string | null;
          access_token_expires_at?: string | null;
          church_id: string;
          churchsuite_identifier: string;
          churchsuite_secret_id: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          updated_at?: string;
          vineme_matched_tag_id?: number | null;
          vineme_tag_id?: number | null;
          vineme_vulnerable_tag_id?: number | null;
        };
        Update: {
          access_token?: string | null;
          access_token_expires_at?: string | null;
          church_id?: string;
          churchsuite_identifier?: string;
          churchsuite_secret_id?: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          updated_at?: string;
          vineme_matched_tag_id?: number | null;
          vineme_tag_id?: number | null;
          vineme_vulnerable_tag_id?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'churchsuite_connections_church_id_fkey';
            columns: ['church_id'];
            isOneToOne: true;
            referencedRelation: 'churches';
            referencedColumns: ['id'];
          },
        ];
      };
      events: {
        Row: {
          category: string;
          church_id: string | null;
          created_at: string;
          description: string;
          end_date: string | null;
          host_id: string;
          id: string;
          image_url: string | null;
          is_public: boolean;
          is_recurring: boolean;
          location: NonNullable<Json>;
          multi_day: boolean;
          price: number | null;
          recurrence_pattern: string | null;
          requires_ticket: boolean;
          start_date: string;
          title: string;
          whatsapp_link: string | null;
        };
        ComputedFields: never;
        Insert: {
          category: string;
          church_id?: string | null;
          created_at?: string;
          description: string;
          end_date?: string | null;
          host_id: string;
          id?: string;
          image_url?: string | null;
          is_public?: boolean;
          is_recurring?: boolean;
          location: NonNullable<Json>;
          multi_day?: boolean;
          price?: number | null;
          recurrence_pattern?: string | null;
          requires_ticket?: boolean;
          start_date: string;
          title: string;
          whatsapp_link?: string | null;
        };
        Update: {
          category?: string;
          church_id?: string | null;
          created_at?: string;
          description?: string;
          end_date?: string | null;
          host_id?: string;
          id?: string;
          image_url?: string | null;
          is_public?: boolean;
          is_recurring?: boolean;
          location?: NonNullable<Json>;
          multi_day?: boolean;
          price?: number | null;
          recurrence_pattern?: string | null;
          requires_ticket?: boolean;
          start_date?: string;
          title?: string;
          whatsapp_link?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'events_category_fkey';
            columns: ['category'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'events_church_id_fkey';
            columns: ['church_id'];
            isOneToOne: false;
            referencedRelation: 'churches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'events_host_id_fkey';
            columns: ['host_id'];
            isOneToOne: false;
            referencedRelation: 'dashboard_people';
            referencedColumns: ['person_id'];
          },
          {
            foreignKeyName: 'events_host_id_fkey';
            columns: ['host_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      feature_flag: {
        Row: {
          created_at: string;
          description: string | null;
          id: string;
          name: string;
          percentage: number;
          public: boolean;
          strategy: Database['public']['Enums']['feature_flag_strategy_type'];
          value: boolean;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string | null;
          id?: string;
          name: string;
          percentage?: number;
          public?: boolean;
          strategy?: Database['public']['Enums']['feature_flag_strategy_type'];
          value?: boolean;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          id?: string;
          name?: string;
          percentage?: number;
          public?: boolean;
          strategy?: Database['public']['Enums']['feature_flag_strategy_type'];
          value?: boolean;
        };
        Relationships: [];
      };
      feature_flag_user_ids: {
        Row: {
          flag_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          flag_id: string;
          user_id: string;
        };
        Update: {
          flag_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'feature_flag_user_ids_flag_id_fk';
            columns: ['flag_id'];
            isOneToOne: false;
            referencedRelation: 'feature_flag';
            referencedColumns: ['id'];
          },
        ];
      };
      friendships: {
        Row: {
          created_at: string;
          friend_id: string;
          id: string;
          status: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          friend_id: string;
          id?: string;
          status: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          friend_id?: string;
          id?: string;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'friendships_friend_id_fkey';
            columns: ['friend_id'];
            isOneToOne: false;
            referencedRelation: 'dashboard_people';
            referencedColumns: ['person_id'];
          },
          {
            foreignKeyName: 'friendships_friend_id_fkey';
            columns: ['friend_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'friendships_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'dashboard_people';
            referencedColumns: ['person_id'];
          },
          {
            foreignKeyName: 'friendships_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      group_membership_notes: {
        Row: {
          created_at: string;
          created_by_user_id: string;
          group_id: string;
          id: string;
          membership_id: string;
          new_journey_status: number | null;
          new_role: string | null;
          new_status: string | null;
          note_text: string | null;
          note_type: string;
          previous_journey_status: number | null;
          previous_role: string | null;
          previous_status: string | null;
          reason: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by_user_id: string;
          group_id: string;
          id?: string;
          membership_id: string;
          new_journey_status?: number | null;
          new_role?: string | null;
          new_status?: string | null;
          note_text?: string | null;
          note_type: string;
          previous_journey_status?: number | null;
          previous_role?: string | null;
          previous_status?: string | null;
          reason?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          created_by_user_id?: string;
          group_id?: string;
          id?: string;
          membership_id?: string;
          new_journey_status?: number | null;
          new_role?: string | null;
          new_status?: string | null;
          note_text?: string | null;
          note_type?: string;
          previous_journey_status?: number | null;
          previous_role?: string | null;
          previous_status?: string | null;
          reason?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'group_membership_notes_created_by_user_id_fkey';
            columns: ['created_by_user_id'];
            isOneToOne: false;
            referencedRelation: 'dashboard_people';
            referencedColumns: ['person_id'];
          },
          {
            foreignKeyName: 'group_membership_notes_created_by_user_id_fkey';
            columns: ['created_by_user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'group_membership_notes_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'groups';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'group_membership_notes_membership_id_fkey';
            columns: ['membership_id'];
            isOneToOne: false;
            referencedRelation: 'dashboard_requests';
            referencedColumns: ['request_id'];
          },
          {
            foreignKeyName: 'group_membership_notes_membership_id_fkey';
            columns: ['membership_id'];
            isOneToOne: false;
            referencedRelation: 'group_memberships';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'group_membership_notes_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'dashboard_people';
            referencedColumns: ['person_id'];
          },
          {
            foreignKeyName: 'group_membership_notes_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      group_memberships: {
        Row: {
          created_at: string;
          group_id: string;
          id: string;
          joined_at: string | null;
          journey_status: number | null;
          referral_id: string | null;
          role: string;
          status: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          group_id: string;
          id?: string;
          joined_at?: string | null;
          journey_status?: number | null;
          referral_id?: string | null;
          role: string;
          status?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          group_id?: string;
          id?: string;
          joined_at?: string | null;
          journey_status?: number | null;
          referral_id?: string | null;
          role?: string;
          status?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'group_memberships_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'groups';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'group_memberships_referral_id_fkey';
            columns: ['referral_id'];
            isOneToOne: false;
            referencedRelation: 'referrals';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'group_memberships_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'dashboard_people';
            referencedColumns: ['person_id'];
          },
          {
            foreignKeyName: 'group_memberships_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      group_memberships_temp: {
        Row: {
          created_at: string | null;
          group_id: string | null;
          id: string;
          joined_at: string | null;
          journey_status: number | null;
          referral_id: string | null;
          role: string | null;
          status: string | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          group_id?: string | null;
          id: string;
          joined_at?: string | null;
          journey_status?: number | null;
          referral_id?: string | null;
          role?: string | null;
          status?: string | null;
          user_id?: string | null;
        };
        Update: {
          created_at?: string | null;
          group_id?: string | null;
          id?: string;
          joined_at?: string | null;
          journey_status?: number | null;
          referral_id?: string | null;
          role?: string | null;
          status?: string | null;
          user_id?: string | null;
        };
        Relationships: [];
      };
      groups: {
        Row: {
          at_capacity: boolean;
          church_id: string | null;
          created_at: string;
          created_by: string | null;
          description: string;
          id: string;
          image_url: string | null;
          location: NonNullable<Json>;
          meeting_day: string;
          meeting_time: string;
          service_id: string;
          status: string;
          title: string;
          updated_at: string;
          whatsapp_link: string | null;
        };
        ComputedFields: never;
        Insert: {
          at_capacity?: boolean;
          church_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          description: string;
          id?: string;
          image_url?: string | null;
          location: NonNullable<Json>;
          meeting_day: string;
          meeting_time: string;
          service_id: string;
          status?: string;
          title: string;
          updated_at?: string;
          whatsapp_link?: string | null;
        };
        Update: {
          at_capacity?: boolean;
          church_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          id?: string;
          image_url?: string | null;
          location?: NonNullable<Json>;
          meeting_day?: string;
          meeting_time?: string;
          service_id?: string;
          status?: string;
          title?: string;
          updated_at?: string;
          whatsapp_link?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'groups_church_id_fkey';
            columns: ['church_id'];
            isOneToOne: false;
            referencedRelation: 'churches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'groups_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'dashboard_people';
            referencedColumns: ['person_id'];
          },
          {
            foreignKeyName: 'groups_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'groups_service_id_fkey';
            columns: ['service_id'];
            isOneToOne: false;
            referencedRelation: 'services';
            referencedColumns: ['id'];
          },
        ];
      };
      new_church_requests: {
        Row: {
          additional_info: string | null;
          church_id: string | null;
          church_location: string | null;
          church_name: string;
          contact_email: string | null;
          contact_name: string | null;
          created: boolean | null;
          created_at: string;
          id: string;
          requester_email: string | null;
          requester_id: string | null;
          requester_name: string | null;
          requester_role: string | null;
          service_name: string | null;
          service_time: string | null;
          source: string | null;
        };
        ComputedFields: never;
        Insert: {
          additional_info?: string | null;
          church_id?: string | null;
          church_location?: string | null;
          church_name: string;
          contact_email?: string | null;
          contact_name?: string | null;
          created?: boolean | null;
          created_at?: string;
          id?: string;
          requester_email?: string | null;
          requester_id?: string | null;
          requester_name?: string | null;
          requester_role?: string | null;
          service_name?: string | null;
          service_time?: string | null;
          source?: string | null;
        };
        Update: {
          additional_info?: string | null;
          church_id?: string | null;
          church_location?: string | null;
          church_name?: string;
          contact_email?: string | null;
          contact_name?: string | null;
          created?: boolean | null;
          created_at?: string;
          id?: string;
          requester_email?: string | null;
          requester_id?: string | null;
          requester_name?: string | null;
          requester_role?: string | null;
          service_name?: string | null;
          service_time?: string | null;
          source?: string | null;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          action_url: string | null;
          body: string;
          created_at: string;
          data: Json | null;
          expires_at: string | null;
          id: string;
          read: boolean;
          read_at: string | null;
          title: string;
          type: string;
          updated_at: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          action_url?: string | null;
          body: string;
          created_at?: string;
          data?: Json | null;
          expires_at?: string | null;
          id?: string;
          read?: boolean;
          read_at?: string | null;
          title: string;
          type: string;
          updated_at?: string | null;
          user_id: string;
        };
        Update: {
          action_url?: string | null;
          body?: string;
          created_at?: string;
          data?: Json | null;
          expires_at?: string | null;
          id?: string;
          read?: boolean;
          read_at?: string | null;
          title?: string;
          type?: string;
          updated_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notifications_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'dashboard_people';
            referencedColumns: ['person_id'];
          },
          {
            foreignKeyName: 'notifications_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      referrals: {
        Row: {
          church_id: string;
          created_at: string;
          group_id: string | null;
          id: string;
          note: string | null;
          referred_by_user_id: string;
          referred_user_id: string | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          church_id: string;
          created_at?: string;
          group_id?: string | null;
          id?: string;
          note?: string | null;
          referred_by_user_id: string;
          referred_user_id?: string | null;
          status?: string;
        };
        Update: {
          church_id?: string;
          created_at?: string;
          group_id?: string | null;
          id?: string;
          note?: string | null;
          referred_by_user_id?: string;
          referred_user_id?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'group_referrals_church_id_fkey';
            columns: ['church_id'];
            isOneToOne: false;
            referencedRelation: 'churches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'group_referrals_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'groups';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'group_referrals_referred_by_user_id_fkey';
            columns: ['referred_by_user_id'];
            isOneToOne: false;
            referencedRelation: 'dashboard_people';
            referencedColumns: ['person_id'];
          },
          {
            foreignKeyName: 'group_referrals_referred_by_user_id_fkey';
            columns: ['referred_by_user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'referrals_referred_user_id_fkey';
            columns: ['referred_user_id'];
            isOneToOne: false;
            referencedRelation: 'dashboard_people';
            referencedColumns: ['person_id'];
          },
          {
            foreignKeyName: 'referrals_referred_user_id_fkey';
            columns: ['referred_user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      services: {
        Row: {
          church_id: string;
          churchsuite_site_id: string | null;
          created_at: string;
          day_of_week: string;
          description: string | null;
          id: string;
          location: NonNullable<Json>;
          name: string;
          start_time: string;
        };
        ComputedFields: never;
        Insert: {
          church_id: string;
          churchsuite_site_id?: string | null;
          created_at?: string;
          day_of_week: string;
          description?: string | null;
          id?: string;
          location: NonNullable<Json>;
          name: string;
          start_time: string;
        };
        Update: {
          church_id?: string;
          churchsuite_site_id?: string | null;
          created_at?: string;
          day_of_week?: string;
          description?: string | null;
          id?: string;
          location?: NonNullable<Json>;
          name?: string;
          start_time?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'services_church_id_fkey';
            columns: ['church_id'];
            isOneToOne: false;
            referencedRelation: 'churches';
            referencedColumns: ['id'];
          },
        ];
      };
      tickets: {
        Row: {
          checked_in: boolean;
          created_at: string;
          event_id: string;
          id: string;
          payment_id: string | null;
          qr_code: string;
          status: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          checked_in?: boolean;
          created_at?: string;
          event_id: string;
          id?: string;
          payment_id?: string | null;
          qr_code: string;
          status?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          checked_in?: boolean;
          created_at?: string;
          event_id?: string;
          id?: string;
          payment_id?: string | null;
          qr_code?: string;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'tickets_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: false;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'tickets_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'dashboard_people';
            referencedColumns: ['person_id'];
          },
          {
            foreignKeyName: 'tickets_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      user_notification_settings: {
        Row: {
          created_at: string | null;
          email_notifications: boolean | null;
          event_reminders: boolean;
          friend_request_accepted: boolean | null;
          friend_requests: boolean;
          group_request_responses: boolean | null;
          group_requests: boolean | null;
          group_updates: boolean;
          join_request_responses: boolean | null;
          join_requests: boolean | null;
          push_notifications: boolean | null;
          referral_updates: boolean | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          email_notifications?: boolean | null;
          event_reminders?: boolean;
          friend_request_accepted?: boolean | null;
          friend_requests?: boolean;
          group_request_responses?: boolean | null;
          group_requests?: boolean | null;
          group_updates?: boolean;
          join_request_responses?: boolean | null;
          join_requests?: boolean | null;
          push_notifications?: boolean | null;
          referral_updates?: boolean | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string | null;
          email_notifications?: boolean | null;
          event_reminders?: boolean;
          friend_request_accepted?: boolean | null;
          friend_requests?: boolean;
          group_request_responses?: boolean | null;
          group_requests?: boolean | null;
          group_updates?: boolean;
          join_request_responses?: boolean | null;
          join_requests?: boolean | null;
          push_notifications?: boolean | null;
          referral_updates?: boolean | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_notification_settings_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'dashboard_people';
            referencedColumns: ['person_id'];
          },
          {
            foreignKeyName: 'user_notification_settings_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      user_push_tokens: {
        Row: {
          created_at: string;
          id: string;
          platform: string;
          push_token: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          platform: string;
          push_token: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          platform?: string;
          push_token?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_push_tokens_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'dashboard_people';
            referencedColumns: ['person_id'];
          },
          {
            foreignKeyName: 'user_push_tokens_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      user_safeguarding: {
        Row: {
          is_vulnerable: boolean;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          is_vulnerable?: boolean;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          is_vulnerable?: boolean;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_safeguarding_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'dashboard_people';
            referencedColumns: ['person_id'];
          },
          {
            foreignKeyName: 'user_safeguarding_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      users: {
        Row: {
          avatar_url: string | null;
          bio: string | null;
          cannot_find_group: boolean | null;
          cannot_find_group_contacted_at: string | null;
          cannot_find_group_requested_at: string | null;
          cannot_find_group_resolved_at: string | null;
          church_id: string | null;
          churchsuite_id: string | null;
          created_at: string;
          first_name: string | null;
          gender: string | null;
          id: string;
          last_name: string | null;
          marketing_opt_in: boolean | null;
          name: string | null;
          newcomer: boolean;
          onboarding_complete: boolean;
          roles: string[];
          service_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_url?: string | null;
          bio?: string | null;
          cannot_find_group?: boolean | null;
          cannot_find_group_contacted_at?: string | null;
          cannot_find_group_requested_at?: string | null;
          cannot_find_group_resolved_at?: string | null;
          church_id?: string | null;
          churchsuite_id?: string | null;
          created_at?: string;
          first_name?: string | null;
          gender?: string | null;
          id: string;
          last_name?: string | null;
          marketing_opt_in?: boolean | null;
          name?: never;
          newcomer?: boolean;
          onboarding_complete?: boolean;
          roles?: string[];
          service_id?: string | null;
          updated_at?: string;
        };
        Update: {
          avatar_url?: string | null;
          bio?: string | null;
          cannot_find_group?: boolean | null;
          cannot_find_group_contacted_at?: string | null;
          cannot_find_group_requested_at?: string | null;
          cannot_find_group_resolved_at?: string | null;
          church_id?: string | null;
          churchsuite_id?: string | null;
          created_at?: string;
          first_name?: string | null;
          gender?: string | null;
          id?: string;
          last_name?: string | null;
          marketing_opt_in?: boolean | null;
          name?: never;
          newcomer?: boolean;
          onboarding_complete?: boolean;
          roles?: string[];
          service_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'users_church_id_fkey';
            columns: ['church_id'];
            isOneToOne: false;
            referencedRelation: 'churches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'users_service_id_fkey';
            columns: ['service_id'];
            isOneToOne: false;
            referencedRelation: 'services';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      dashboard_people: {
        Row: {
          all_archived: boolean;
          church_id: string | null;
          connected: boolean;
          current_groups: string[];
          data_errors: number;
          first_name: string | null;
          furthest_stage: string | null;
          in_group_now: boolean;
          is_admin: boolean;
          is_leader: boolean;
          is_new: boolean | null;
          last_name: string | null;
          needs_attention: boolean | null;
          needs_attention_requests: number;
          needs_help: boolean | null;
          needs_help_contacted_at: string | null;
          needs_help_requested_at: string | null;
          needs_help_resolved_at: string | null;
          needs_help_state: string | null;
          newcomer: boolean;
          outcome: string | null;
          pending_requests: number;
          person_avatar_url: string | null;
          person_id: string;
          person_name: string | null;
          plugged_in: boolean;
          requests: number;
          role: string | null;
          service_id: string | null;
          signed_up_at: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: 'users_church_id_fkey';
            columns: ['church_id'];
            isOneToOne: false;
            referencedRelation: 'churches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'users_service_id_fkey';
            columns: ['service_id'];
            isOneToOne: false;
            referencedRelation: 'services';
            referencedColumns: ['id'];
          },
        ];
      };
      dashboard_requests: {
        Row: {
          added_at: string | null;
          archive_reason: string | null;
          archived_at: string | null;
          attended_at: string | null;
          attended_in_time: string | null;
          attended_on: string | null;
          church_id: string | null;
          days_since_last_action: number | null;
          days_until_due: number | null;
          first_name: string | null;
          follow_up: string | null;
          group_at_capacity: boolean;
          group_id: string;
          group_status: string;
          group_title: string;
          last_action_at: string | null;
          last_name: string | null;
          leaders: NonNullable<Json>;
          limit_days: number | null;
          newcomer: boolean;
          person_avatar_url: string | null;
          person_id: string;
          person_name: string | null;
          reached_out_at: string | null;
          reached_out_in_time: string | null;
          reached_out_on: string | null;
          request_id: string;
          requested_at: string;
          role: string;
          service_id: string;
          spoken_to_at: string | null;
          spoken_to_in_time: string | null;
          spoken_to_on: string | null;
          stage: number | null;
          status: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: 'group_memberships_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'groups';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'group_memberships_user_id_fkey';
            columns: ['person_id'];
            isOneToOne: false;
            referencedRelation: 'dashboard_people';
            referencedColumns: ['person_id'];
          },
          {
            foreignKeyName: 'group_memberships_user_id_fkey';
            columns: ['person_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'groups_church_id_fkey';
            columns: ['church_id'];
            isOneToOne: false;
            referencedRelation: 'churches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'groups_service_id_fkey';
            columns: ['service_id'];
            isOneToOne: false;
            referencedRelation: 'services';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Functions: {
      add_users_to_user_ids_feature_flag: {
        Args: { flag_name: string; user_ids: string[] };
        Returns: undefined;
      };
      app_create_notification: {
        Args: {
          p_action_url?: string;
          p_body: string;
          p_data?: Json;
          p_expires_at?: string;
          p_title: string;
          p_type: string;
          p_user_id: string;
        };
        Returns: Json;
      };
      approve_group_atomic: {
        Args: { p_admin_id: string; p_group_id: string };
        Returns: Json;
      };
      can_view_user: { Args: { target_user_id: string }; Returns: boolean };
      create_churchsuite_connection: {
        Args: { p_identifier: string; p_secret: string };
        Returns: string;
      };
      create_feature_flag: {
        Args: {
          description: string;
          flag_name: string;
          percentage: number;
          public: boolean;
          strategy: Database['public']['Enums']['feature_flag_strategy_type'];
          value: boolean;
        };
        Returns: {
          created_at: string;
          description: string | null;
          id: string;
          name: string;
          percentage: number;
          public: boolean;
          strategy: Database['public']['Enums']['feature_flag_strategy_type'];
          value: boolean;
        };
        SetofOptions: {
          from: '*';
          to: 'feature_flag';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      current_user_church_id: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      current_user_has_role: { Args: { role: string }; Returns: boolean };
      current_user_is_church_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      current_user_service_id: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      decline_group_atomic: {
        Args: { p_admin_id: string; p_group_id: string };
        Returns: Json;
      };
      delete_churchsuite_connection: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      delete_feature_flag: { Args: { flag_name: string }; Returns: undefined };
      delete_my_account: { Args: Record<PropertyKey, never>; Returns: Json };
      find_auth_user_for_referral: {
        Args: { p_email: string; p_phone?: string };
        Returns: string;
      };
      find_auth_user_id_by_phone: {
        Args: { p_phone: string };
        Returns: string;
      };
      fn_create_notification_for_user: {
        Args: {
          p_action_url?: string;
          p_body: string;
          p_data?: Json;
          p_setting_key?: string;
          p_title: string;
          p_type: string;
          p_user_id: string;
        };
        Returns: undefined;
      };
      fn_current_user_has_role: { Args: { p_role: string }; Returns: boolean };
      fn_user_display_name: {
        Args: { p_fallback?: string; p_user_id: string };
        Returns: string;
      };
      get_auth_context: { Args: Record<PropertyKey, never>; Returns: Json };
      get_churchsuite_secret: {
        Args: { p_church_id: string };
        Returns: {
          identifier: string;
          secret: string;
        }[];
      };
      get_my_contact: { Args: Record<PropertyKey, never>; Returns: Json };
      get_user_contact_admin: {
        Args: { target_user_id: string };
        Returns: Json;
      };
      is_church_admin_for_group: {
        Args: { gid: string; uid: string };
        Returns: boolean;
      };
      is_church_admin_of: {
        Args: { target_church_id: string };
        Returns: boolean;
      };
      is_feature_flag_enabled: {
        Args: { flag_name: string };
        Returns: boolean;
      };
      is_group_leader: { Args: { gid: string; uid: string }; Returns: boolean };
      is_member_of_group: {
        Args: { target_group_id: string };
        Returns: boolean;
      };
      is_service_admin_of: {
        Args: { target_service_id: string };
        Returns: boolean;
      };
      link_service_to_churchsuite_site: {
        Args: { p_churchsuite_site_id: string; p_service_id: string };
        Returns: undefined;
      };
      request_group: {
        Args: {
          p_church_id?: string;
          p_description: string;
          p_image_url?: string;
          p_location: Json;
          p_meeting_day: string;
          p_meeting_time: string;
          p_service_id: string;
          p_title: string;
          p_whatsapp_link?: string;
        };
        Returns: string;
      };
      reschedule_churchsuite_vulnerable_tags_sync: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      reschedule_group_leader_reminder_notifications: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      trigger_group_leader_reminder_notifications: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      trigger_sync_all_churchsuite_vulnerable_tags: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
    };
    Enums: {
      feature_flag_strategy_type:
        | 'global'
        | 'random'
        | 'stickiness_user_id'
        | 'stickiness_session_id'
        | 'user_ids';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  'public'
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] &
        DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] &
        DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema['Enums']
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      feature_flag_strategy_type: [
        'global',
        'random',
        'stickiness_user_id',
        'stickiness_session_id',
        'user_ids',
      ],
    },
  },
} as const;
