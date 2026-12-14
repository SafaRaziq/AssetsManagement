# AssetHub — Entity Relationship Diagram

Full column descriptions and RLS policies: [DATABASE_DESIGN.md](./DATABASE_DESIGN.md).
Rendered image for the report: [ERD.png](./ERD.png).

Every business table carries `organization_id` (the tenant). For readability the diagram
shows the `organization_id` column on each table but draws the relationship line to
`organizations` only for the main tables.

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "has profile"

    ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERS : "has members"
    PROFILES ||--o{ ORGANIZATION_MEMBERS : "belongs to"
    ORGANIZATIONS ||--o{ INVITATIONS : "sends"
    PROFILES ||--o{ INVITATIONS : "invited by"
    PROFILES ||--o| ACCESS_REQUESTS : "signs up"
    ORGANIZATION_MEMBERS ||--o{ ROLE_REQUESTS : "asks for a role"
    ORGANIZATION_MEMBERS ||--o{ NOTIFICATIONS : "receives"

    ORGANIZATIONS ||--o{ DEPARTMENTS : "defines"
    ORGANIZATIONS ||--o{ LOCATIONS : "defines"
    ORGANIZATIONS ||--o{ ASSET_CATEGORIES : "defines"
    LOCATIONS |o--o{ LOCATIONS : "parent of"
    ASSET_CATEGORIES ||--o{ CUSTOM_FIELD_DEFINITIONS : "has fields"
    DEPARTMENTS |o--o{ ORGANIZATION_MEMBERS : "employs"

    ORGANIZATIONS ||--o{ ASSETS : "owns"
    ASSET_CATEGORIES ||--o{ ASSETS : "classifies"
    DEPARTMENTS |o--o{ ASSETS : "uses"
    LOCATIONS |o--o{ ASSETS : "stores"
    PROFILES |o--o{ ASSETS : "currently holds"

    ASSETS ||--o{ ASSET_DOCUMENTS : "has files"
    ASSETS ||--o{ ASSET_ASSIGNMENTS : "assignment history"
    PROFILES ||--o{ ASSET_ASSIGNMENTS : "assigned to"
    ASSETS ||--o{ MAINTENANCE_RECORDS : "maintained by"
    ASSETS ||--o{ DISPOSAL_REQUESTS : "disposed via"
    PROFILES ||--o{ DISPOSAL_REQUESTS : "requests / reviews"
    PROFILES ||--o{ ASSET_REQUESTS : "submits"
    ASSETS |o--o{ ASSET_REQUESTS : "about"
    ASSET_CATEGORIES |o--o{ ASSET_REQUESTS : "wanted category"

    ORGANIZATIONS ||--o{ AUDIT_LOGS : "records"
    PROFILES |o--o{ AUDIT_LOGS : "actor"

    AUTH_USERS {
        uuid id PK
        text email
    }
    PROFILES {
        uuid id PK, FK
        text full_name
        text email
        text avatar_url
        timestamptz created_at
    }
    ORGANIZATIONS {
        uuid id PK
        text name
        text slug UK
        text asset_tag_prefix
        int next_asset_number
        char currency
        text brand_color
        uuid created_by FK
        timestamptz created_at
    }
    ORGANIZATION_MEMBERS {
        uuid id PK
        uuid organization_id FK
        uuid user_id FK
        org_role role "owner, admin, asset_manager, staff"
        member_status status
        uuid department_id FK
        text job_title
        uuid invited_by FK
    }
    INVITATIONS {
        uuid id PK
        uuid organization_id FK
        text email
        org_role role
        text token UK
        invitation_status status
        uuid invited_by FK
        timestamptz expires_at
        timestamptz accepted_at
    }
    ACCESS_REQUESTS {
        uuid id PK
        uuid organization_id FK
        uuid user_id FK
        text email
        access_request_status status
        org_role approved_role
        uuid decided_by FK
    }
    ROLE_REQUESTS {
        uuid id PK
        uuid organization_id FK
        uuid user_id FK
        org_role role_before
        org_role requested_role
        access_request_status status
        uuid decided_by FK
    }
    NOTIFICATIONS {
        uuid id PK
        uuid organization_id FK
        uuid user_id FK
        notification_kind kind
        text title
        text link
        uuid source_id
        timestamptz read_at
        timestamptz archived_at
    }
    DEPARTMENTS {
        uuid id PK
        uuid organization_id FK
        text name
        text code
        uuid head_user_id FK
        bool is_active
    }
    LOCATIONS {
        uuid id PK
        uuid organization_id FK
        uuid parent_id FK
        text name
        text address
        bool is_active
    }
    ASSET_CATEGORIES {
        uuid id PK
        uuid organization_id FK
        text name
        text code
        text description
        int useful_life_months
        bool is_active
    }
    CUSTOM_FIELD_DEFINITIONS {
        uuid id PK
        uuid organization_id FK
        uuid category_id FK
        text field_key
        text label
        custom_field_type field_type
        jsonb options
        bool is_required
        int sort_order
    }
    ASSETS {
        uuid id PK
        uuid organization_id FK
        text asset_tag UK "unique per org"
        text name
        uuid category_id FK
        uuid department_id FK
        uuid location_id FK
        asset_status status
        uuid assigned_to FK
        date purchase_date
        numeric purchase_cost
        text supplier
        date warranty_expiry
        text serial_number
        text photo_path
        text notes
        jsonb custom_fields
        uuid created_by FK
        timestamptz updated_at
    }
    ASSET_DOCUMENTS {
        uuid id PK
        uuid organization_id FK
        uuid asset_id FK
        text file_path
        text file_name
        text mime_type
        bigint size_bytes
        uuid uploaded_by FK
    }
    ASSET_ASSIGNMENTS {
        uuid id PK
        uuid organization_id FK
        uuid asset_id FK
        uuid assigned_to FK
        uuid assigned_by FK
        timestamptz checked_out_at
        date expected_return_date
        timestamptz checked_in_at "null = active"
        uuid checked_in_by FK
        text checkout_notes
        text checkin_notes
    }
    MAINTENANCE_RECORDS {
        uuid id PK
        uuid organization_id FK
        uuid asset_id FK
        maintenance_type type
        maintenance_status status
        text title
        text vendor
        numeric cost
        date scheduled_date
        timestamptz completed_at
        date next_due_date
        uuid created_by FK
    }
    DISPOSAL_REQUESTS {
        uuid id PK
        uuid organization_id FK
        uuid asset_id FK
        disposal_method method
        text reason
        numeric estimated_value
        uuid requested_by FK
        disposal_status status
        uuid reviewed_by FK
        timestamptz reviewed_at
        text review_notes
        date disposed_on
        numeric disposal_value
        text disposal_notes
        uuid completed_by FK
        uuid cancelled_by FK
    }
    ASSET_REQUESTS {
        uuid id PK
        uuid organization_id FK
        uuid requested_by FK
        request_type type
        uuid asset_id FK
        uuid category_id FK
        text title
        request_status status
        uuid reviewed_by FK
    }
    AUDIT_LOGS {
        bigint id PK
        uuid organization_id FK
        uuid actor_id FK
        text action
        text table_name
        uuid record_id
        jsonb old_data
        jsonb new_data
        text_array changed_fields
        timestamptz created_at
    }
```

## Relationship summary

| From | To | Cardinality | Meaning |
|---|---|---|---|
| auth.users | profiles | 1 : 1 | every login has one profile |
| organizations | organization_members | 1 : N | a company has many members |
| profiles | organization_members | 1 : N | a person can join many companies |
| organizations | departments / locations / asset_categories | 1 : N | tenant master data |
| locations | locations | 0..1 : N | building → floor → room |
| asset_categories | custom_field_definitions | 1 : N | extra fields per category |
| asset_categories | assets | 1 : N | each asset has one category |
| departments / locations | assets | 0..1 : N | optional |
| profiles | assets (`assigned_to`) | 0..1 : N | current holder |
| assets | asset_assignments | 1 : N | check-out/in history |
| assets | maintenance_records | 1 : N | services & repairs |
| assets | disposal_requests | 1 : N | at most one open request |
| assets | asset_documents | 1 : N | attached files |
| organizations | audit_logs | 1 : N | change history |
