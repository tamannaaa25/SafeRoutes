from typing import List, Optional, Dict, Any
from pydantic import BaseModel, EmailStr
from datetime import date, time, datetime

# ==============================================================================
# EXISTING SAFEROUTES 1.0 SCHEMAS
# ==============================================================================

class DatabaseStatusResponse(BaseModel):
    connected: bool
    database_name: str
    server_version: str
    latency_ms: float
    total_datasets: int
    total_accidents: int
    total_valid_accidents: int
    total_invalid_accidents: int
    total_duplicates: int
    tables: List[Dict[str, Any]]
    error: Optional[str] = None

class DatasetResponse(BaseModel):
    id: int
    dataset_name: str
    original_filename: str
    upload_date: datetime
    total_records: int
    valid_records: int
    invalid_records: int
    duplicate_records: int
    processing_status: str

    class Config:
        from_attributes = True

class QualityIssueItem(BaseModel):
    id: int
    issue_type: str
    field_name: str
    issue_description: str
    detected_value: Optional[str]

    class Config:
        from_attributes = True

class AccidentRecordResponse(BaseModel):
    id: int
    dataset_id: int
    source_record_id: Optional[str]
    accident_date: Optional[date]
    accident_time: Optional[time]
    location: str
    latitude: Optional[float]
    longitude: Optional[float]
    severity: str
    weather_condition: Optional[str]
    road_condition: Optional[str]
    number_of_vehicles: int
    injuries: int
    fatalities: int
    is_valid: bool
    is_duplicate: bool
    issues: Optional[List[QualityIssueItem]] = []

    class Config:
        from_attributes = True

class OverviewStatsResponse(BaseModel):
    total_accidents: int
    total_injuries: int
    total_fatalities: int
    top_location: str
    top_location_count: int
    unique_locations_count: int
    valid_records: int
    invalid_records: int
    dataset_name: str

class MonthlyDataPoint(BaseModel):
    month: str
    accidents: int

class DayOfWeekDataPoint(BaseModel):
    day: str
    accidents: int

class CategoryDataPoint(BaseModel):
    name: str
    value: int

class LocationDataPoint(BaseModel):
    location: str
    crashes: int
    injuries: int
    fatalities: int
    rank: int

class SqlDemoQueryResponse(BaseModel):
    query_id: str
    title: str
    description: str
    sql_text: str
    operations_demonstrated: List[str]
    columns: List[str]
    rows: List[Dict[str, Any]]
    row_count: int
    execution_time_ms: float

class AIInsightsRequest(BaseModel):
    dataset_id: Optional[int] = None
    severity_filter: Optional[str] = "All"
    include_recommendations: Optional[bool] = True
    regenerate: Optional[bool] = False
    force_fallback: Optional[bool] = False

class AIInsightResponse(BaseModel):
    success: bool = True
    error: Optional[str] = None
    generated_at: datetime
    source: str
    model_name: str
    executive_summary: str
    total_recommendations: int = 0
    critical_count: int = 0
    high_count: int = 0
    recommendations: Optional[List[Dict[str, Any]]] = []
    key_observations: Optional[List[str]] = []
    high_risk_corridors_analysis: Optional[str] = ""
    weather_and_visibility_impact: Optional[str] = ""
    recommended_interventions: Optional[List[Dict[str, Any]]] = []
    caveat_note: Optional[str] = ""
    supporting_metrics: Optional[Dict[str, Any]] = {}


# ==============================================================================
# SAFEROUTES 2.0 NEW SCHEMAS
# ==============================================================================

# Auth Schemas
class UserRegisterRequest(BaseModel):
    email: str
    password: str
    full_name: str
    role: str = "citizen"  # 'authority', 'citizen', 'ambulance'
    phone: Optional[str] = None
    department: Optional[str] = None
    badge_id: Optional[str] = None

class UserLoginRequest(BaseModel):
    email: str
    password: str

class UserResponse(BaseModel):
    id: int
    email: str
    full_name: str
    role: str
    phone: Optional[str] = None
    department: Optional[str] = None
    badge_id: Optional[str] = None
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


# Hazard Report Schemas
class HazardCreateRequest(BaseModel):
    category: str
    title: str
    description: Optional[str] = None
    severity: str = "Medium"
    location_name: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    image_url: Optional[str] = None
    ai_scan_data: Optional[str] = None

class HazardImageResponse(BaseModel):
    id: int
    image_url: str
    uploaded_at: datetime

    class Config:
        from_attributes = True

class HazardStatusUpdateRequest(BaseModel):
    status: str  # Pending, Verified, Assigned, In Progress, Resolved, Rejected
    assigned_department: Optional[str] = None
    resolution_notes: Optional[str] = None

class HazardResponse(BaseModel):
    id: int
    report_uid: str
    user_id: Optional[int]
    category: str
    title: str
    description: Optional[str]
    severity: str
    status: str
    location_name: str
    latitude: Optional[float]
    longitude: Optional[float]
    assigned_department: Optional[str]
    verified_by_id: Optional[int]
    resolution_notes: Optional[str]
    upvotes: int
    created_at: datetime
    updated_at: datetime
    images: List[HazardImageResponse] = []

    class Config:
        from_attributes = True


# Complaint Schemas
class ComplaintCreateRequest(BaseModel):
    title: str
    category: str
    description: str
    location_name: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    priority: str = "Medium"
    before_image_url: Optional[str] = None

class ComplaintStatusUpdateRequest(BaseModel):
    status: str
    priority: Optional[str] = None
    assigned_department: Optional[str] = None
    authority_remarks: Optional[str] = None
    after_image_url: Optional[str] = None

class ComplaintUpdateResponse(BaseModel):
    id: int
    complaint_id: int
    status_from: Optional[str] = None
    status_to: str
    remarks: Optional[str] = None
    proof_image_url: Optional[str] = None
    updated_by_user_id: Optional[int] = None
    created_at: datetime

    class Config:
        from_attributes = True

class ComplaintResponse(BaseModel):
    id: int
    tracking_id: str
    user_id: Optional[int]
    title: str
    category: str
    description: str
    location_name: str
    latitude: Optional[float]
    longitude: Optional[float]
    priority: str
    status: str
    assigned_department: Optional[str]
    authority_remarks: Optional[str]
    before_image_url: Optional[str]
    after_image_url: Optional[str]
    created_at: datetime
    updated_at: datetime
    updates: List[ComplaintUpdateResponse] = []

    class Config:
        from_attributes = True


# Emergency SOS Schemas
class EmergencyTriggerRequest(BaseModel):
    contact_name: str
    contact_phone: str
    latitude: float
    longitude: float
    location_name: str
    emergency_type: str = "Road Crash"
    description: Optional[str] = None
    severity: str = "Critical"

class EmergencyStatusUpdateRequest(BaseModel):
    status: str  # SOS Triggered, Acknowledged, Ambulance Assigned, En Route, Arrived, Completed, Cancelled
    cancellation_reason: Optional[str] = None
    notes: Optional[str] = None
    vehicle_number: Optional[str] = None
    hospital_destination: Optional[str] = None

class AmbulanceAssignmentResponse(BaseModel):
    id: int
    emergency_id: int
    ambulance_user_id: Optional[int] = None
    assigned_vehicle_no: Optional[str] = None
    hospital_destination: Optional[str] = None
    assigned_at: datetime
    en_route_at: Optional[datetime] = None
    arrived_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    notes: Optional[str] = None

    class Config:
        from_attributes = True

class EmergencyResponse(BaseModel):
    id: int
    emergency_uid: str
    user_id: Optional[int]
    contact_name: str
    contact_phone: str
    latitude: float
    longitude: float
    location_name: str
    emergency_type: str
    description: Optional[str]
    severity: str
    status: str
    cancellation_reason: Optional[str]
    created_at: datetime
    updated_at: datetime
    assignments: List[AmbulanceAssignmentResponse] = []

    class Config:
        from_attributes = True


# Safer Routes Schemas
class RouteCoordinate(BaseModel):
    lat: float
    lng: float

class SaferRouteRequest(BaseModel):
    origin: str  # Landmark or lat,lng e.g. "Sector 17 Plaza" or "30.7415,76.7681"
    destination: str  # e.g. "Tribune Chowk" or "PGIMER Chandigarh"
    origin_coords: Optional[RouteCoordinate] = None
    dest_coords: Optional[RouteCoordinate] = None
    weather_factor: bool = True
    hazard_factor: bool = True

class RouteSegment(BaseModel):
    id: str
    name: str
    route_type: str  # "shortest" vs "safest"
    distance_km: float
    duration_mins: float
    risk_score: float  # 0 to 100
    risk_level: str  # Low, Moderate, High, Severe
    risk_breakdown: Dict[str, float]
    known_hazards_count: int
    known_blackspots_count: int
    key_intersections: List[str]
    hazards_along_route: List[Dict[str, Any]]
    blackspots_along_route: List[Dict[str, Any]]
    waypoints: List[List[float]]  # [[lat, lng], ...]

class SaferRouteResponse(BaseModel):
    origin: str
    destination: str
    shortest_route: RouteSegment
    safest_route: RouteSegment
    recommended_route_id: str
    safety_savings_pct: float
    scoring_formula: str
    disclaimer: str


# Weather Schemas
class WeatherAlertCreateRequest(BaseModel):
    alert_title: str
    severity: str = "Medium"
    condition_type: str = "Fog"
    affected_corridors: Any  # Can be List[str] or comma-separated str
    advisory_text: str

class WeatherAlertResponse(BaseModel):
    id: int
    alert_title: str
    severity: str
    condition_type: str
    affected_corridors: List[str]
    advisory_text: str
    temperature_c: Optional[float]
    humidity_pct: Optional[float]
    visibility_meters: Optional[float]
    is_active: bool
    issued_at: datetime
    expires_at: Optional[datetime]

class WeatherCurrentResponse(BaseModel):
    city: str
    temperature_c: float
    condition: str
    humidity_pct: float
    visibility_meters: float
    wind_kmh: float
    air_quality_index: int
    overall_road_risk: str
    active_alerts: List[WeatherAlertResponse]
    corridor_warnings: List[Dict[str, Any]]
    updated_at: Optional[str] = None


# AI Road Damage Schemas
class DetectedDamageItem(BaseModel):
    damage_type: str  # Pothole, Alligator Cracking, Rutting, Longitudinal Crack, Edge Damage
    confidence: float
    severity: str
    bounding_box: List[float]  # [x, y, width, height] in normalized 0..1 coordinates
    estimated_dimensions_cm: Optional[Dict[str, float]] = None

class RoadDamageDetectionResponse(BaseModel):
    success: bool
    image_url: str
    detection_summary: str
    overall_severity: str
    confidence_score: float
    detections: List[DetectedDamageItem]
    detected_count: int
    recommended_action: str
    model_version: str


# Budget & Repair Schemas
class RoadRepairCreateRequest(BaseModel):
    project_title: str
    department: str
    location_name: str
    estimated_cost: float
    priority_level: str = "Medium"
    hazard_id: Optional[int] = None
    complaint_id: Optional[int] = None

class RoadRepairUpdateRequest(BaseModel):
    status: str
    actual_cost: Optional[float] = None
    contractor_name: Optional[str] = None
    completion_date: Optional[date] = None

class RoadRepairResponse(BaseModel):
    id: int
    project_title: str
    department: str
    location_name: str
    estimated_cost: float
    actual_cost: float
    priority_level: str
    status: str
    contractor_name: Optional[str]
    start_date: Optional[date]
    completion_date: Optional[date]
    created_at: datetime

    class Config:
        from_attributes = True

class MaintenanceBudgetResponse(BaseModel):
    id: int
    fiscal_year: str
    department: str
    total_allocated: float
    total_spent: float
    remaining_balance: float
    spent_pct: float

class BudgetOverviewResponse(BaseModel):
    fiscal_year: str
    total_budget_allocated: float
    total_budget_spent: float
    remaining_balance: float
    utilization_rate_pct: float
    department_budgets: List[MaintenanceBudgetResponse]
    active_repair_projects: List[RoadRepairResponse]
    ai_maintenance_priorities: List[Dict[str, Any]]


# Authority Master Dashboard Schema
class AuthorityMasterStatsResponse(BaseModel):
    total_accidents: int
    total_injuries: int
    total_fatalities: int
    total_reported_hazards: int
    pending_hazards: int
    active_complaints: int
    resolved_complaints: int
    active_sos_requests: int
    pending_repairs: int
    total_maintenance_expenditure: float
    active_weather_alerts_count: int
    high_risk_blackspots_count: int
    emergency_response_avg_mins: float
