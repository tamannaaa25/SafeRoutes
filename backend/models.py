from datetime import datetime, date
from sqlalchemy import (
    Column, Integer, String, Float, Boolean, Date, Time,
    DateTime, ForeignKey, Text, Index
)
from sqlalchemy.orm import relationship
try:
    from database import Base
except ImportError:
    from backend.database import Base

# ==============================================================================
# EXISTING SAFEROUTES 1.0 CORE MODELS (PRESERVED)
# ==============================================================================

class Dataset(Base):
    __tablename__ = "datasets"

    id = Column(Integer, primary_key=True, index=True)
    dataset_name = Column(String(255), nullable=False)
    original_filename = Column(String(255), nullable=False)
    upload_date = Column(DateTime, default=datetime.utcnow)
    total_records = Column(Integer, default=0)
    valid_records = Column(Integer, default=0)
    invalid_records = Column(Integer, default=0)
    duplicate_records = Column(Integer, default=0)
    processing_status = Column(String(50), default="processed")

    accidents = relationship("Accident", back_populates="dataset", cascade="all, delete-orphan")
    quality_issues = relationship("DataQualityIssue", back_populates="dataset", cascade="all, delete-orphan")


class Accident(Base):
    __tablename__ = "accidents"

    id = Column(Integer, primary_key=True, index=True)
    dataset_id = Column(Integer, ForeignKey("datasets.id", ondelete="CASCADE"), nullable=False, index=True)
    accident_date = Column(Date, nullable=True, index=True)
    accident_time = Column(Time, nullable=True)
    location = Column(String(255), nullable=False, index=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    severity = Column(String(50), nullable=False, index=True)
    weather_condition = Column(String(50), nullable=True)
    road_condition = Column(String(50), nullable=True)
    number_of_vehicles = Column(Integer, default=1)
    injuries = Column(Integer, default=0)
    fatalities = Column(Integer, default=0)
    source_record_id = Column(String(100), nullable=True)
    is_valid = Column(Boolean, default=True)
    is_duplicate = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    dataset = relationship("Dataset", back_populates="accidents")
    quality_issues = relationship("DataQualityIssue", back_populates="accident", cascade="all, delete-orphan")

    __table_args__ = (
        Index("idx_accidents_dataset_valid", "dataset_id", "is_valid"),
        Index("idx_accidents_location_severity", "location", "severity"),
    )


class DataQualityIssue(Base):
    __tablename__ = "data_quality_issues"

    id = Column(Integer, primary_key=True, index=True)
    dataset_id = Column(Integer, ForeignKey("datasets.id", ondelete="CASCADE"), nullable=True, index=True)
    accident_id = Column(Integer, ForeignKey("accidents.id", ondelete="CASCADE"), nullable=True, index=True)
    issue_type = Column(String(50), nullable=False)
    field_name = Column(String(100), nullable=False)
    issue_description = Column(Text, nullable=False)
    detected_value = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    dataset = relationship("Dataset", back_populates="quality_issues")
    accident = relationship("Accident", back_populates="quality_issues")


class InvestigationRecommendation(Base):
    __tablename__ = "investigation_recommendations"

    id = Column(Integer, primary_key=True, index=True)
    dataset_id = Column(Integer, ForeignKey("datasets.id", ondelete="SET NULL"), nullable=True, index=True)
    title = Column(String(255), nullable=True)
    location = Column(String(255), nullable=False)
    problem = Column(Text, nullable=True)
    recommendation = Column(Text, nullable=False)
    intervention = Column(Text, nullable=True)
    expected_outcome = Column(Text, nullable=True)
    reason = Column(Text, nullable=True)
    priority = Column(String(50), nullable=False)
    evidence = Column(Text, nullable=True)
    source = Column(String(100), default="Gemini AI Generated")
    related_metrics_json = Column(Text, nullable=True)
    status = Column(String(50), default="ACTIVE")
    created_at = Column(DateTime, default=datetime.utcnow)


# ==============================================================================
# SAFEROUTES 2.0 MULTI-USER & EMERGENCY MANAGEMENT MODELS
# ==============================================================================

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    full_name = Column(String(255), nullable=False)
    role = Column(String(50), nullable=False)  # 'authority', 'citizen', 'ambulance'
    phone = Column(String(50), nullable=True)
    department = Column(String(100), nullable=True)  # e.g. 'Chandigarh Traffic Police', 'Municipal Corporation'
    badge_id = Column(String(100), nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    hazard_reports = relationship("HazardReport", back_populates="user", foreign_keys="HazardReport.user_id")
    complaints = relationship("Complaint", back_populates="user")
    emergency_requests = relationship("EmergencyRequest", back_populates="user")
    ambulance_assignments = relationship("AmbulanceAssignment", back_populates="ambulance_user")
    notifications = relationship("Notification", back_populates="user", cascade="all, delete-orphan")


class HazardReport(Base):
    __tablename__ = "hazard_reports"

    id = Column(Integer, primary_key=True, index=True)
    report_uid = Column(String(50), unique=True, index=True, nullable=False)  # e.g. HZD-2024-001
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    category = Column(String(100), nullable=False)  # Pothole, Damaged Road, Broken Streetlight, Waterlogging, Dangerous Turn, Missing Signboard, Signal Fault
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    severity = Column(String(50), default="Medium")  # Low, Medium, High, Critical
    status = Column(String(50), default="Pending")   # Pending, Verified, Assigned, In Progress, Resolved, Rejected
    location_name = Column(String(255), nullable=False)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    assigned_department = Column(String(100), nullable=True)
    verified_by_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    resolution_notes = Column(Text, nullable=True)
    upvotes = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    user = relationship("User", foreign_keys=[user_id], back_populates="hazard_reports")
    verifier = relationship("User", foreign_keys=[verified_by_id])
    images = relationship("HazardImage", back_populates="hazard", cascade="all, delete-orphan")
    repairs = relationship("RoadRepair", back_populates="hazard")


class HazardImage(Base):
    __tablename__ = "hazard_images"

    id = Column(Integer, primary_key=True, index=True)
    hazard_id = Column(Integer, ForeignKey("hazard_reports.id", ondelete="CASCADE"), nullable=False, index=True)
    image_url = Text()
    image_type = Column(String(50), default="citizen_upload")  # citizen_upload, before_repair, after_repair, ai_scan
    ai_analysis_json = Column(Text, nullable=True)
    uploaded_at = Column(DateTime, default=datetime.utcnow)

    hazard = relationship("HazardReport", back_populates="images")


class Complaint(Base):
    __tablename__ = "complaints"

    id = Column(Integer, primary_key=True, index=True)
    tracking_id = Column(String(50), unique=True, index=True, nullable=False)  # e.g. CMP-2024-001
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    title = Column(String(255), nullable=False)
    category = Column(String(100), nullable=False)  # Road Repair, Signal Fault, Drainage, Streetlight, Encroachment
    description = Column(Text, nullable=False)
    location_name = Column(String(255), nullable=False)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    priority = Column(String(50), default="Medium")  # Low, Medium, High, Critical
    status = Column(String(50), default="Submitted")  # Submitted, In Review, Assigned, In Progress, Resolved, Rejected
    assigned_department = Column(String(100), nullable=True)
    authority_remarks = Column(Text, nullable=True)
    before_image_url = Column(Text, nullable=True)
    after_image_url = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    user = relationship("User", back_populates="complaints")
    updates = relationship("ComplaintUpdate", back_populates="complaint", cascade="all, delete-orphan")
    repairs = relationship("RoadRepair", back_populates="complaint")


class ComplaintUpdate(Base):
    __tablename__ = "complaint_updates"

    id = Column(Integer, primary_key=True, index=True)
    complaint_id = Column(Integer, ForeignKey("complaints.id", ondelete="CASCADE"), nullable=False, index=True)
    updated_by_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    status_from = Column(String(50), nullable=True)
    status_to = Column(String(50), nullable=False)
    remarks = Column(Text, nullable=True)
    proof_image_url = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    complaint = relationship("Complaint", back_populates="updates")
    updated_by = relationship("User")


class EmergencyRequest(Base):
    __tablename__ = "emergency_requests"

    id = Column(Integer, primary_key=True, index=True)
    emergency_uid = Column(String(50), unique=True, index=True, nullable=False)  # e.g. SOS-2024-001
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    contact_name = Column(String(255), nullable=False)
    contact_phone = Column(String(50), nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    location_name = Column(String(255), nullable=False)
    emergency_type = Column(String(100), default="Road Crash")  # Road Crash, Medical Emergency, Vehicle Fire, Pedestrian Hit
    description = Column(Text, nullable=True)
    severity = Column(String(50), default="Critical")  # Critical, Severe, Moderate
    status = Column(String(50), default="SOS Triggered")  # SOS Triggered, Acknowledged, Ambulance Assigned, En Route, Arrived, Completed, Cancelled
    cancellation_reason = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    user = relationship("User", back_populates="emergency_requests")
    assignments = relationship("AmbulanceAssignment", back_populates="emergency", cascade="all, delete-orphan")


class AmbulanceAssignment(Base):
    __tablename__ = "ambulance_assignments"

    id = Column(Integer, primary_key=True, index=True)
    emergency_id = Column(Integer, ForeignKey("emergency_requests.id", ondelete="CASCADE"), nullable=False, index=True)
    ambulance_user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    vehicle_number = Column(String(50), default="CH-01-AMB-108")
    hospital_destination = Column(String(255), default="PGIMER Chandigarh")
    assigned_at = Column(DateTime, default=datetime.utcnow)
    en_route_at = Column(DateTime, nullable=True)
    arrived_at = Column(DateTime, nullable=True)
    completed_at = Column(DateTime, nullable=True)
    notes = Column(Text, nullable=True)

    emergency = relationship("EmergencyRequest", back_populates="assignments")
    ambulance_user = relationship("User", back_populates="ambulance_assignments")


class RoadDamageDetection(Base):
    __tablename__ = "road_damage_detections"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    image_path = Column(Text, nullable=False)
    detected_categories_json = Column(Text, nullable=False)  # JSON string of detections
    overall_severity = Column(String(50), default="Moderate")  # Minor, Moderate, Severe, Critical
    confidence_score = Column(Float, default=0.88)
    bounding_boxes_json = Column(Text, nullable=True)
    converted_to_hazard_id = Column(Integer, ForeignKey("hazard_reports.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class RoadRepair(Base):
    __tablename__ = "road_repairs"

    id = Column(Integer, primary_key=True, index=True)
    hazard_id = Column(Integer, ForeignKey("hazard_reports.id", ondelete="SET NULL"), nullable=True)
    complaint_id = Column(Integer, ForeignKey("complaints.id", ondelete="SET NULL"), nullable=True)
    project_title = Column(String(255), nullable=False)
    department = Column(String(100), nullable=False)  # e.g. Chandigarh Municipal Corporation, Engineering Dept
    location_name = Column(String(255), nullable=False)
    estimated_cost = Column(Float, default=0.0)
    actual_cost = Column(Float, default=0.0)
    priority_level = Column(String(50), default="Medium")  # Critical, High, Medium, Low
    status = Column(String(50), default="Planned")  # Planned, Approved, In Progress, Completed, Inspected
    contractor_name = Column(String(255), nullable=True)
    start_date = Column(Date, nullable=True)
    completion_date = Column(Date, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    hazard = relationship("HazardReport", back_populates="repairs")
    complaint = relationship("Complaint", back_populates="repairs")


class MaintenanceBudget(Base):
    __tablename__ = "maintenance_budgets"

    id = Column(Integer, primary_key=True, index=True)
    fiscal_year = Column(String(20), nullable=False)  # e.g. "2024-2025"
    department = Column(String(100), nullable=False)  # e.g. "Municipal Corporation", "Traffic Police"
    total_allocated = Column(Float, default=0.0)
    total_spent = Column(Float, default=0.0)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    transactions = relationship("BudgetTransaction", back_populates="budget", cascade="all, delete-orphan")


class BudgetTransaction(Base):
    __tablename__ = "budget_transactions"

    id = Column(Integer, primary_key=True, index=True)
    budget_id = Column(Integer, ForeignKey("maintenance_budgets.id", ondelete="CASCADE"), nullable=False, index=True)
    repair_id = Column(Integer, ForeignKey("road_repairs.id", ondelete="SET NULL"), nullable=True)
    amount = Column(Float, nullable=False)
    transaction_type = Column(String(50), nullable=False)  # Allocation, Expenditure, Adjustment
    description = Column(Text, nullable=False)
    transaction_date = Column(Date, default=date.today)
    created_at = Column(DateTime, default=datetime.utcnow)

    budget = relationship("MaintenanceBudget", back_populates="transactions")
    repair = relationship("RoadRepair")


class WeatherAlert(Base):
    __tablename__ = "weather_alerts"

    id = Column(Integer, primary_key=True, index=True)
    alert_title = Column(String(255), nullable=False)
    severity = Column(String(50), default="Adverse")  # Advisory, Warning, Critical
    condition_type = Column(String(50), nullable=False)  # Dense Fog, Heavy Rain, Waterlogging, Smog
    affected_corridors_json = Column(Text, nullable=False)  # JSON array of affected corridors
    advisory_text = Column(Text, nullable=False)
    temperature_c = Column(Float, nullable=True)
    humidity_pct = Column(Float, nullable=True)
    visibility_meters = Column(Float, nullable=True)
    is_active = Column(Boolean, default=True)
    issued_at = Column(DateTime, default=datetime.utcnow)
    expires_at = Column(DateTime, nullable=True)


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    message = Column(Text, nullable=False)
    notification_type = Column(String(50), default="general")  # emergency, hazard_update, complaint_status, weather_alert
    reference_id = Column(String(100), nullable=True)
    is_read = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="notifications")
