export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "access_requests": {
                  Row: {
                    "approved_role": Database["public"]['Enums']["org_role"] | null,"created_at": string,"decided_at": string | null,"decided_by": string | null,"email": string,"full_name": string,"id": string,"organization_id": string,"status": Database["public"]['Enums']["access_request_status"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_role"?: Database["public"]['Enums']["org_role"] | null,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"email": string,"full_name"?: string,"id"?: string,"organization_id": string,"status"?: Database["public"]['Enums']["access_request_status"],"user_id": string
                  }
                  Update: {
                    "approved_role"?: Database["public"]['Enums']["org_role"] | null,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"email"?: string,"full_name"?: string,"id"?: string,"organization_id"?: string,"status"?: Database["public"]['Enums']["access_request_status"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "access_requests_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "access_requests_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "access_requests_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"asset_categories": {
                  Row: {
                    "code": string | null,"created_at": string,"description": string | null,"id": string,"is_active": boolean,"min_available": number | null,"name": string,"organization_id": string,"section": Database["public"]['Enums']["asset_section"],"updated_at": string,"useful_life_months": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"min_available"?: number | null,"name": string,"organization_id": string,"section"?: Database["public"]['Enums']["asset_section"],"updated_at"?: string,"useful_life_months"?: number | null
                  }
                  Update: {
                    "code"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"min_available"?: number | null,"name"?: string,"organization_id"?: string,"section"?: Database["public"]['Enums']["asset_section"],"updated_at"?: string,"useful_life_months"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "asset_categories_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"asset_movements": {
                  Row: {
                    "asset_id": string,"created_at": string,"from_department_id": string | null,"from_employee_id": string | null,"from_location_id": string | null,"id": string,"moved_at": string,"moved_by": string | null,"organization_id": string,"reason": string | null,"to_department_id": string | null,"to_employee_id": string | null,"to_location_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_id": string,"created_at"?: string,"from_department_id"?: string | null,"from_employee_id"?: string | null,"from_location_id"?: string | null,"id"?: string,"moved_at"?: string,"moved_by"?: string | null,"organization_id": string,"reason"?: string | null,"to_department_id"?: string | null,"to_employee_id"?: string | null,"to_location_id"?: string | null
                  }
                  Update: {
                    "asset_id"?: string,"created_at"?: string,"from_department_id"?: string | null,"from_employee_id"?: string | null,"from_location_id"?: string | null,"id"?: string,"moved_at"?: string,"moved_by"?: string | null,"organization_id"?: string,"reason"?: string | null,"to_department_id"?: string | null,"to_employee_id"?: string | null,"to_location_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "asset_movements_from_department_fk"
      columns: ["organization_id","from_department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "asset_movements_moved_by_fkey"
      columns: ["moved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asset_movements_organization_id_asset_id_fkey"
      columns: ["organization_id","asset_id"]
isOneToOne: false
      referencedRelation: "assets"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "asset_movements_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asset_movements_organization_id_from_employee_id_fkey"
      columns: ["organization_id","from_employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "asset_movements_organization_id_from_location_id_fkey"
      columns: ["organization_id","from_location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "asset_movements_organization_id_to_employee_id_fkey"
      columns: ["organization_id","to_employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "asset_movements_organization_id_to_location_id_fkey"
      columns: ["organization_id","to_location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "asset_movements_to_department_fk"
      columns: ["organization_id","to_department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"asset_requests": {
                  Row: {
                    "asset_id": string,"cancelled_by": string | null,"created_at": string,"employee_id": string,"id": string,"organization_id": string,"reason": string,"requested_by": string | null,"review_notes": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"status": Database["public"]['Enums']["asset_request_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_id": string,"cancelled_by"?: string | null,"created_at"?: string,"employee_id": string,"id"?: string,"organization_id": string,"reason": string,"requested_by"?: string | null,"review_notes"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["asset_request_status"],"updated_at"?: string
                  }
                  Update: {
                    "asset_id"?: string,"cancelled_by"?: string | null,"created_at"?: string,"employee_id"?: string,"id"?: string,"organization_id"?: string,"reason"?: string,"requested_by"?: string | null,"review_notes"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["asset_request_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "asset_requests_cancelled_by_fkey"
      columns: ["cancelled_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asset_requests_organization_id_asset_id_fkey"
      columns: ["organization_id","asset_id"]
isOneToOne: false
      referencedRelation: "assets"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "asset_requests_organization_id_employee_id_fkey"
      columns: ["organization_id","employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "asset_requests_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asset_requests_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asset_requests_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"asset_returns": {
                  Row: {
                    "asset_id": string,"cancelled_by": string | null,"created_at": string,"details": string | null,"employee_id": string,"id": string,"organization_id": string,"reason": Database["public"]['Enums']["asset_return_reason"],"requested_by": string | null,"review_notes": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"status": Database["public"]['Enums']["asset_return_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_id": string,"cancelled_by"?: string | null,"created_at"?: string,"details"?: string | null,"employee_id": string,"id"?: string,"organization_id": string,"reason": Database["public"]['Enums']["asset_return_reason"],"requested_by"?: string | null,"review_notes"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["asset_return_status"],"updated_at"?: string
                  }
                  Update: {
                    "asset_id"?: string,"cancelled_by"?: string | null,"created_at"?: string,"details"?: string | null,"employee_id"?: string,"id"?: string,"organization_id"?: string,"reason"?: Database["public"]['Enums']["asset_return_reason"],"requested_by"?: string | null,"review_notes"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["asset_return_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "asset_returns_cancelled_by_fkey"
      columns: ["cancelled_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asset_returns_organization_id_asset_id_fkey"
      columns: ["organization_id","asset_id"]
isOneToOne: false
      referencedRelation: "assets"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "asset_returns_organization_id_employee_id_fkey"
      columns: ["organization_id","employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "asset_returns_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asset_returns_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asset_returns_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"assets": {
                  Row: {
                    "asset_tag": string,"assigned_department_id": string | null,"assigned_employee_id": string | null,"brand_id": string | null,"category_id": string,"created_at": string,"created_by": string | null,"custom_fields": NonNullable<Json>,"department_id": string | null,"id": string,"location_id": string | null,"model_id": string | null,"name": string,"notes": string | null,"old_tag": string | null,"organization_id": string,"photo_path": string | null,"purchase_cost": number | null,"purchase_date": string | null,"requestable": boolean,"serial_number": string | null,"status": Database["public"]['Enums']["asset_status"],"supplier": string | null,"updated_at": string,"updated_by": string | null,"warranty_expiry": string | null,"can_see_asset": boolean | null
                  }
                  ComputedFields: "can_see_asset"
                  Insert: {
                    "asset_tag": string,"assigned_department_id"?: string | null,"assigned_employee_id"?: string | null,"brand_id"?: string | null,"category_id": string,"created_at"?: string,"created_by"?: string | null,"custom_fields"?: NonNullable<Json>,"department_id"?: string | null,"id"?: string,"location_id"?: string | null,"model_id"?: string | null,"name": string,"notes"?: string | null,"old_tag"?: string | null,"organization_id": string,"photo_path"?: string | null,"purchase_cost"?: number | null,"purchase_date"?: string | null,"requestable"?: boolean,"serial_number"?: string | null,"status"?: Database["public"]['Enums']["asset_status"],"supplier"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"warranty_expiry"?: string | null
                  }
                  Update: {
                    "asset_tag"?: string,"assigned_department_id"?: string | null,"assigned_employee_id"?: string | null,"brand_id"?: string | null,"category_id"?: string,"created_at"?: string,"created_by"?: string | null,"custom_fields"?: NonNullable<Json>,"department_id"?: string | null,"id"?: string,"location_id"?: string | null,"model_id"?: string | null,"name"?: string,"notes"?: string | null,"old_tag"?: string | null,"organization_id"?: string,"photo_path"?: string | null,"purchase_cost"?: number | null,"purchase_date"?: string | null,"requestable"?: boolean,"serial_number"?: string | null,"status"?: Database["public"]['Enums']["asset_status"],"supplier"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"warranty_expiry"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "assets_assigned_department_fk"
      columns: ["organization_id","assigned_department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "assets_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assets_organization_id_assigned_employee_id_fkey"
      columns: ["organization_id","assigned_employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "assets_organization_id_brand_id_fkey"
      columns: ["organization_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "assets_organization_id_brand_id_model_id_fkey"
      columns: ["organization_id","brand_id","model_id"]
isOneToOne: false
      referencedRelation: "models"
      referencedColumns: ["organization_id","brand_id","id"]
    },{
      foreignKeyName: "assets_organization_id_category_id_fkey"
      columns: ["organization_id","category_id"]
isOneToOne: false
      referencedRelation: "asset_categories"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "assets_organization_id_department_id_fkey"
      columns: ["organization_id","department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "assets_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assets_organization_id_location_id_fkey"
      columns: ["organization_id","location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "assets_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"actor_name": string | null,"actor_role": string | null,"asset_id": string | null,"id": number,"new_values": Json | null,"occurred_at": string,"old_values": Json | null,"organization_id": string,"record_id": string | null,"record_label": string | null,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"actor_name"?: string | null,"actor_role"?: string | null,"asset_id"?: string | null,"id"?: never,"new_values"?: Json | null,"occurred_at"?: string,"old_values"?: Json | null,"organization_id": string,"record_id"?: string | null,"record_label"?: string | null,"table_name": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"actor_name"?: string | null,"actor_role"?: string | null,"asset_id"?: string | null,"id"?: never,"new_values"?: Json | null,"occurred_at"?: string,"old_values"?: Json | null,"organization_id"?: string,"record_id"?: string | null,"record_label"?: string | null,"table_name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_log_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"brands": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"logo_path": string | null,"name": string,"organization_id": string,"sections": (Database["public"]['Enums']["asset_section"])[],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"logo_path"?: string | null,"name": string,"organization_id": string,"sections"?: (Database["public"]['Enums']["asset_section"])[],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"logo_path"?: string | null,"name"?: string,"organization_id"?: string,"sections"?: (Database["public"]['Enums']["asset_section"])[],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "brands_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"custom_field_definitions": {
                  Row: {
                    "category_id": string,"created_at": string,"field_key": string,"field_type": Database["public"]['Enums']["custom_field_type"],"id": string,"is_active": boolean,"is_required": boolean,"label": string,"options": Json | null,"organization_id": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id": string,"created_at"?: string,"field_key": string,"field_type": Database["public"]['Enums']["custom_field_type"],"id"?: string,"is_active"?: boolean,"is_required"?: boolean,"label": string,"options"?: Json | null,"organization_id": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "category_id"?: string,"created_at"?: string,"field_key"?: string,"field_type"?: Database["public"]['Enums']["custom_field_type"],"id"?: string,"is_active"?: boolean,"is_required"?: boolean,"label"?: string,"options"?: Json | null,"organization_id"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "custom_field_definitions_organization_id_category_id_fkey"
      columns: ["organization_id","category_id"]
isOneToOne: false
      referencedRelation: "asset_categories"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "custom_field_definitions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"departments": {
                  Row: {
                    "code": string | null,"created_at": string,"head_user_id": string | null,"id": string,"is_active": boolean,"name": string,"organization_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string | null,"created_at"?: string,"head_user_id"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"organization_id": string,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string | null,"created_at"?: string,"head_user_id"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"organization_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "departments_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "departments_organization_id_head_user_id_fkey"
      columns: ["organization_id","head_user_id"]
isOneToOne: false
      referencedRelation: "organization_members"
      referencedColumns: ["organization_id","user_id"]
    }
                  ]
                },"disposal_requests": {
                  Row: {
                    "asset_id": string,"cancelled_by": string | null,"completed_by": string | null,"created_at": string,"disposal_notes": string | null,"disposal_value": number | null,"disposed_on": string | null,"estimated_value": number | null,"id": string,"method": Database["public"]['Enums']["disposal_method"],"organization_id": string,"reason": string,"requested_by": string | null,"review_notes": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"status": Database["public"]['Enums']["disposal_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_id": string,"cancelled_by"?: string | null,"completed_by"?: string | null,"created_at"?: string,"disposal_notes"?: string | null,"disposal_value"?: number | null,"disposed_on"?: string | null,"estimated_value"?: number | null,"id"?: string,"method": Database["public"]['Enums']["disposal_method"],"organization_id": string,"reason": string,"requested_by"?: string | null,"review_notes"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["disposal_status"],"updated_at"?: string
                  }
                  Update: {
                    "asset_id"?: string,"cancelled_by"?: string | null,"completed_by"?: string | null,"created_at"?: string,"disposal_notes"?: string | null,"disposal_value"?: number | null,"disposed_on"?: string | null,"estimated_value"?: number | null,"id"?: string,"method"?: Database["public"]['Enums']["disposal_method"],"organization_id"?: string,"reason"?: string,"requested_by"?: string | null,"review_notes"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["disposal_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "disposal_requests_cancelled_by_fkey"
      columns: ["cancelled_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "disposal_requests_completed_by_fkey"
      columns: ["completed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "disposal_requests_organization_id_asset_id_fkey"
      columns: ["organization_id","asset_id"]
isOneToOne: false
      referencedRelation: "assets"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "disposal_requests_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "disposal_requests_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "disposal_requests_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"employees": {
                  Row: {
                    "created_at": string,"department_id": string | null,"email": string | null,"full_name": string,"id": string,"is_active": boolean,"job_title": string | null,"location_id": string | null,"organization_id": string,"phone": string | null,"staff_no": string | null,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"department_id"?: string | null,"email"?: string | null,"full_name": string,"id"?: string,"is_active"?: boolean,"job_title"?: string | null,"location_id"?: string | null,"organization_id": string,"phone"?: string | null,"staff_no"?: string | null,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"department_id"?: string | null,"email"?: string | null,"full_name"?: string,"id"?: string,"is_active"?: boolean,"job_title"?: string | null,"location_id"?: string | null,"organization_id"?: string,"phone"?: string | null,"staff_no"?: string | null,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "employees_organization_id_department_id_fkey"
      columns: ["organization_id","department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "employees_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employees_organization_id_location_id_fkey"
      columns: ["organization_id","location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "employees_organization_id_user_id_fkey"
      columns: ["organization_id","user_id"]
isOneToOne: false
      referencedRelation: "organization_members"
      referencedColumns: ["organization_id","user_id"]
    }
                  ]
                },"invitations": {
                  Row: {
                    "accepted_at": string | null,"accepted_by": string | null,"created_at": string,"email": string,"expires_at": string,"id": string,"invited_by": string | null,"organization_id": string,"role": Database["public"]['Enums']["org_role"],"status": Database["public"]['Enums']["invitation_status"],"token": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"created_at"?: string,"email": string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"organization_id": string,"role"?: Database["public"]['Enums']["org_role"],"status"?: Database["public"]['Enums']["invitation_status"],"token"?: string
                  }
                  Update: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"created_at"?: string,"email"?: string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"organization_id"?: string,"role"?: Database["public"]['Enums']["org_role"],"status"?: Database["public"]['Enums']["invitation_status"],"token"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitations_accepted_by_fkey"
      columns: ["accepted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"item_requests": {
                  Row: {
                    "asset_id": string,"cancelled_by": string | null,"compatibility_checked": boolean | null,"completed_by": string | null,"completed_on": string | null,"created_at": string,"employee_id": string,"fulfil_method": string | null,"id": string,"items": NonNullable<Json>,"kind": Database["public"]['Enums']["item_request_kind"],"new_serial": string | null,"old_item_action": string | null,"organization_id": string,"problem": string,"reason_other": string | null,"reasons": (string)[],"remarks": string | null,"request_no": number,"requested_by": string | null,"review_notes": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"status": Database["public"]['Enums']["item_request_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_id": string,"cancelled_by"?: string | null,"compatibility_checked"?: boolean | null,"completed_by"?: string | null,"completed_on"?: string | null,"created_at"?: string,"employee_id": string,"fulfil_method"?: string | null,"id"?: string,"items": NonNullable<Json>,"kind": Database["public"]['Enums']["item_request_kind"],"new_serial"?: string | null,"old_item_action"?: string | null,"organization_id": string,"problem": string,"reason_other"?: string | null,"reasons": (string)[],"remarks"?: string | null,"request_no": number,"requested_by"?: string | null,"review_notes"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["item_request_status"],"updated_at"?: string
                  }
                  Update: {
                    "asset_id"?: string,"cancelled_by"?: string | null,"compatibility_checked"?: boolean | null,"completed_by"?: string | null,"completed_on"?: string | null,"created_at"?: string,"employee_id"?: string,"fulfil_method"?: string | null,"id"?: string,"items"?: NonNullable<Json>,"kind"?: Database["public"]['Enums']["item_request_kind"],"new_serial"?: string | null,"old_item_action"?: string | null,"organization_id"?: string,"problem"?: string,"reason_other"?: string | null,"reasons"?: (string)[],"remarks"?: string | null,"request_no"?: number,"requested_by"?: string | null,"review_notes"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["item_request_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "item_requests_cancelled_by_fkey"
      columns: ["cancelled_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "item_requests_completed_by_fkey"
      columns: ["completed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "item_requests_organization_id_asset_id_fkey"
      columns: ["organization_id","asset_id"]
isOneToOne: false
      referencedRelation: "assets"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "item_requests_organization_id_employee_id_fkey"
      columns: ["organization_id","employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "item_requests_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "item_requests_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "item_requests_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"locations": {
                  Row: {
                    "address": string | null,"created_at": string,"id": string,"is_active": boolean,"name": string,"organization_id": string,"parent_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string,"organization_id": string,"parent_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"organization_id"?: string,"parent_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "locations_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "locations_organization_id_parent_id_fkey"
      columns: ["organization_id","parent_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"maintenance_photos": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"maintenance_id": string,"organization_id": string,"path": string,"stage": Database["public"]['Enums']["maintenance_photo_stage"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"maintenance_id": string,"organization_id": string,"path": string,"stage": Database["public"]['Enums']["maintenance_photo_stage"]
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"maintenance_id"?: string,"organization_id"?: string,"path"?: string,"stage"?: Database["public"]['Enums']["maintenance_photo_stage"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "maintenance_photos_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "maintenance_photos_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "maintenance_photos_organization_id_maintenance_id_fkey"
      columns: ["organization_id","maintenance_id"]
isOneToOne: false
      referencedRelation: "maintenance_records"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"maintenance_records": {
                  Row: {
                    "asset_id": string,"completed_on": string | null,"cost": number | null,"created_at": string,"created_by": string | null,"description": string | null,"id": string,"next_due_date": string | null,"organization_id": string,"scheduled_date": string | null,"started_on": string | null,"status": Database["public"]['Enums']["maintenance_status"],"title": string,"type": Database["public"]['Enums']["maintenance_type"],"updated_at": string,"updated_by": string | null,"vendor": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_id": string,"completed_on"?: string | null,"cost"?: number | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"next_due_date"?: string | null,"organization_id": string,"scheduled_date"?: string | null,"started_on"?: string | null,"status"?: Database["public"]['Enums']["maintenance_status"],"title": string,"type"?: Database["public"]['Enums']["maintenance_type"],"updated_at"?: string,"updated_by"?: string | null,"vendor"?: string | null
                  }
                  Update: {
                    "asset_id"?: string,"completed_on"?: string | null,"cost"?: number | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"next_due_date"?: string | null,"organization_id"?: string,"scheduled_date"?: string | null,"started_on"?: string | null,"status"?: Database["public"]['Enums']["maintenance_status"],"title"?: string,"type"?: Database["public"]['Enums']["maintenance_type"],"updated_at"?: string,"updated_by"?: string | null,"vendor"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "maintenance_records_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "maintenance_records_organization_id_asset_id_fkey"
      columns: ["organization_id","asset_id"]
isOneToOne: false
      referencedRelation: "assets"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "maintenance_records_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "maintenance_records_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"models": {
                  Row: {
                    "brand_id": string,"created_at": string,"id": string,"is_active": boolean,"name": string,"organization_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string,"organization_id": string,"updated_at"?: string
                  }
                  Update: {
                    "brand_id"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"organization_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "models_organization_id_brand_id_fkey"
      columns: ["organization_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "models_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "archived_at": string | null,"body": string,"created_at": string,"id": string,"kind": Database["public"]['Enums']["notification_kind"],"link": string,"organization_id": string,"read_at": string | null,"source_id": string | null,"title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"body"?: string,"created_at"?: string,"id"?: string,"kind": Database["public"]['Enums']["notification_kind"],"link": string,"organization_id": string,"read_at"?: string | null,"source_id"?: string | null,"title": string,"user_id": string
                  }
                  Update: {
                    "archived_at"?: string | null,"body"?: string,"created_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["notification_kind"],"link"?: string,"organization_id"?: string,"read_at"?: string | null,"source_id"?: string | null,"title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_organization_id_user_id_fkey"
      columns: ["organization_id","user_id"]
isOneToOne: false
      referencedRelation: "organization_members"
      referencedColumns: ["organization_id","user_id"]
    }
                  ]
                },"organization_members": {
                  Row: {
                    "created_at": string,"id": string,"invited_by": string | null,"job_title": string | null,"organization_id": string,"role": Database["public"]['Enums']["org_role"],"status": Database["public"]['Enums']["member_status"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"invited_by"?: string | null,"job_title"?: string | null,"organization_id": string,"role"?: Database["public"]['Enums']["org_role"],"status"?: Database["public"]['Enums']["member_status"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"invited_by"?: string | null,"job_title"?: string | null,"organization_id"?: string,"role"?: Database["public"]['Enums']["org_role"],"status"?: Database["public"]['Enums']["member_status"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organization_members_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organization_members_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organization_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"organizations": {
                  Row: {
                    "asset_tag_prefix": string,"brand_color": string,"created_at": string,"created_by": string | null,"currency": string,"id": string,"name": string,"next_asset_number": number,"slug": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_tag_prefix"?: string,"brand_color"?: string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"id"?: string,"name": string,"next_asset_number"?: number,"slug": string,"updated_at"?: string
                  }
                  Update: {
                    "asset_tag_prefix"?: string,"brand_color"?: string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"id"?: string,"name"?: string,"next_asset_number"?: number,"slug"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organizations_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"password_reset_requests": {
                  Row: {
                    "created_at": string,"email": string,"full_name": string,"handled_at": string | null,"handled_by": string | null,"id": string,"organization_id": string,"status": Database["public"]['Enums']["password_reset_status"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"full_name"?: string,"handled_at"?: string | null,"handled_by"?: string | null,"id"?: string,"organization_id": string,"status"?: Database["public"]['Enums']["password_reset_status"],"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"full_name"?: string,"handled_at"?: string | null,"handled_by"?: string | null,"id"?: string,"organization_id"?: string,"status"?: Database["public"]['Enums']["password_reset_status"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "password_reset_requests_handled_by_fkey"
      columns: ["handled_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "password_reset_requests_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "password_reset_requests_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_url": string | null,"created_at": string,"email": string,"full_name": string,"id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"created_at"?: string,"email": string,"full_name"?: string,"id": string,"updated_at"?: string
                  }
                  Update: {
                    "avatar_url"?: string | null,"created_at"?: string,"email"?: string,"full_name"?: string,"id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"role_requests": {
                  Row: {
                    "created_at": string,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"id": string,"organization_id": string,"reason": string,"requested_role": Database["public"]['Enums']["org_role"],"role_before": Database["public"]['Enums']["org_role"],"status": Database["public"]['Enums']["access_request_status"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"id"?: string,"organization_id": string,"reason"?: string,"requested_role": Database["public"]['Enums']["org_role"],"role_before": Database["public"]['Enums']["org_role"],"status"?: Database["public"]['Enums']["access_request_status"],"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"id"?: string,"organization_id"?: string,"reason"?: string,"requested_role"?: Database["public"]['Enums']["org_role"],"role_before"?: Database["public"]['Enums']["org_role"],"status"?: Database["public"]['Enums']["access_request_status"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "role_requests_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "role_requests_organization_id_user_id_fkey"
      columns: ["organization_id","user_id"]
isOneToOne: false
      referencedRelation: "organization_members"
      referencedColumns: ["organization_id","user_id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invitation":
{ Args: { "p_token": string }; Returns: string
                           },
"archive_notifications":
{ Args: { "p_kinds": (Database["public"]['Enums']["notification_kind"])[],"p_source": string }; Returns: undefined
                           },
"asset_display_photo":
{ Args: { "p_asset_id": string }; Returns: string
                           },
"asset_display_photos":
{ Args: { "p_ids": (string)[] }; Returns: {
              "asset_id": string,"own": boolean,"photo_path": string
            }[]
                           },
"asset_request_form":
{ Args: { "p_request_id": string }; Returns: {
              "asset_name": string,"asset_tag": string,"brand": string,"category": string,"company_name": string,"created_at": string,"custom_fields": Json,"department": string,"email": string,"employee_name": string,"job_title": string,"model": string,"old_tag": string,"reason": string,"request_id": string,"reviewed_at": string,"reviewer_name": string,"serial_number": string,"staff_no": string,"status": Database["public"]['Enums']["asset_request_status"]
            }[]
                           },
"can_see_asset":
{ Args: { "p_asset": Omit<Database["public"]['Tables']["assets"]['Row'], Database["public"]['Tables']["assets"]['ComputedFields']> }; Returns: boolean
                           },
"cancel_asset_request":
{ Args: { "p_request_id": string }; Returns: undefined
                           },
"cancel_asset_return":
{ Args: { "p_return_id": string }; Returns: undefined
                           },
"cancel_disposal":
{ Args: { "p_request_id": string }; Returns: undefined
                           },
"cancel_item_request":
{ Args: { "p_request_id": string }; Returns: undefined
                           },
"close_password_reset":
{ Args: { "p_done": boolean,"p_user_id": string }; Returns: undefined
                           },
"complete_disposal":
{ Args: { "p_disposal_value"?: number,"p_disposed_on"?: string,"p_notes"?: string,"p_request_id": string }; Returns: undefined
                           },
"complete_item_request":
{ Args: { "p_compatibility": boolean,"p_completed_on": string,"p_method": string,"p_new_serial": string,"p_old_item_action": string,"p_remarks": string,"p_request_id": string }; Returns: undefined
                           },
"create_organization":
{ Args: { "p_asset_tag_prefix"?: string,"p_currency"?: string,"p_name": string }; Returns: string
                           },
"decide_access_request":
{ Args: { "p_approve": boolean,"p_request_id": string,"p_role"?: Database["public"]['Enums']["org_role"] }; Returns: undefined
                           },
"decide_role_request":
{ Args: { "p_approve": boolean,"p_note"?: string,"p_request_id": string }; Returns: undefined
                           },
"display_name":
{ Args: { "p_user": string }; Returns: string
                           },
"get_company_info":
{ Args: Record<PropertyKey, never>; Returns: {
              "brand_color": string,"is_set_up": boolean,"name": string
            }[]
                           },
"get_invitation":
{ Args: { "p_token": string }; Returns: {
              "email": string,"expires_at": string,"invited_by_name": string,"organization_name": string,"role": Database["public"]['Enums']["org_role"],"status": Database["public"]['Enums']["invitation_status"]
            }[]
                           },
"has_org_role":
{ Args: { "org_id": string,"roles": (Database["public"]['Enums']["org_role"])[] }; Returns: boolean
                           },
"is_my_employee":
{ Args: { "p_employee_id": string }; Returns: boolean
                           },
"is_org_member":
{ Args: { "org_id": string }; Returns: boolean
                           },
"is_visible_display_photo":
{ Args: { "p_path": string }; Returns: boolean
                           },
"item_request_list":
{ Args: { "p_request_id"?: string }; Returns: {
              "applicant_user": string,"asset_id": string,"asset_name": string,"asset_tag": string,"brand": string,"category": string,"company_name": string,"compatibility_checked": boolean,"completed_on": string,"completer_name": string,"created_at": string,"department": string,"email": string,"employee_name": string,"fulfil_method": string,"id": string,"items": Json,"job_title": string,"kind": Database["public"]['Enums']["item_request_kind"],"model": string,"new_serial": string,"old_item_action": string,"problem": string,"reason_other": string,"reasons": (string)[],"remarks": string,"request_no": number,"requested_by": string,"requester_name": string,"review_notes": string,"reviewed_at": string,"reviewer_name": string,"section": Database["public"]['Enums']["asset_section"],"serial_number": string,"staff_no": string,"status": Database["public"]['Enums']["item_request_status"]
            }[]
                           },
"join_company":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"maintenance_file_deletable":
{ Args: { "p_path": string }; Returns: boolean
                           },
"move_brand_folder":
{ Args: { "p_category_id": string,"p_from_brand_id": string,"p_to_brand_name": string }; Returns: string
                           },
"my_asset_requests":
{ Args: Record<PropertyKey, never>; Returns: {
              "asset_id": string,"asset_name": string,"asset_tag": string,"created_at": string,"id": string,"reason": string,"review_notes": string,"reviewed_at": string,"status": Database["public"]['Enums']["asset_request_status"]
            }[]
                           },
"my_asset_returns":
{ Args: Record<PropertyKey, never>; Returns: {
              "asset_id": string,"asset_name": string,"asset_tag": string,"created_at": string,"details": string,"id": string,"reason": Database["public"]['Enums']["asset_return_reason"],"review_notes": string,"reviewed_at": string,"status": Database["public"]['Enums']["asset_return_status"]
            }[]
                           },
"notify_roles":
{ Args: { "p_body": string,"p_kind": Database["public"]['Enums']["notification_kind"],"p_link": string,"p_org": string,"p_roles": (Database["public"]['Enums']["org_role"])[],"p_skip": (string)[],"p_source": string,"p_title": string }; Returns: undefined
                           },
"notify_user":
{ Args: { "p_body": string,"p_kind": Database["public"]['Enums']["notification_kind"],"p_link": string,"p_org": string,"p_source": string,"p_title": string,"p_user": string }; Returns: undefined
                           },
"photo_thumb_path":
{ Args: { "p_path": string }; Returns: string
                           },
"register_my_employee":
{ Args: { "p_department_id": string,"p_full_name": string,"p_job_title": string,"p_location_id": string,"p_phone"?: string }; Returns: string
                           },
"relocate_asset":
{ Args: { "p_asset_id": string,"p_moved_at"?: string,"p_reason"?: string,"p_to_department_id"?: string,"p_to_employee_id": string,"p_to_location_id": string }; Returns: string
                           },
"request_access":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["access_request_status"]
                           },
"request_asset":
{ Args: { "p_asset_id": string,"p_reason": string }; Returns: string
                           },
"request_asset_return":
{ Args: { "p_asset_id": string,"p_details"?: string,"p_reason": Database["public"]['Enums']["asset_return_reason"] }; Returns: string
                           },
"request_disposal":
{ Args: { "p_asset_id": string,"p_estimated_value"?: number,"p_method": Database["public"]['Enums']["disposal_method"],"p_reason": string }; Returns: string
                           },
"request_password_reset":
{ Args: { "p_email": string }; Returns: undefined
                           },
"request_role":
{ Args: { "p_reason"?: string,"p_role": Database["public"]['Enums']["org_role"] }; Returns: string
                           },
"requestable_assets":
{ Args: Record<PropertyKey, never>; Returns: {
              "asset_tag": string,"brand": string,"category": string,"id": string,"location": string,"model": string,"name": string,"photo_path": string,"requested": boolean,"requested_by_me": boolean,"section": Database["public"]['Enums']["asset_section"],"specs": Json
            }[]
                           },
"review_asset_request":
{ Args: { "p_approve": boolean,"p_notes"?: string,"p_request_id": string }; Returns: undefined
                           },
"review_asset_return":
{ Args: { "p_location_id"?: string,"p_notes"?: string,"p_receive": boolean,"p_return_id": string }; Returns: undefined
                           },
"review_disposal":
{ Args: { "p_approve": boolean,"p_notes"?: string,"p_request_id": string }; Returns: undefined
                           },
"review_item_request":
{ Args: { "p_approve": boolean,"p_notes"?: string,"p_request_id": string }; Returns: undefined
                           },
"role_label":
{ Args: { "p_role": Database["public"]['Enums']["org_role"] }; Returns: string
                           },
"send_message":
{ Args: { "p_body": string,"p_title": string,"p_to_role"?: Database["public"]['Enums']["org_role"],"p_to_user"?: string }; Returns: number
                           },
"shares_org_with":
{ Args: { "other_user": string }; Returns: boolean
                           },
"submit_item_request":
{ Args: { "p_asset_id": string,"p_items": Json,"p_kind": Database["public"]['Enums']["item_request_kind"],"p_problem": string,"p_reason_other": string,"p_reasons": (string)[] }; Returns: string
                           }
          }
          Enums: {
            "access_request_status": "pending"|"approved"|"rejected","asset_request_status": "pending"|"approved"|"rejected"|"cancelled","asset_return_reason": "repair"|"upgrade"|"not_needed"|"leaving"|"other","asset_return_status": "pending"|"received"|"rejected"|"cancelled","asset_section": "it"|"vehicle"|"machinery"|"furniture"|"office_equipment","asset_status": "available"|"in_use"|"under_maintenance"|"damaged"|"lost"|"disposed","custom_field_type": "text"|"number"|"date"|"boolean"|"select","disposal_method": "sold"|"donated"|"recycled"|"scrapped"|"written_off","disposal_status": "pending"|"approved"|"rejected"|"completed"|"cancelled","invitation_status": "pending"|"accepted"|"revoked"|"expired","item_request_kind": "replacement"|"upgrade","item_request_status": "pending"|"approved"|"rejected"|"completed"|"cancelled","maintenance_photo_stage": "before"|"during"|"after","maintenance_status": "scheduled"|"in_progress"|"completed"|"cancelled","maintenance_type": "scheduled"|"repair","member_status": "active"|"suspended","notification_kind": "access_request"|"disposal_pending"|"disposal_approved"|"disposal_rejected"|"message"|"role_request"|"role_request_decided"|"employee_registered"|"asset_request"|"asset_request_decided"|"asset_return"|"asset_return_decided"|"item_request"|"item_request_decided"|"password_reset","org_role": "owner"|"admin"|"asset_manager"|"staff"|"viewer"|"auditor","password_reset_status": "pending"|"done"|"dismissed"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "access_request_status": ["pending", "approved", "rejected"],"asset_request_status": ["pending", "approved", "rejected", "cancelled"],"asset_return_reason": ["repair", "upgrade", "not_needed", "leaving", "other"],"asset_return_status": ["pending", "received", "rejected", "cancelled"],"asset_section": ["it", "vehicle", "machinery", "furniture", "office_equipment"],"asset_status": ["available", "in_use", "under_maintenance", "damaged", "lost", "disposed"],"custom_field_type": ["text", "number", "date", "boolean", "select"],"disposal_method": ["sold", "donated", "recycled", "scrapped", "written_off"],"disposal_status": ["pending", "approved", "rejected", "completed", "cancelled"],"invitation_status": ["pending", "accepted", "revoked", "expired"],"item_request_kind": ["replacement", "upgrade"],"item_request_status": ["pending", "approved", "rejected", "completed", "cancelled"],"maintenance_photo_stage": ["before", "during", "after"],"maintenance_status": ["scheduled", "in_progress", "completed", "cancelled"],"maintenance_type": ["scheduled", "repair"],"member_status": ["active", "suspended"],"notification_kind": ["access_request", "disposal_pending", "disposal_approved", "disposal_rejected", "message", "role_request", "role_request_decided", "employee_registered", "asset_request", "asset_request_decided", "asset_return", "asset_return_decided", "item_request", "item_request_decided", "password_reset"],"org_role": ["owner", "admin", "asset_manager", "staff", "viewer", "auditor"],"password_reset_status": ["pending", "done", "dismissed"]
          }
        }
} as const
